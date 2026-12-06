
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload, FileText, Sparkles, LayoutDashboard, FolderOpen, Settings,
  Copy, Check, LoaderCircle, FileUp, Brain, Menu, X, RefreshCw,
  Send, MessageCircle, Bot, User, Trash2, Trophy, CheckCircle2,
  RotateCcw, LogOut, Eye, Plus, ChevronRight, FileCheck,
  BookOpen, Clock, FileQuestion, Lightbulb
} from "lucide-react";
import "./App.css";

const API_URL = "https://documind-ai-backend-l2zo.onrender.com";
const TOKEN_KEY = "documind_token";

/* API HELPER */

async function apiFetch(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData) && options.body) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;

    try {
      const data = await response.json();
      message = data.detail || data.message || message;
    } catch {
      // Keep default error message.
    }

    throw new Error(message);
  }

  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  return response;
}

/* FLASHCARD DATA HELPER */

function parseFlashcardCards(cards) {
  if (Array.isArray(cards)) {
    return cards;
  }

  if (typeof cards === "string") {
    try {
      const parsed = JSON.parse(cards);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
}

/* AUTHENTICATION */

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiFetch(
        mode === "login" ? "/auth/login" : "/auth/signup",
        {
          method: "POST",
          body: JSON.stringify(
            mode === "login"
              ? { email, password }
              : { name, email, password }
          ),
        }
      );

      onAuthenticated(data.access_token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
        background: "#f5f6fb",
      }}
    >
      <form
        onSubmit={submit}
        style={{
          width: "100%",
          maxWidth: 420,
          padding: 35,
          background: "#fff",
          borderRadius: 18,
          boxShadow: "0 10px 40px rgba(34,32,75,.09)",
        }}
      >
        <div
          style={{
            width: 55,
            height: 55,
            margin: "0 auto 16px",
            display: "grid",
            placeItems: "center",
            color: "#fff",
            background: "linear-gradient(135deg,#8065f4,#a18aff)",
            borderRadius: 15,
          }}
        >
          <Brain size={29} />
        </div>

        <h1 style={{ textAlign: "center", color: "#292940" }}>
          DocuMind AI
        </h1>

        <p
          style={{
            textAlign: "center",
            color: "#85899e",
            fontSize: 13,
            margin: "8px 0 25px",
          }}
        >
          Your intelligent document assistant
        </p>

        <div style={{ display: "flex", gap: 8, marginBottom: 22 }}>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            style={authTabStyle(mode === "login")}
          >
            Login
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            style={authTabStyle(mode === "signup")}
          >
            Create account
          </button>
        </div>

        {mode === "signup" && (
          <label style={authLabelStyle}>
            Full name
            <input
              style={authInputStyle}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              required
            />
          </label>
        )}

        <label style={authLabelStyle}>
          Email address
          <input
            style={authInputStyle}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        <label style={authLabelStyle}>
          Password
          <input
            style={authInputStyle}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            minLength={6}
            required
          />
        </label>

        {error && <div className="error-message">{error}</div>}

        <button
          className="primary-button"
          style={{ width: "100%", marginTop: 10 }}
          disabled={loading}
        >
          {loading ? (
            <LoaderCircle className="spin" size={18} />
          ) : mode === "login" ? (
            "Sign in"
          ) : (
            "Create account"
          )}
        </button>
      </form>
    </div>
  );
}

function authTabStyle(active) {
  return {
    flex: 1,
    padding: 11,
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    color: active ? "#fff" : "#777",
    background: active ? "#7257e8" : "#f1f0f8",
    fontWeight: 600,
  };
}

const authLabelStyle = {
  display: "block",
  marginBottom: 16,
  color: "#45465b",
  fontSize: 12,
  fontWeight: 600,
};

const authInputStyle = {
  display: "block",
  width: "100%",
  height: 43,
  padding: "0 12px",
  marginTop: 8,
  border: "1px solid #e5e3ef",
  borderRadius: 8,
  outline: "none",
  fontSize: 13,
  boxSizing: "border-box",
};

/* MAIN APPLICATION */

function App() {
  const [token, setToken] = useState(localStorage.getItem(TOKEN_KEY));
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Current PDF
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const [documentText, setDocumentText] = useState("");
  const [documentId, setDocumentId] = useState(null);
  const [summary, setSummary] = useState("");
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState("");

  const [loadingUpload, setLoadingUpload] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState("");

  // Document library
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [savedPdfUrl, setSavedPdfUrl] = useState("");

  // AI Chat
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatEndRef = useRef(null);

  // Quiz
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [questionCount, setQuestionCount] = useState(5);
  const [quizError, setQuizError] = useState("");

  // Flashcards
  const [flashcards, setFlashcards] = useState([]);
  const [flashcardTitle, setFlashcardTitle] = useState("");
  const [flashcardCount, setFlashcardCount] = useState(10);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);
  const [flashcardLoading, setFlashcardLoading] = useState(false);
  const [flashcardError, setFlashcardError] = useState("");

  // Saved flashcard sets
  const [savedFlashcardSets, setSavedFlashcardSets] = useState([]);
  const [loadingSavedFlashcards, setLoadingSavedFlashcards] = useState(false);
  const [openingFlashcardId, setOpeningFlashcardId] = useState(null);

  const [copied, setCopied] = useState(false);

  /* LOAD CHAT HISTORY */

  const loadConversations = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return;

    try {
      const data = await apiFetch("/conversations");
      setConversations(Array.isArray(data) ? data : []);
    } catch (err) {
      setChatError(err.message);
    }
  }, []);

  /* LOAD DOCUMENTS */

  const loadDocuments = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return;

    setLoadingDocuments(true);

    try {
      const data = await apiFetch("/documents");
      setDocuments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingDocuments(false);
    }
  }, []);

  /* LOAD SAVED FLASHCARDS */

  const loadFlashcardSets = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return;

    setLoadingSavedFlashcards(true);

    try {
      const data = await apiFetch("/flashcards");

      setSavedFlashcardSets(
        Array.isArray(data)
          ? data.map((item) => ({
              ...item,
              cards: parseFlashcardCards(item.cards),
            }))
          : []
      );
    } catch (err) {
      setFlashcardError(err.message);
    } finally {
      setLoadingSavedFlashcards(false);
    }
  }, []);

  /* CHECK LOGIN */

  useEffect(() => {
    let active = true;

    async function checkAuth() {
      const savedToken = localStorage.getItem(TOKEN_KEY);

      if (!savedToken) {
        if (active) setAuthChecking(false);
        return;
      }

      try {
        const user = await apiFetch("/auth/me");

        if (active) {
          setToken(savedToken);
          setCurrentUser(user);
        }
      } catch {
        localStorage.removeItem(TOKEN_KEY);

        if (active) {
          setToken(null);
          setCurrentUser(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    checkAuth();

    return () => {
      active = false;
    };
  }, []);

  /* INITIAL DATA */

  useEffect(() => {
    if (currentUser && token) {
      loadConversations();
      loadDocuments();
      loadFlashcardSets();
    }
  }, [
    currentUser,
    token,
    loadConversations,
    loadDocuments,
    loadFlashcardSets,
  ]);

  /* CHAT SCROLL */

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, loadingChat]);

  /* CLEAN UP PDF URLS */

  useEffect(() => {
    return () => {
      if (savedPdfUrl) URL.revokeObjectURL(savedPdfUrl);
    };
  }, [savedPdfUrl]);

  useEffect(() => {
    return () => {
      if (uploadedPdfUrl) URL.revokeObjectURL(uploadedPdfUrl);
    };
  }, [uploadedPdfUrl]);

  /* AUTHENTICATION ACTIONS */

  function handleAuthenticated(newToken, user) {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setCurrentUser(user);
    setActivePage("Dashboard");
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY);

    setToken(null);
    setCurrentUser(null);
    setConversations([]);
    setDocuments([]);
    setChatMessages([]);
    setConversationId(null);

    setDocumentText("");
    setDocumentId(null);
    setFile(null);
    setFileName("");
    setSummary("");
    setFlashcards([]);
    setFlashcardTitle("");
    setFlashcardIndex(0);
    setFlashcardFlipped(false);
    setSavedFlashcardSets([]);
    setFlashcardError("");
    setActivePage("Dashboard");
  }

  /* CHAT ACTIONS */

  function handleNewChat() {
    setConversationId(null);
    setChatMessages([]);
    setQuestion("");
    setChatError("");
    setActivePage("AI Chat");
    setSidebarOpen(false);
  }

  async function openConversation(id) {
    setChatError("");

    try {
      const data = await apiFetch(`/conversations/${id}`);

      setConversationId(data.id);

      setChatMessages(
        (data.messages || []).map((message) => ({
          role: message.role,
          content: message.content,
        }))
      );

      setQuestion("");
      setActivePage("AI Chat");
      setSidebarOpen(false);
    } catch (err) {
      setChatError(err.message);
    }
  }

  async function deleteConversation(id) {
    if (!window.confirm("Delete this conversation permanently?")) return;

    try {
      await apiFetch(`/conversations/${id}`, {
        method: "DELETE",
      });

      setConversations((items) =>
        items.filter((item) => item.id !== id)
      );

      if (conversationId === id) {
        setConversationId(null);
        setChatMessages([]);
      }
    } catch (err) {
      setChatError(err.message);
    }
  }

  async function handleAskQuestion(event) {
    event?.preventDefault();

    const message = question.trim();

    if (
      !message ||
      loadingChat ||
      (!documentText && !conversationId)
    ) {
      return;
    }

    setChatError("");
    setLoadingChat(true);

    setChatMessages((items) => [
      ...items,
      { role: "user", content: message },
    ]);

    setQuestion("");

    try {
      const data = await apiFetch("/chat", {
        method: "POST",
        body: JSON.stringify({
          message,
          document_text: documentText || null,
          conversation_id: conversationId,
        }),
      });

      setConversationId(data.conversation_id);

      setChatMessages((items) => [
        ...items,
        {
          role: "assistant",
          content: data.answer || "I couldn't generate an answer.",
        },
      ]);

      await loadConversations();
    } catch (err) {
      setChatError(err.message);

      setChatMessages((items) => items.slice(0, -1));
      setQuestion(message);
    } finally {
      setLoadingChat(false);
    }
  }

  /* PDF ACTIONS */

  function handleFileChange(event) {
    const selected = event.target.files?.[0];

    if (!selected) return;

    setError("");

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Please select a PDF file.");
      event.target.value = "";
      return;
    }

    if (selected.size > 20 * 1024 * 1024) {
      setError("The PDF file must be smaller than 20 MB.");
      event.target.value = "";
      return;
    }

    setFile(selected);
    setFileName(selected.name);
    setSummary("");

    setUploadedPdfUrl((oldUrl) => {
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      return URL.createObjectURL(selected);
    });
  }

  async function handleUpload() {
    if (!file) {
      setError("Please select a PDF file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoadingUpload(true);
    setError("");

    try {
      const data = await apiFetch("/upload-pdf", {
        method: "POST",
        body: formData,
      });

      setDocumentText(data.text || "");
      setDocumentId(data.document_id);
      setFileName(data.filename || file.name);
      setSummary("");
      setFlashcards([]);
      setFlashcardIndex(0);
      setFlashcardFlipped(false);

      await loadDocuments();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingUpload(false);
    }
  }

  async function handleSummarize() {
    if (!documentText) {
      setError("Upload a readable PDF before generating a summary.");
      return;
    }

    setLoadingSummary(true);
    setError("");

    try {
      const data = await apiFetch("/summarize", {
        method: "POST",
        body: JSON.stringify({
          text: documentText,
        }),
      });

      setSummary(data.summary || "No summary was returned.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingSummary(false);
    }
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Unable to copy summary.");
    }
  }

  /* SAVED DOCUMENT ACTIONS */

  async function viewSavedDocument(doc) {
    setError("");

    try {
      const response = await apiFetch(`/documents/${doc.id}/file`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      setSavedPdfUrl(url);
      setSelectedDocument(doc);
    } catch (err) {
      setError(err.message);
    }
  }

  function closeSavedDocument() {
    setSelectedDocument(null);
    setSavedPdfUrl("");
  }

  async function deleteSavedDocument(doc) {
    if (!window.confirm(`Delete "${doc.filename}"?`)) return;

    try {
      await apiFetch(`/documents/${doc.id}`, {
        method: "DELETE",
      });

      setDocuments((items) =>
        items.filter((item) => item.id !== doc.id)
      );

      if (selectedDocument?.id === doc.id) {
        closeSavedDocument();
      }

      if (documentId === doc.id) {
        setDocumentId(null);
        setDocumentText("");
        setFile(null);
        setFileName("");
        setSummary("");
        setUploadedPdfUrl("");
        setFlashcards([]);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  /* QUIZ ACTIONS */

  async function generateQuiz() {
    if (!documentText) {
      setQuizError("Upload a PDF on the Dashboard before generating a quiz.");
      return;
    }

    setQuizLoading(true);
    setQuizError("");
    setQuizQuestions([]);
    setQuizAnswers({});
    setQuizSubmitted(false);

    try {
      const data = await apiFetch("/generate-quiz", {
        method: "POST",
        body: JSON.stringify({
          text: documentText,
          number_of_questions: Number(questionCount),
          difficulty: "Medium",
        }),
      });

      const questions = data.questions || data.quiz || data;

      if (!Array.isArray(questions)) {
        throw new Error(
          "Unexpected quiz response. Check your quiz.py response format."
        );
      }

      setQuizQuestions(questions);
    } catch (err) {
      setQuizError(err.message);
    } finally {
      setQuizLoading(false);
    }
  }

  function submitQuiz() {
    setQuizSubmitted(true);
  }

  function resetQuiz() {
    setQuizAnswers({});
    setQuizSubmitted(false);
  }

  const quizScore = quizQuestions.reduce((score, item, index) => {
    const correct =
      item.correct_answer ??
      item.answer ??
      item.correctAnswer;

    return (
      score +
      (String(quizAnswers[index] ?? "") === String(correct) ? 1 : 0)
    );
  }, 0);

  /* FLASHCARD ACTIONS */

  async function generateFlashcards() {
    if (!documentText) {
      setFlashcardError(
        "Upload a PDF on the Dashboard before generating flashcards."
      );
      return;
    }

    setFlashcardLoading(true);
    setFlashcardError("");
    setFlashcards([]);
    setFlashcardIndex(0);
    setFlashcardFlipped(false);

    try {
      const data = await apiFetch("/generate-flashcards", {
        method: "POST",
        body: JSON.stringify({
          text: documentText,
          number_of_cards: Number(flashcardCount),
        }),
      });

      if (!Array.isArray(data.cards) || data.cards.length === 0) {
        throw new Error("No flashcards were returned by the AI.");
      }

      const validCards = data.cards.filter(
        (card) =>
          card &&
          typeof card.front === "string" &&
          typeof card.back === "string" &&
          card.front.trim() &&
          card.back.trim()
      );

      if (validCards.length === 0) {
        throw new Error("The AI returned invalid flashcard data.");
      }

      setFlashcards(validCards);
      setFlashcardTitle(data.title || "Document Flashcards");

      // Reload saved sets after successful generation.
      await loadFlashcardSets();

    } catch (err) {
      setFlashcardError(err.message);
    } finally {
      setFlashcardLoading(false);
    }
  }

  /* OPEN SAVED FLASHCARD SET */

  async function openSavedFlashcardSet(id) {
    setOpeningFlashcardId(id);
    setFlashcardError("");

    try {
      const data = await apiFetch(`/flashcards/${id}`);
      const cards = parseFlashcardCards(data.cards);

      if (cards.length === 0) {
        throw new Error("This flashcard set contains no valid cards.");
      }

      setFlashcards(cards);
      setFlashcardTitle(data.title || "Saved Flashcards");
      setFlashcardIndex(0);
      setFlashcardFlipped(false);

    } catch (err) {
      setFlashcardError(err.message);
    } finally {
      setOpeningFlashcardId(null);
    }
  }

  /* DELETE SAVED FLASHCARD SET */

  async function deleteSavedFlashcardSet(id, title) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${title}"?`
    );

    if (!confirmed) return;

    try {
      await apiFetch(`/flashcards/${id}`, {
        method: "DELETE",
      });

      setSavedFlashcardSets((items) =>
        items.filter((item) => item.id !== id)
      );

      setFlashcardError("");

    } catch (err) {
      setFlashcardError(err.message);
    }
  }

  function showNextFlashcard() {
    setFlashcardFlipped(false);
    setFlashcardIndex((index) =>
      Math.min(index + 1, flashcards.length - 1)
    );
  }

  function showPreviousFlashcard() {
    setFlashcardFlipped(false);
    setFlashcardIndex((index) => Math.max(index - 1, 0));
  }

  function shuffleFlashcards() {
    const shuffled = [...flashcards];

    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    setFlashcards(shuffled);
    setFlashcardIndex(0);
    setFlashcardFlipped(false);
  }

  function restartFlashcards() {
    setFlashcardIndex(0);
    setFlashcardFlipped(false);
  }

  /* LOADING SCREEN */

  if (authChecking) {
    return (
      <div className="auth-loading">
        <LoaderCircle className="spin" size={35} />
        <p>Checking your session...</p>
      </div>
    );
  }

  if (!currentUser || !token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const navItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "My Documents", icon: FolderOpen },
    { name: "AI Chat", icon: MessageCircle },
    { name: "AI Tools", icon: Sparkles },
    { name: "Quiz Generator", icon: Brain },
    { name: "Flashcards", icon: BookOpen },
    { name: "Settings", icon: Settings },
  ];

  /* MAIN UI */

  return (
    <div className="app-container">

      {/* MOBILE HEADER */}

      <header className="mobile-header">
        <div className="brand">
          <div className="brand-icon">
            <Brain size={21} />
          </div>
          <span>DocuMind <b>AI</b></span>
        </div>

        <button
          className="menu-button"
          onClick={() => setSidebarOpen((old) => !old)}
        >
          {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {/* SIDEBAR */}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>

        <div className="brand desktop-brand">
          <div className="brand-icon">
            <Brain size={23} />
          </div>
          <span>DocuMind <b>AI</b></span>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav>
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${
                activePage === name ? "active" : ""
              }`}
              onClick={() => {
                setActivePage(name);
                setSidebarOpen(false);
              }}
            >
              <Icon size={18} />
              <span>{name}</span>
            </button>
          ))}
        </nav>

        <button className="nav-item" onClick={handleNewChat}>
          <Plus size={18} />
          New Chat
        </button>

        <div className="sidebar-label chat-history-label">
          CHAT HISTORY
        </div>

        <div className="history-list">
          {conversations.length === 0 ? (
            <p className="history-empty">
              Your conversations will appear here.
            </p>
          ) : (
            conversations.map((item) => (
              <div
                className={`history-item ${
                  conversationId === item.id ? "active" : ""
                }`}
                key={item.id}
              >
                <button
                  className="history-open"
                  onClick={() => openConversation(item.id)}
                  title={item.title}
                >
                  <MessageCircle size={15} />
                  <span>{item.title || "New Chat"}</span>
                </button>

                <button
                  className="history-delete"
                  onClick={() => deleteConversation(item.id)}
                  title="Delete conversation"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <Lightbulb size={19} />
            <h4>Study smarter with AI</h4>
            <p>
              Upload documents, generate summaries and test your knowledge
              with AI-powered quizzes and flashcards.
            </p>
          </div>

          <div className="profile">
            <div className="profile-avatar">
              {(currentUser.name || "U").charAt(0).toUpperCase()}
            </div>

            <div className="profile-info">
              <strong>{currentUser.name || "User"}</strong>
              <small>{currentUser.email}</small>
            </div>

            <button
              className="logout-button"
              onClick={handleLogout}
              title="Log out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        <header className="topbar">
          <div>
            <div className="breadcrumb">
              Workspace / {activePage}
            </div>
            <h1>{activePage}</h1>
          </div>

          <div className="topbar-right">
            <div className="status-indicator">
              <span />
              AI Powered
            </div>

            <div className="top-avatar">
              {(currentUser.name || "U").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {error && (
          <div className="error-message">
            {error}
            <button
              onClick={() => setError("")}
              style={{
                float: "right",
                border: "none",
                background: "transparent",
                cursor: "pointer",
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* DASHBOARD */}

        {activePage === "Dashboard" && (
          <section className="dashboard">

            <div className="welcome-section">
              <div>
                <h2>
                  Welcome back, {currentUser.name?.split(" ")[0] || "there"}!
                </h2>
                <p>
                  Turn your documents into knowledge. Upload a PDF to
                  summarize, ask questions and generate quizzes with AI.
                </p>
              </div>

              <div className="welcome-icon">
                <Brain size={42} />
              </div>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon purple">
                  <FileText size={22} />
                </div>
                <div>
                  <p>Total Documents</p>
                  <h3>{documents.length}</h3>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon blue">
                  <MessageCircle size={22} />
                </div>
                <div>
                  <p>Conversations</p>
                  <h3>{conversations.length}</h3>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon green">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <p>Current PDF</p>
                  <h3>{documentText ? "Ready" : "None"}</h3>
                </div>
              </div>
            </div>

            <div className="section-heading">
              <h2>Document workspace</h2>
              <p>Upload your PDF and start working with AI.</p>
            </div>

            {/* UPLOAD */}

            <div className="upload-card">
              <div className="upload-area">
                <div className="upload-icon">
                  <FileUp size={30} />
                </div>

                <h3>Upload your PDF document</h3>

                <p>
                  Choose a PDF file from your computer. DocuMind AI will
                  extract its content and help you understand it.
                </p>

                <label className="choose-file-button">
                  <Upload size={16} />
                  Choose PDF File
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    hidden
                  />
                </label>

                <small>PDF format · Maximum file size 20 MB</small>

                {file && (
                  <div className="selected-file">
                    <FileText size={24} />

                    <div className="selected-file-info">
                      <strong>{fileName}</strong>
                      <small>
                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                      </small>
                    </div>

                    <CheckCircle2 size={19} />
                  </div>
                )}

                {documentText && !file && (
                  <div className="selected-file">
                    <FileCheck size={24} />
                    <div className="selected-file-info">
                      <strong>{fileName}</strong>
                      <small>Document ready to use</small>
                    </div>
                    <CheckCircle2 size={19} />
                  </div>
                )}

                <button
                  className="primary-button upload-button"
                  onClick={handleUpload}
                  disabled={!file || loadingUpload}
                >
                  {loadingUpload ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Upload size={17} />
                  )}
                  {loadingUpload ? "Uploading PDF..." : "Upload Document"}
                </button>
              </div>
            </div>

            {/* UPLOADED DOCUMENT RESULT */}

            {documentText && (
              <div className="result-card">
                <div className="result-heading">
                  <div>
                    <div className="success-label">
                      <CheckCircle2 size={15} />
                      DOCUMENT UPLOADED SUCCESSFULLY
                    </div>

                    <h2>{fileName}</h2>
                    <p>Your document is ready for AI processing.</p>
                  </div>

                  <button
                    className="reset-button"
                    onClick={() => {
                      setFile(null);
                      setFileName("");
                      setDocumentText("");
                      setDocumentId(null);
                      setSummary("");
                      setUploadedPdfUrl("");
                      setFlashcards([]);
                      setFlashcardIndex(0);
                    }}
                  >
                    <RefreshCw size={15} />
                    Reset
                  </button>
                </div>

                <div className="pdf-details">
                  <div>
                    <FileText size={20} />
                    <span>File type</span>
                    <strong>PDF Document</strong>
                  </div>

                  <div>
                    <BookOpen size={20} />
                    <span>Extracted text</span>
                    <strong>
                      {documentText.length.toLocaleString()} characters
                    </strong>
                  </div>

                  <div>
                    <CheckCircle2 size={20} />
                    <span>Processing</span>
                    <strong>Completed</strong>
                  </div>
                </div>

                {uploadedPdfUrl && (
                  <div className="pdf-preview-card">
                    <h3>
                      <Eye size={18} />
                      PDF Preview
                    </h3>

                    <iframe
                      className="pdf-preview-frame"
                      src={uploadedPdfUrl}
                      title="Uploaded PDF preview"
                    />
                  </div>
                )}

                <div className="extracted-text">
                  <h3>
                    <FileText size={17} />
                    Extracted document text
                  </h3>

                  <p>
                    {documentText.length > 3000
                      ? documentText.slice(0, 3000) +
                        "\n\n... More text available for AI processing."
                      : documentText}
                  </p>
                </div>

                <button
                  className="primary-button summarize-button"
                  onClick={handleSummarize}
                  disabled={loadingSummary}
                >
                  {loadingSummary ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Sparkles size={17} />
                  )}
                  {loadingSummary
                    ? "Generating Summary..."
                    : "Generate AI Summary"}
                </button>

                <button
                  className="reset-button chat-open-button"
                  onClick={() => setActivePage("AI Chat")}
                >
                  <MessageCircle size={16} />
                  Ask Questions
                </button>

                <button
                  className="reset-button"
                  onClick={() => setActivePage("Quiz Generator")}
                >
                  <Brain size={16} />
                  Generate Quiz
                </button>

                <button
                  className="reset-button"
                  onClick={() => setActivePage("Flashcards")}
                >
                  <BookOpen size={16} />
                  Generate Flashcards
                </button>
              </div>
            )}

            {/* SUMMARY */}

            {summary && (
              <div className="summary-card">
                <div className="summary-heading">
                  <div className="summary-title">
                    <div className="summary-icon">
                      <Sparkles size={21} />
                    </div>

                    <div>
                      <h2>AI Document Summary</h2>
                      <p>Key information extracted by DocuMind AI</p>
                    </div>
                  </div>

                  <button className="copy-button" onClick={copySummary}>
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? "Copied" : "Copy Summary"}
                  </button>
                </div>

                <div className="summary-content">
                  {summary}
                </div>

                <div className="summary-footer">
                  <Sparkles size={14} />
                  Generated using Google Gemini AI
                </div>
              </div>
            )}

            {/* QUICK ACTIONS */}

            <div className="section-heading">
              <h2>Explore AI features</h2>
              <p>Continue working with your uploaded documents.</p>
            </div>

            <div className="tools-grid">
              <div className="tool-card">
                <div className="tool-icon">
                  <MessageCircle size={24} />
                </div>
                <h3>AI Document Chat</h3>
                <p>Ask questions and get answers from your document.</p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("AI Chat")}
                >
                  Open AI Chat <ChevronRight size={15} />
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <Brain size={24} />
                </div>
                <h3>Quiz Generator</h3>
                <p>Generate multiple-choice questions from your PDF.</p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Quiz Generator")}
                >
                  Generate Quiz <ChevronRight size={15} />
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <BookOpen size={24} />
                </div>
                <h3>AI Flashcards</h3>
                <p>
                  Learn important concepts using interactive question and answer cards.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Flashcards")}
                >
                  Create Flashcards <ChevronRight size={15} />
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <FolderOpen size={24} />
                </div>
                <h3>Document Library</h3>
                <p>View and manage your previously uploaded PDFs.</p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("My Documents")}
                >
                  View Documents <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* MY DOCUMENTS */}

        {activePage === "My Documents" && (
          <section className="page-content">
            <div className="section-heading">
              <h2>Your document library</h2>
              <p>All PDFs uploaded to your DocuMind AI account.</p>
            </div>

            {loadingDocuments ? (
              <div className="empty-page">
                <LoaderCircle className="spin" size={35} />
                <h2>Loading documents...</h2>
              </div>
            ) : documents.length === 0 ? (
              <div className="empty-page">
                <FolderOpen size={45} />
                <h2>No documents yet</h2>
                <p>
                  Upload a PDF from your Dashboard to see it in your
                  document library.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Dashboard")}
                >
                  <Upload size={16} />
                  Upload PDF
                </button>
              </div>
            ) : (
              <div className="tools-grid">
                {documents.map((doc) => (
                  <div className="tool-card" key={doc.id}>
                    <div className="tool-icon">
                      <FileText size={25} />
                    </div>

                    <h3 title={doc.filename}>
                      {doc.filename}
                    </h3>

                    <p>
                      {doc.page_count ?? "—"} pages
                      {" · "}
                      {((doc.file_size || 0) / (1024 * 1024)).toFixed(2)} MB
                    </p>

                    <small style={{ color: "#999", marginBottom: 15 }}>
                      <Clock size={12} style={{ verticalAlign: "middle" }} />
                      {" "}
                      {doc.created_at
                        ? new Date(doc.created_at).toLocaleString()
                        : "Upload date unavailable"}
                    </small>

                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        marginTop: "auto",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        className="primary-button"
                        onClick={() => viewSavedDocument(doc)}
                      >
                        <Eye size={15} /> View
                      </button>

                      <button
                        className="reset-button"
                        onClick={() => deleteSavedDocument(doc)}
                      >
                        <Trash2 size={15} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedDocument && savedPdfUrl && (
              <div className="result-card" style={{ marginTop: 25 }}>
                <div className="result-heading">
                  <div>
                    <h2>{selectedDocument.filename}</h2>
                    <p>Saved PDF preview</p>
                  </div>

                  <button
                    className="reset-button"
                    onClick={closeSavedDocument}
                  >
                    <X size={16} /> Close
                  </button>
                </div>

                <iframe
                  className="pdf-preview-frame"
                  src={savedPdfUrl}
                  title="Saved PDF preview"
                />
              </div>
            )}
          </section>
        )}

        {/* AI CHAT */}

        {activePage === "AI Chat" && (
          <section className="chat-page">
            <div className="chat-info">
              <div className="chat-info-icon">
                <Bot size={23} />
              </div>

              <div>
                <h2>DocuMind AI Assistant</h2>
                <p>
                  Ask questions about your uploaded PDF and get AI-powered answers.
                </p>
              </div>
            </div>

            {documentText && (
              <div className="chat-document">
                <FileText size={22} />

                <div>
                  <strong>{fileName}</strong>
                  <small>Document loaded and ready for questions</small>
                </div>

                <div className="document-ready">
                  <CheckCircle2 size={14} />
                  Ready
                </div>
              </div>
            )}

            {!documentText && conversationId && (
              <div className="chat-document">
                <MessageCircle size={21} />
                <div>
                  <strong>Saved conversation</strong>
                  <small>Continuing your previous conversation</small>
                </div>
              </div>
            )}

            <div className="chat-messages">
              {chatMessages.length === 0 && (
                <div className="chat-welcome">
                  <div className="chat-welcome-icon">
                    <Bot size={30} />
                  </div>

                  <h3>How can I help you?</h3>

                  <p>
                    {documentText
                      ? "Your PDF is ready. Ask anything about its content."
                      : conversationId
                        ? "Continue asking questions in this saved conversation."
                        : "Upload a PDF from the Dashboard to start a document conversation."}
                  </p>

                  {documentText && (
                    <div className="suggested-questions">
                      {[
                        "Summarize this document",
                        "What are the main topics?",
                        "Explain the important points",
                      ].map((text) => (
                        <button
                          key={text}
                          onClick={() => setQuestion(text)}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {chatMessages.map((message, index) => (
                <div
                  className={`chat-message ${
                    message.role === "user" ? "user-message" : ""
                  }`}
                  key={`${index}-${message.role}`}
                >
                  <div className="message-avatar">
                    {message.role === "user" ? (
                      <User size={17} />
                    ) : (
                      <Bot size={17} />
                    )}
                  </div>

                  <div className="message-content">
                    <strong>
                      {message.role === "user" ? "You" : "DocuMind AI"}
                    </strong>

                    <p>{message.content}</p>
                  </div>
                </div>
              ))}

              {loadingChat && (
                <div className="chat-message">
                  <div className="message-avatar">
                    <Bot size={17} />
                  </div>

                  <div className="message-content">
                    <strong>DocuMind AI</strong>
                    <p className="thinking-text">
                      <LoaderCircle className="spin" size={16} />
                      Thinking...
                    </p>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <div className="error-message">
                {chatError}
                <button
                  onClick={() => setChatError("")}
                  style={{
                    float: "right",
                    border: 0,
                    background: "transparent",
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {(documentText || conversationId) ? (
              <form className="chat-input-area" onSubmit={handleAskQuestion}>
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question about your document..."
                  disabled={loadingChat}
                />

                <button
                  className="send-button"
                  type="submit"
                  disabled={!question.trim() || loadingChat}
                >
                  {loadingChat ? (
                    <LoaderCircle className="spin" size={19} />
                  ) : (
                    <Send size={19} />
                  )}
                </button>
              </form>
            ) : (
              <div className="chat-notice">
                <FileUp size={16} style={{ verticalAlign: "middle" }} />
                {" "}
                Upload a PDF from the Dashboard to start a new document chat.
                <button
                  className="reset-button"
                  style={{ marginLeft: 10 }}
                  onClick={() => setActivePage("Dashboard")}
                >
                  Upload PDF
                </button>
              </div>
            )}

            <div className="chat-bottom">
              <span>
                <Sparkles size={13} />
                Powered by Google Gemini AI
              </span>

              <button
                disabled={chatMessages.length === 0}
                onClick={() => {
                  setChatMessages([]);
                  setConversationId(null);
                  setQuestion("");
                }}
              >
                <Trash2 size={13} />
                Clear chat
              </button>
            </div>
          </section>
        )}

        {/* AI TOOLS */}

        {activePage === "AI Tools" && (
          <section className="ai-tools-page">
            <div className="section-heading">
              <h2>AI-powered tools</h2>
              <p>
                Use intelligent features to understand your documents faster.
              </p>
            </div>

            <div className="tools-grid">
              <div className="tool-card">
                <div className="tool-icon">
                  <Sparkles size={25} />
                </div>
                <h3>AI Summarizer</h3>
                <p>Generate clear summaries of long PDF documents.</p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Dashboard")}
                >
                  Open Summarizer
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <MessageCircle size={25} />
                </div>
                <h3>Document Chat</h3>
                <p>Ask questions and receive answers based on your PDF.</p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("AI Chat")}
                >
                  Start Chat
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <FileQuestion size={25} />
                </div>
                <h3>Quiz Generator</h3>
                <p>
                  Test your knowledge with automatically generated questions.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Quiz Generator")}
                >
                  Create Quiz
                </button>
              </div>

              <div className="tool-card">
                <div className="tool-icon">
                  <BookOpen size={25} />
                </div>
                <h3>AI Flashcards</h3>
                <p>
                  Create interactive question and answer cards from your PDF.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Flashcards")}
                >
                  Create Flashcards
                </button>
              </div>
            </div>
          </section>
        )}

        {/* QUIZ GENERATOR */}

        {activePage === "Quiz Generator" && (
          <section className="page-content">
            <div className="section-heading">
              <h2>AI Quiz Generator</h2>
              <p>
                Generate multiple-choice questions from your uploaded PDF.
              </p>
            </div>

            <div className="quiz-generator-panel">
              <div className="quiz-panel-heading">
                <div className="quiz-heading-icon">
                  <Brain size={27} />
                </div>

                <div>
                  <h2>Test your knowledge</h2>
                  <p>
                    Create an interactive quiz based on your document.
                  </p>
                </div>
              </div>

              {documentText ? (
                <div className="quiz-document-info">
                  <FileText size={25} />

                  <div>
                    <strong>{fileName}</strong>
                    <small>Document successfully loaded</small>
                  </div>

                  <span>
                    <CheckCircle2 size={15} />
                    Ready
                  </span>
                </div>
              ) : (
                <div className="quiz-upload-notice">
                  <FileUp size={25} />

                  <div>
                    <strong>No document uploaded</strong>
                    <p>
                      Upload a PDF from the Dashboard before generating a quiz.
                    </p>
                  </div>

                  <button
                    className="primary-button"
                    onClick={() => setActivePage("Dashboard")}
                  >
                    Upload PDF
                  </button>
                </div>
              )}

              <div className="quiz-settings">
                <div>
                  <label>Number of questions</label>

                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                  </select>
                </div>

                <button
                  className="primary-button generate-quiz-button"
                  onClick={generateQuiz}
                  disabled={!documentText || quizLoading}
                >
                  {quizLoading ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Sparkles size={17} />
                  )}
                  {quizLoading ? "Generating..." : "Generate Quiz"}
                </button>
              </div>

              {quizError && (
                <div className="error-message">{quizError}</div>
              )}

              {quizLoading && (
                <div className="empty-page">
                  <LoaderCircle className="spin" size={32} />
                  <h2>Generating your quiz...</h2>
                  <p>
                    AI is preparing questions from your document.
                  </p>
                </div>
              )}

              {quizQuestions.length > 0 && (
                <div className="quiz-content">
                  <div className="quiz-progress-heading">
                    <div>
                      <h3>Your document quiz</h3>
                      <p>
                        Choose the correct answer for each question.
                      </p>
                    </div>

                    <span className="quiz-question-count">
                      {quizQuestions.length} Questions
                    </span>
                  </div>

                  {quizSubmitted && (
                    <div className="quiz-result-card">
                      <div className="quiz-result-icon">
                        <Trophy size={27} />
                      </div>

                      <div>
                        <h2>Quiz completed!</h2>
                        <p>Here is your final result.</p>
                      </div>

                      <div className="quiz-score">
                        {quizScore}/{quizQuestions.length}
                      </div>
                    </div>
                  )}

                  {quizQuestions.map((item, index) => {
                    const options = item.options || item.choices || [];

                    const correct =
                      item.correct_answer ??
                      item.answer ??
                      item.correctAnswer;

                    return (
                      <article className="quiz-question-card" key={index}>
                        <div className="quiz-question-top">
                          <span>Question {index + 1}</span>

                          {quizSubmitted && (
                            String(quizAnswers[index] ?? "") === String(correct) ? (
                              <span className="answer-correct">Correct</span>
                            ) : (
                              <span className="answer-wrong">Incorrect</span>
                            )
                          )}
                        </div>

                        <h3>{item.question || item.prompt}</h3>

                        <div className="quiz-options">
                          {options.map((option, optionIndex) => {
                            const value =
                              typeof option === "object"
                                ? option.value ?? option.text ?? option.label
                                : option;

                            const isSelected =
                              String(quizAnswers[index] ?? "") === String(value);

                            const isCorrect =
                              quizSubmitted &&
                              String(value) === String(correct);

                            const isWrong =
                              quizSubmitted &&
                              isSelected &&
                              !isCorrect;

                            const letters = ["A", "B", "C", "D", "E", "F"];

                            return (
                              <button
                                type="button"
                                className={`quiz-option ${
                                  isSelected ? "selected" : ""
                                } ${
                                  isCorrect ? "correct-option" : ""
                                } ${
                                  isWrong ? "wrong-option" : ""
                                }`}
                                key={optionIndex}
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setQuizAnswers((old) => ({
                                    ...old,
                                    [index]: value,
                                  }))
                                }
                              >
                                <span className="option-letter">
                                  {letters[optionIndex] || optionIndex + 1}
                                </span>

                                <span className="option-text">
                                  {String(value)}
                                </span>

                                {isCorrect && <CheckCircle2 size={17} />}
                                {isWrong && <X size={17} />}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <div className="quiz-explanation">
                            <div className="explanation-heading">
                              <Lightbulb size={16} />
                              Correct answer
                            </div>

                            <p>
                              {String(correct ?? "Not provided")}
                              {item.explanation
                                ? ` — ${item.explanation}`
                                : ""}
                            </p>
                          </div>
                        )}
                      </article>
                    );
                  })}

                  <div className="quiz-actions">
                    {!quizSubmitted ? (
                      <button
                        className="primary-button submit-quiz-button"
                        onClick={submitQuiz}
                        disabled={
                          Object.keys(quizAnswers).length !== quizQuestions.length
                        }
                      >
                        <CheckCircle2 size={17} />
                        Submit Answers
                      </button>
                    ) : (
                      <>
                        <button
                          className="reset-button"
                          onClick={resetQuiz}
                        >
                          <RotateCcw size={16} />
                          Try Again
                        </button>

                        <button
                          className="primary-button"
                          onClick={generateQuiz}
                          disabled={quizLoading}
                        >
                          <RefreshCw size={16} />
                          Generate New Quiz
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* FLASHCARDS */}

        {activePage === "Flashcards" && (
          <section className="page-content flashcards-page">

            <div className="section-heading">
              <h2>AI Flashcard Generator</h2>
              <p>
                Turn your PDF into interactive flashcards and improve your learning.
              </p>
            </div>

            <div className="quiz-generator-panel">

              <div className="quiz-panel-heading">
                <div className="quiz-heading-icon">
                  <BookOpen size={27} />
                </div>

                <div>
                  <h2>Learn with flashcards</h2>
                  <p>
                    Generate questions and answers from your uploaded document.
                  </p>
                </div>
              </div>

              {documentText ? (
                <div className="quiz-document-info">
                  <FileText size={25} />

                  <div>
                    <strong>{fileName}</strong>
                    <small>Document successfully loaded</small>
                  </div>

                  <span>
                    <CheckCircle2 size={15} />
                    Ready
                  </span>
                </div>
              ) : (
                <div className="quiz-upload-notice">
                  <FileUp size={25} />

                  <div>
                    <strong>No document uploaded</strong>
                    <p>
                      Upload a PDF from the Dashboard before generating flashcards.
                    </p>
                  </div>

                  <button
                    className="primary-button"
                    onClick={() => setActivePage("Dashboard")}
                  >
                    Upload PDF
                  </button>
                </div>
              )}

              <div className="flashcard-settings">
                <div>
                  <label htmlFor="flashcard-count">
                    Number of flashcards
                  </label>

                  <select
                    id="flashcard-count"
                    value={flashcardCount}
                    onChange={(e) =>
                      setFlashcardCount(Number(e.target.value))
                    }
                  >
                    <option value={5}>5 Flashcards</option>
                    <option value={10}>10 Flashcards</option>
                    <option value={15}>15 Flashcards</option>
                    <option value={20}>20 Flashcards</option>
                  </select>
                </div>

                <button
                  className="primary-button generate-quiz-button"
                  onClick={generateFlashcards}
                  disabled={!documentText || flashcardLoading}
                >
                  {flashcardLoading ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Sparkles size={17} />
                  )}

                  {flashcardLoading
                    ? "Generating..."
                    : "Generate Flashcards"}
                </button>
              </div>

              {flashcardError && (
                <div className="error-message">
                  {flashcardError}
                  <button
                    onClick={() => setFlashcardError("")}
                    style={{
                      float: "right",
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              {flashcardLoading && (
                <div className="empty-page">
                  <LoaderCircle className="spin" size={35} />
                  <h2>Creating your flashcards...</h2>
                  <p>
                    AI is identifying important concepts from your document.
                  </p>
                </div>
              )}

              {flashcards.length > 0 && !flashcardLoading && (
                <div className="flashcard-study-area">

                  <div className="flashcard-study-header">
                    <div>
                      <h3>{flashcardTitle}</h3>
                      <p>
                        Click the card to reveal the answer.
                      </p>
                    </div>

                    <span className="flashcard-counter">
                      {flashcardIndex + 1} / {flashcards.length}
                    </span>
                  </div>

                  <div className="flashcard-progress">
                    <div
                      className="flashcard-progress-fill"
                      style={{
                        width: `${
                          ((flashcardIndex + 1) / flashcards.length) * 100
                        }%`,
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    className={`flashcard ${
                      flashcardFlipped ? "flipped" : ""
                    }`}
                    onClick={() =>
                      setFlashcardFlipped((old) => !old)
                    }
                    aria-label={
                      flashcardFlipped
                        ? "Show question"
                        : "Reveal answer"
                    }
                  >
                    <span className="flashcard-label">
                      {flashcardFlipped ? "ANSWER" : "QUESTION"}
                    </span>

                    <span className="flashcard-content">
                      {flashcardFlipped
                        ? flashcards[flashcardIndex]?.back
                        : flashcards[flashcardIndex]?.front}
                    </span>

                    <span className="flashcard-flip-hint">
                      <RotateCcw size={15} />
                      Click to {flashcardFlipped ? "see question" : "reveal answer"}
                    </span>
                  </button>

                  <div className="flashcard-navigation">
                    <button
                      className="reset-button"
                      onClick={showPreviousFlashcard}
                      disabled={flashcardIndex === 0}
                    >
                      <ChevronRight
                        size={17}
                        style={{ transform: "rotate(180deg)" }}
                      />
                      Previous
                    </button>

                    <button
                      className="reset-button"
                      onClick={shuffleFlashcards}
                    >
                      <RefreshCw size={16} />
                      Shuffle
                    </button>

                    {flashcardIndex < flashcards.length - 1 ? (
                      <button
                        className="primary-button"
                        onClick={showNextFlashcard}
                      >
                        Next
                        <ChevronRight size={17} />
                      </button>
                    ) : (
                      <button
                        className="primary-button"
                        onClick={restartFlashcards}
                      >
                        <RotateCcw size={16} />
                        Restart
                      </button>
                    )}
                  </div>

                  <p className="flashcard-study-tip">
                    <Lightbulb size={15} />
                    Try answering the question before flipping the card.
                  </p>

                </div>
              )}

            </div>

            {/* SAVED FLASHCARDS */}

            <div className="section-heading" style={{ marginTop: 35 }}>
              <h2>
                <BookOpen
                  size={22}
                  style={{
                    verticalAlign: "middle",
                    marginRight: 8,
                  }}
                />
                Saved Flashcards
              </h2>

              <p>
                Reopen and study your previously generated flashcard sets.
              </p>
            </div>

            <div style={{ marginBottom: 20 }}>
              <button
                className="reset-button"
                onClick={loadFlashcardSets}
                disabled={loadingSavedFlashcards}
              >
                {loadingSavedFlashcards ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <RefreshCw size={15} />
                )}
                Refresh Saved Flashcards
              </button>
            </div>

            {loadingSavedFlashcards && savedFlashcardSets.length === 0 ? (
              <div className="empty-page">
                <LoaderCircle className="spin" size={32} />
                <h2>Loading saved flashcards...</h2>
              </div>
            ) : savedFlashcardSets.length === 0 ? (
              <div className="empty-page">
                <BookOpen size={42} />

                <h2>No saved flashcards yet</h2>

                <p>
                  Generate flashcards from your PDF. Your saved sets
                  will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="tools-grid">

                {savedFlashcardSets.map((set) => (
                  <div
                    className="tool-card"
                    key={set.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      position: "relative",
                    }}
                  >
                    <div className="tool-icon">
                      <BookOpen size={25} />
                    </div>

                    <h3 title={set.title}>
                      {set.title || "Untitled Flashcards"}
                    </h3>

                    <p>
                      <BookOpen
                        size={14}
                        style={{
                          verticalAlign: "middle",
                          marginRight: 5,
                        }}
                      />
                      {set.cards?.length || set.card_count || 0} Flashcards
                    </p>

                    <small
                      style={{
                        color: "#9293a5",
                        marginBottom: 18,
                      }}
                    >
                      <Clock
                        size={13}
                        style={{
                          verticalAlign: "middle",
                          marginRight: 5,
                        }}
                      />

                      {set.created_at
                        ? new Date(set.created_at).toLocaleString()
                        : "Date unavailable"}
                    </small>

                    <div
                      style={{
                        display: "flex",
                        gap: 9,
                        marginTop: "auto",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        className="primary-button"
                        onClick={() => openSavedFlashcardSet(set.id)}
                        disabled={openingFlashcardId === set.id}
                      >
                        {openingFlashcardId === set.id ? (
                          <LoaderCircle className="spin" size={15} />
                        ) : (
                          <Eye size={15} />
                        )}

                        Study
                      </button>

                      <button
                        className="reset-button"
                        onClick={() =>
                          deleteSavedFlashcardSet(
                            set.id,
                            set.title || "Untitled Flashcards"
                          )
                        }
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}

              </div>
            )}

          </section>
        )}

        {/* SETTINGS */}

        {activePage === "Settings" && (
          <section className="page-content">
            <div className="section-heading">
              <h2>Account settings</h2>
              <p>Manage your DocuMind AI account.</p>
            </div>

            <div className="result-card">
              <div className="summary-heading">
                <div className="summary-title">
                  <div className="summary-icon">
                    <User size={22} />
                  </div>

                  <div>
                    <h2>Profile information</h2>
                    <p>Your account details</p>
                  </div>
                </div>
              </div>

              <div className="pdf-details">
                <div>
                  <User size={20} />
                  <span>Name</span>
                  <strong>{currentUser.name || "User"}</strong>
                </div>

                <div>
                  <MessageCircle size={20} />
                  <span>Email</span>
                  <strong>{currentUser.email}</strong>
                </div>

                <div>
                  <CheckCircle2 size={20} />
                  <span>Account</span>
                  <strong>Active</strong>
                </div>
              </div>

              <button
                className="primary-button"
                onClick={handleLogout}
              >
                <LogOut size={17} />
                Log Out
              </button>
            </div>
          </section>
        )}

        <footer className="footer">
          DocuMind AI · Intelligent Document Assistant
        </footer>
      </main>
    </div>
  );
}

export default App;
