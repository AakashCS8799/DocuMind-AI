
import os
import json
import re
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional
from uuid import uuid4
from urllib.parse import quote

import fitz
from dotenv import load_dotenv
from google import genai

from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from fastapi.responses import FileResponse

from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (
    create_engine, Column, Integer, String, Text, DateTime,
    ForeignKey, inspect, text
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from pwdlib import PasswordHash
from jose import JWTError, jwt

from quiz import router as quiz_router


# =========================================================
# CONFIGURATION
# =========================================================

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
SECRET_KEY = os.getenv("SECRET_KEY")

MODEL_NAME = "gemini-3.5-flash-lite"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440

DATABASE_URL = f"sqlite:///{BASE_DIR / 'documind.db'}"
UPLOAD_DIR = BASE_DIR / "uploads"
MAX_FILE_SIZE = 20 * 1024 * 1024

if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is missing from backend/.env")

if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing from backend/.env")

client = genai.Client(api_key=GEMINI_API_KEY)


def ask_gemini(prompt: str) -> str:
    try:
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt,
        )

        if not response.text:
            raise HTTPException(
                502,
                "Gemini returned an empty response."
            )

        return response.text.strip()

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            500,
            f"Gemini API error: {exc}"
        )


def extract_json_response(response_text: str):
    """Extract JSON from a Gemini response."""

    cleaned = re.sub(
        r"^```(?:json)?\s*|\s*```$",
        "",
        response_text.strip(),
        flags=re.IGNORECASE
    )

    start = cleaned.find("{")
    end = cleaned.rfind("}")

    if start == -1 or end == -1:
        raise ValueError("Gemini did not return valid JSON.")

    return json.loads(cleaned[start:end + 1])


# =========================================================
# DATABASE
# =========================================================

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversations = relationship(
        "Conversation",
        back_populates="user",
        cascade="all, delete-orphan"
    )


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, default="New Chat")

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
        index=True
    )

    created_at = Column(DateTime, default=datetime.utcnow)

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    user = relationship("User", back_populates="conversations")

    messages = relationship(
        "Message",
        back_populates="conversation",
        cascade="all, delete-orphan"
    )


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)

    conversation_id = Column(
        Integer,
        ForeignKey("conversations.id"),
        nullable=False
    )

    role = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship(
        "Conversation",
        back_populates="messages"
    )


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    filename = Column(String, nullable=False)
    stored_filename = Column(String, nullable=False)
    file_size = Column(Integer, nullable=False)
    page_count = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")


# NEW: FLASHCARD STORAGE MODEL
class FlashcardSet(Base):
    __tablename__ = "flashcard_sets"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    title = Column(String, nullable=False)
    cards = Column(Text, nullable=False)

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    user = relationship("User")


# Create database tables
Base.metadata.create_all(bind=engine)


# Add user_id to older conversations tables if necessary.
inspector = inspect(engine)

if "conversations" in inspector.get_table_names():
    columns = [
        column["name"]
        for column in inspector.get_columns("conversations")
    ]

    if "user_id" not in columns:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "ALTER TABLE conversations ADD COLUMN user_id INTEGER"
                )
            )


# =========================================================
# REQUEST SCHEMAS
# =========================================================

class SignupRequest(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    name: str
    email: EmailStr


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class SummaryRequest(BaseModel):
    text: str


class ChatRequest(BaseModel):
    message: Optional[str] = None
    question: Optional[str] = None
    conversation_id: Optional[int] = None
    document_text: Optional[str] = None


class ConversationCreate(BaseModel):
    title: str = "New Chat"


class FlashcardRequest(BaseModel):
    text: str = Field(min_length=50)
    number_of_cards: int = Field(default=10, ge=5, le=30)


# =========================================================
# FASTAPI APP AND AUTH
# =========================================================

app = FastAPI(
    title="DocuMind AI API",
    description="AI-powered document assistant",
    version="2.3.0",
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://docu-mind-ai-three-kappa.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(quiz_router)

password_hash = PasswordHash.recommended()

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/auth/login"
)


def create_access_token(data: dict):
    payload = data.copy()

    payload["exp"] = datetime.utcnow() + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db=Depends(get_db),
):
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_error

        user_id = int(user_id)

    except (JWTError, ValueError, TypeError):
        raise credentials_error

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        raise credentials_error

    return user


# =========================================================
# AUTHENTICATION ROUTES
# =========================================================

@app.post("/auth/signup", response_model=AuthResponse)
def signup(
    request: SignupRequest,
    db=Depends(get_db)
):
    if db.query(User).filter(
        User.email == request.email
    ).first():
        raise HTTPException(
            400,
            "Email already registered"
        )

    user = User(
        name=request.name.strip(),
        email=request.email,
        hashed_password=password_hash.hash(request.password),
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({
        "sub": str(user.id)
    })

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email
        },
    }


@app.post("/auth/login", response_model=AuthResponse)
def login(
    request: LoginRequest,
    db=Depends(get_db)
):
    user = db.query(User).filter(
        User.email == request.email
    ).first()

    if not user or not password_hash.verify(
        request.password,
        user.hashed_password
    ):
        raise HTTPException(
            401,
            "Invalid email or password"
        )

    token = create_access_token({
        "sub": str(user.id)
    })

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email
        },
    }


@app.get("/auth/me")
def get_me(
    current_user: User = Depends(get_current_user)
):
    return {
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
    }


# =========================================================
# PDF UPLOAD
# =========================================================

@app.post("/upload-pdf")
async def upload_pdf(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    if not file.filename:
        raise HTTPException(
            400,
            "No filename provided"
        )

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            400,
            "Only PDF files are allowed"
        )

    contents = await file.read()

    if not contents:
        raise HTTPException(
            400,
            "Uploaded file is empty"
        )

    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            413,
            "PDF file must be 20 MB or smaller"
        )

    if not contents.startswith(b"%PDF-"):
        raise HTTPException(
            400,
            "Invalid PDF file"
        )

    try:
        pdf = fitz.open(
            stream=contents,
            filetype="pdf"
        )

        extracted_text = "\n".join(
            page.get_text()
            for page in pdf
        )

        page_count = len(pdf)
        pdf.close()

    except Exception:
        raise HTTPException(
            400,
            "Unable to read this PDF"
        )

    if not extracted_text.strip():
        raise HTTPException(
            400,
            "No readable text found in this PDF"
        )

    user_dir = UPLOAD_DIR / f"user_{current_user.id}"
    user_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    stored_filename = f"{uuid4().hex}.pdf"
    file_path = user_dir / stored_filename

    try:
        file_path.write_bytes(contents)

        document = Document(
            user_id=current_user.id,
            filename=Path(file.filename).name,
            stored_filename=stored_filename,
            file_size=len(contents),
            page_count=page_count,
        )

        db.add(document)
        db.commit()
        db.refresh(document)

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise HTTPException(
            500,
            "Unable to save PDF document"
        )

    return {
        "message": "PDF uploaded successfully",
        "document_id": document.id,
        "filename": document.filename,
        "text": extracted_text,
        "page_count": page_count,
        "file_size": document.file_size,
    }


# =========================================================
# DOCUMENT MANAGEMENT
# =========================================================

@app.get("/documents")
def get_documents(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    documents = (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .all()
    )

    return [
        {
            "id": doc.id,
            "filename": doc.filename,
            "file_size": doc.file_size,
            "page_count": doc.page_count,
            "created_at": doc.created_at.isoformat(),
        }
        for doc in documents
    ]


@app.get("/documents/{document_id}/file")
def view_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
        .first()
    )

    if not document:
        raise HTTPException(
            404,
            "Document not found"
        )

    file_path = (
        UPLOAD_DIR
        / f"user_{current_user.id}"
        / document.stored_filename
    )

    if not file_path.is_file():
        raise HTTPException(
            404,
            "PDF file is missing from storage"
        )

    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                "inline; filename*=UTF-8''"
                + quote(document.filename)
            )
        },
    )


@app.delete("/documents/{document_id}")
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
        .first()
    )

    if not document:
        raise HTTPException(
            404,
            "Document not found"
        )

    file_path = (
        UPLOAD_DIR
        / f"user_{current_user.id}"
        / document.stored_filename
    )

    try:
        if file_path.is_file():
            file_path.unlink()

        db.delete(document)
        db.commit()

    except Exception:
        db.rollback()

        raise HTTPException(
            500,
            "Unable to delete document"
        )

    return {
        "message": "Document deleted successfully",
        "document_id": document_id
    }


# =========================================================
# AI SUMMARY
# =========================================================

@app.post("/summarize")
def summarize(
    request: SummaryRequest,
    current_user: User = Depends(get_current_user),
):
    if not request.text.strip():
        raise HTTPException(
            400,
            "Text cannot be empty"
        )

    prompt = f"""
You are DocuMind AI, an intelligent document assistant.

Summarize the following document with these sections:

1. Main topic
2. Important points
3. Key information
4. Conclusion

Use clear headings and bullet points.

DOCUMENT:
{request.text[:50000]}
"""

    return {
        "summary": ask_gemini(prompt)
    }


# =========================================================
# AI FLASHCARD GENERATION AND STORAGE
# =========================================================

@app.post("/generate-flashcards")
def generate_flashcards(
    request: FlashcardRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    if not request.text.strip():
        raise HTTPException(
            400,
            "Document text cannot be empty"
        )

    prompt = f"""
You are an expert educational flashcard generator.

Create exactly {request.number_of_cards} flashcards
using ONLY the supplied document.

Rules:
1. Each flashcard must contain one clear question.
2. Each answer must be concise and accurate.
3. Cover important concepts from the document.
4. Do not use outside information.
5. Avoid duplicate questions.
6. Return valid JSON only.
7. Keep questions and answers easy to understand.

Required JSON structure:

{{
    "title": "Document Flashcards",
    "cards": [
        {{
            "front": "What is ...?",
            "back": "It is ..."
        }}
    ]
}}

DOCUMENT:
{request.text[:30000]}
"""

    try:
        result_text = ask_gemini(prompt)
        result = extract_json_response(result_text)

        cards = result.get("cards", [])

        if not isinstance(cards, list):
            raise ValueError(
                "Gemini returned an invalid cards format."
            )

        if len(cards) != request.number_of_cards:
            raise ValueError(
                f"Expected {request.number_of_cards} cards, "
                f"but received {len(cards)}."
            )

        validated_cards = []

        for card in cards:
            if not isinstance(card, dict):
                raise ValueError("Invalid flashcard format.")

            front = str(card.get("front", "")).strip()
            back = str(card.get("back", "")).strip()

            if not front or not back:
                raise ValueError(
                    "A flashcard has missing content."
                )

            validated_cards.append({
                "front": front,
                "back": back
            })

        title = str(
            result.get("title", "Document Flashcards")
        ).strip() or "Document Flashcards"

        # Save generated flashcards in SQLite
        flashcard_set = FlashcardSet(
            user_id=current_user.id,
            title=title,
            cards=json.dumps(validated_cards),
        )

        db.add(flashcard_set)
        db.commit()
        db.refresh(flashcard_set)

        return {
            "id": flashcard_set.id,
            "title": flashcard_set.title,
            "cards": validated_cards,
            "created_at": flashcard_set.created_at.isoformat(),
            "message": "Flashcards generated and saved successfully"
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as exc:
        db.rollback()

        raise HTTPException(
            500,
            f"Flashcard generation failed: {exc}"
        )


# =========================================================
# SAVED FLASHCARD MANAGEMENT
# =========================================================

@app.get("/flashcards")
def get_flashcard_sets(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    flashcard_sets = (
        db.query(FlashcardSet)
        .filter(
            FlashcardSet.user_id == current_user.id
        )
        .order_by(
            FlashcardSet.created_at.desc()
        )
        .all()
    )

    return [
        {
            "id": item.id,
            "title": item.title,
            "cards": json.loads(item.cards),
            "created_at": item.created_at.isoformat(),
        }
        for item in flashcard_sets
    ]


@app.get("/flashcards/{flashcard_id}")
def get_flashcard_set(
    flashcard_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    flashcard_set = (
        db.query(FlashcardSet)
        .filter(
            FlashcardSet.id == flashcard_id,
            FlashcardSet.user_id == current_user.id,
        )
        .first()
    )

    if not flashcard_set:
        raise HTTPException(
            404,
            "Flashcard set not found"
        )

    return {
        "id": flashcard_set.id,
        "title": flashcard_set.title,
        "cards": json.loads(flashcard_set.cards),
        "created_at": flashcard_set.created_at.isoformat(),
    }


@app.delete("/flashcards/{flashcard_id}")
def delete_flashcard_set(
    flashcard_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    flashcard_set = (
        db.query(FlashcardSet)
        .filter(
            FlashcardSet.id == flashcard_id,
            FlashcardSet.user_id == current_user.id,
        )
        .first()
    )

    if not flashcard_set:
        raise HTTPException(
            404,
            "Flashcard set not found"
        )

    db.delete(flashcard_set)
    db.commit()

    return {
        "message": "Flashcard set deleted successfully",
        "id": flashcard_id
    }


# =========================================================
# AI CHAT
# =========================================================

@app.post("/chat")
def chat(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    user_question = (
        request.message or request.question or ""
    ).strip()

    if not user_question:
        raise HTTPException(
            400,
            "Message cannot be empty"
        )

    if request.conversation_id:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.id == request.conversation_id,
                Conversation.user_id == current_user.id,
            )
            .first()
        )

        if not conversation:
            raise HTTPException(
                404,
                "Conversation not found"
            )

    else:
        conversation = Conversation(
            title=user_question[:50],
            user_id=current_user.id,
        )

        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    try:
        history = (
            db.query(Message)
            .filter(
                Message.conversation_id == conversation.id
            )
            .order_by(Message.created_at.asc())
            .all()
        )

        conversation_history = "\n".join(
            f"{item.role}: {item.content}"
            for item in history
        )

        document_context = ""

        if request.document_text:
            document_context = (
                "\nDOCUMENT CONTEXT:\n"
                + request.document_text[:30000]
            )

        prompt = f"""
You are DocuMind AI, a helpful AI document assistant.

Use document context when relevant.
Use previous messages to understand follow-up questions.

If the answer is not in the document,
use general knowledge and say so.

PREVIOUS CONVERSATION:
{conversation_history}

{document_context}

USER QUESTION:
{user_question}

Provide a clear and helpful answer.
"""

        answer = ask_gemini(prompt)

        db.add(Message(
            conversation_id=conversation.id,
            role="user",
            content=user_question,
        ))

        db.add(Message(
            conversation_id=conversation.id,
            role="assistant",
            content=answer,
        ))

        conversation.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(conversation)

        return {
            "answer": answer,
            "conversation_id": conversation.id,
            "conversation_title": conversation.title,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as exc:
        db.rollback()

        raise HTTPException(
            500,
            f"Chat processing failed: {exc}"
        )


# =========================================================
# CONVERSATION HISTORY
# =========================================================

@app.get("/conversations")
def get_conversations(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    conversations = (
        db.query(Conversation)
        .filter(
            Conversation.user_id == current_user.id
        )
        .order_by(
            Conversation.updated_at.desc()
        )
        .all()
    )

    return [
        {
            "id": item.id,
            "title": item.title,
            "created_at": item.created_at.isoformat(),
            "updated_at": item.updated_at.isoformat(),
        }
        for item in conversations
    ]


@app.post("/conversations")
def create_conversation(
    request: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    conversation = Conversation(
        title=request.title,
        user_id=current_user.id,
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    return {
        "id": conversation.id,
        "title": conversation.title
    }


@app.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            404,
            "Conversation not found"
        )

    messages = (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation.id
        )
        .order_by(Message.created_at.asc())
        .all()
    )

    return {
        "id": conversation.id,
        "title": conversation.title,
        "messages": [
            {
                "id": item.id,
                "role": item.role,
                "content": item.content,
                "created_at": item.created_at.isoformat(),
            }
            for item in messages
        ],
    }


@app.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            404,
            "Conversation not found"
        )

    db.delete(conversation)
    db.commit()

    return {
        "message": "Conversation deleted successfully"
    }


# =========================================================
# HOME
# =========================================================

@app.get("/")
def home():
    return {
        "message": "DocuMind AI Backend is running",
        "version": "2.3.0"
    }
