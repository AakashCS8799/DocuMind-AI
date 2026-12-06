
import json
import re
import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from google import genai
from google.genai import types
from dotenv import load_dotenv


# =========================================================
# CONFIGURATION
# =========================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))

router = APIRouter()

API_KEY = os.getenv("GEMINI_API_KEY")

if not API_KEY:
    raise RuntimeError(
        "GEMINI_API_KEY is missing from backend/.env"
    )

client = genai.Client(api_key=API_KEY)

MODEL_NAME = "gemini-3.5-flash-lite"


# =========================================================
# REQUEST MODEL
# =========================================================

class QuizRequest(BaseModel):
    # Accept both property names used by frontend versions.
    text: str | None = None
    document_text: str | None = None

    number_of_questions: int = Field(
        default=10,
        ge=5,
        le=20
    )

    difficulty: str = "Medium"


# =========================================================
# JSON EXTRACTION
# =========================================================

def extract_json(response_text: str):
    """Extract JSON even if Gemini wraps it in Markdown fences."""

    if not response_text:
        raise ValueError(
            "Gemini returned an empty response."
        )

    cleaned = re.sub(
        r"^```(?:json)?\s*|\s*```$",
        "",
        response_text.strip(),
        flags=re.IGNORECASE
    )

    start = cleaned.find("{")
    end = cleaned.rfind("}")

    if start == -1 or end == -1:
        raise ValueError(
            "Gemini did not return valid JSON."
        )

    return json.loads(
        cleaned[start:end + 1]
    )


# =========================================================
# QUIZ GENERATION
# =========================================================

@router.post("/generate-quiz")
async def generate_quiz(request: QuizRequest):

    document_text = (
        request.text or request.document_text or ""
    ).strip()

    if len(document_text) < 50:
        raise HTTPException(
            status_code=400,
            detail="Document text must contain at least 50 characters."
        )

    if request.difficulty not in [
        "Easy",
        "Medium",
        "Hard"
    ]:
        raise HTTPException(
            status_code=400,
            detail="Difficulty must be Easy, Medium, or Hard."
        )

    try:
        document_text = document_text[:30000]

        prompt = f"""
You are an expert educational quiz generator.

Create exactly {request.number_of_questions}
multiple-choice questions using ONLY the supplied document.

Difficulty: {request.difficulty}

Rules:
1. Every question must have exactly four options.
2. Only one option must be correct.
3. Questions must test understanding of the document.
4. Do not create questions using outside knowledge.
5. Give a short explanation for every correct answer.
6. The correct_answer must be the exact text of one option.
7. Return valid JSON only.

Required JSON structure:

{{
    "title": "Quiz title",
    "questions": [
        {{
            "question": "Question text",
            "options": [
                "Option A",
                "Option B",
                "Option C",
                "Option D"
            ],
            "correct_answer": "Option A",
            "explanation": "Explanation based on the document."
        }}
    ]
}}

DOCUMENT:
{document_text}
"""

        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.4,
                response_mime_type="application/json"
            )
        )

        result = extract_json(response.text)

        questions = result.get("questions", [])

        if not isinstance(questions, list):
            raise ValueError(
                "Gemini returned an invalid questions format."
            )

        if len(questions) != request.number_of_questions:
            raise ValueError(
                f"Expected {request.number_of_questions} questions, "
                f"but received {len(questions)}."
            )

        validated_questions = []

        for question in questions:

            if not isinstance(question, dict):
                raise ValueError(
                    "Invalid question format."
                )

            options = question.get("options", [])
            correct_answer = str(
                question.get("correct_answer", "")
            )

            if not isinstance(options, list) or len(options) != 4:
                raise ValueError(
                    "Every question must contain exactly four options."
                )

            options = [
                str(option)
                for option in options
            ]

            if correct_answer not in options:
                raise ValueError(
                    "A correct answer does not match its options."
                )

            question_text = str(
                question.get("question", "")
            ).strip()

            if not question_text:
                raise ValueError(
                    "A question has missing text."
                )

            validated_questions.append({
                "question": question_text,
                "options": options,
                "correct_answer": correct_answer,
                "explanation": str(
                    question.get("explanation", "")
                )
            })

        return {
            "title": result.get(
                "title",
                "Document Knowledge Quiz"
            ),
            "questions": validated_questions
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            "Quiz generation error:",
            str(error)
        )

        raise HTTPException(
            status_code=500,
            detail=f"Quiz generation failed: {str(error)}"
        )
