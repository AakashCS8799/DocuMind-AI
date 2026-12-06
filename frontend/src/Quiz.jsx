
import React, { useState } from "react";
import {
  Brain,
  Sparkles,
  BookOpen,
  CheckCircle,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Trophy,
  RotateCcw,
  LoaderCircle,
  FileText,
  Target,
  Clock,
} from "lucide-react";
import "./Quiz.css";

const API_URL = "https://documind-ai-backend-l2zo.onrender.com";

export default function Quiz({ documentText = "" }) {
  const [difficulty, setDifficulty] = useState("Medium");
  const [questionCount, setQuestionCount] = useState(10);
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const questions = quiz?.questions || [];
  const current = questions[currentQuestion];
  const answeredCount = Object.keys(answers).length;

  const score = questions.reduce((total, question, index) => {
    return total + (
      answers[index] === question.correct_answer ? 1 : 0
    );
  }, 0);

  const percentage = questions.length
    ? Math.round((score / questions.length) * 100)
    : 0;

  const generateQuiz = async () => {
    if (!documentText || documentText.trim().length < 50) {
      setError(
        "Please upload a PDF and wait for its text to be extracted before generating a quiz."
      );
      return;
    }

    setLoading(true);
    setError("");
    setQuiz(null);
    setAnswers({});
    setCurrentQuestion(0);
    setSubmitted(false);

    try {
      const response = await fetch(`${API_URL}/generate-quiz`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          document_text: documentText,
          number_of_questions: questionCount,
          difficulty,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to generate quiz.");
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error("The AI did not return any questions.");
      }

      setQuiz(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const selectAnswer = (option) => {
    if (submitted) return;

    setAnswers((previous) => ({
      ...previous,
      [currentQuestion]: option,
    }));
  };

  const submitQuiz = () => {
    if (answeredCount !== questions.length) {
      setError("Please answer all questions before submitting.");
      return;
    }

    setError("");
    setSubmitted(true);
  };

  const restartQuiz = () => {
    setQuiz(null);
    setAnswers({});
    setCurrentQuestion(0);
    setSubmitted(false);
    setError("");
  };

  const getOptionClass = (option, question, index) => {
    const selected = answers[index] === option;

    if (!submitted) {
      return selected ? "quiz-option selected" : "quiz-option";
    }

    if (option === question.correct_answer) {
      return "quiz-option correct";
    }

    if (selected && option !== question.correct_answer) {
      return "quiz-option incorrect";
    }

    return "quiz-option";
  };

  if (!quiz) {
    return (
      <div className="quiz-page">
        <div className="quiz-heading">
          <div className="quiz-heading-icon">
            <Brain size={27} />
          </div>

          <div>
            <h1>AI Quiz Generator</h1>
            <p>Test your knowledge with AI-generated questions from your PDF.</p>
          </div>
        </div>

        <div className="quiz-setup-card">
          <div className="quiz-setup-banner">
            <div className="quiz-banner-icon">
              <Sparkles size={30} />
            </div>

            <div>
              <h2>Turn your documents into quizzes</h2>
              <p>
                DocuMind AI will read your uploaded document and create
                multiple-choice questions to test your understanding.
              </p>
            </div>
          </div>

          <div className="quiz-document-status">
            <FileText size={21} />

            <div>
              <strong>Document status</strong>
              <span>
                {documentText.trim().length >= 50
                  ? "Document text is ready"
                  : "No document text available"}
              </span>
            </div>

            <span
              className={
                documentText.trim().length >= 50
                  ? "quiz-status-ready"
                  : "quiz-status-missing"
              }
            >
              {documentText.trim().length >= 50 ? "Ready" : "Upload PDF"}
            </span>
          </div>

          <div className="quiz-settings">
            <div className="quiz-setting">
              <label htmlFor="quiz-difficulty">Difficulty level</label>
              <select
                id="quiz-difficulty"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value)}
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>

            <div className="quiz-setting">
              <label htmlFor="quiz-count">Number of questions</label>
              <select
                id="quiz-count"
                value={questionCount}
                onChange={(event) =>
                  setQuestionCount(Number(event.target.value))
                }
              >
                <option value={5}>5 Questions</option>
                <option value={10}>10 Questions</option>
                <option value={15}>15 Questions</option>
                <option value={20}>20 Questions</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="quiz-error">
              <XCircle size={18} />
              {error}
            </div>
          )}

          <button
            className="quiz-generate-btn"
            onClick={generateQuiz}
            disabled={loading || documentText.trim().length < 50}
          >
            {loading ? (
              <>
                <LoaderCircle className="quiz-spin" size={20} />
                Generating your quiz...
              </>
            ) : (
              <>
                <Sparkles size={19} />
                Generate Quiz
              </>
            )}
          </button>

          <p className="quiz-note">
            <BookOpen size={15} />
            Questions are generated from the currently uploaded document.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="quiz-page">
        <div className="quiz-heading">
          <div className="quiz-heading-icon">
            <Trophy size={27} />
          </div>

          <div>
            <h1>Quiz Results</h1>
            <p>Here is your performance summary.</p>
          </div>
        </div>

        <div className="quiz-result-card">
          <div className="quiz-trophy">
            <Trophy size={38} />
          </div>

          <h2>
            {percentage >= 80
              ? "Excellent work!"
              : percentage >= 50
              ? "Good effort!"
              : "Keep practising!"}
          </h2>

          <p className="quiz-result-subtitle">
            {quiz.title || "Document Knowledge Quiz"}
          </p>

          <div className="quiz-score-circle">
            <strong>{percentage}%</strong>
            <span>Your score</span>
          </div>

          <div className="quiz-result-stats">
            <div>
              <CheckCircle size={21} />
              <strong>{score}</strong>
              <span>Correct</span>
            </div>

            <div>
              <XCircle size={21} />
              <strong>{questions.length - score}</strong>
              <span>Incorrect</span>
            </div>

            <div>
              <Target size={21} />
              <strong>{questions.length}</strong>
              <span>Total</span>
            </div>
          </div>

          <button className="quiz-generate-btn" onClick={restartQuiz}>
            <RotateCcw size={18} />
            Generate Another Quiz
          </button>
        </div>

        <div className="quiz-review-card">
          <h2>Answer Review</h2>

          {questions.map((question, index) => {
            const isCorrect =
              answers[index] === question.correct_answer;

            return (
              <div className="quiz-review-question" key={index}>
                <div className="quiz-review-title">
                  <span>Question {index + 1}</span>

                  <span className={isCorrect ? "review-correct" : "review-wrong"}>
                    {isCorrect ? (
                      <>
                        <CheckCircle size={15} /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle size={15} /> Incorrect
                      </>
                    )}
                  </span>
                </div>

                <h3>{question.question}</h3>

                <p className="quiz-review-answer">
                  Your answer:{" "}
                  <strong>{answers[index] || "Not answered"}</strong>
                </p>

                <p className="quiz-review-correct-answer">
                  Correct answer: <strong>{question.correct_answer}</strong>
                </p>

                <div className="quiz-explanation">
                  <strong>Explanation</strong>
                  <p>{question.explanation}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="quiz-page">
      <div className="quiz-heading">
        <div className="quiz-heading-icon">
          <Brain size={27} />
        </div>

        <div>
          <h1>{quiz.title || "Knowledge Quiz"}</h1>
          <p>Choose the best answer for each question.</p>
        </div>
      </div>

      <div className="quiz-progress-card">
        <div className="quiz-progress-info">
          <span>
            Question {currentQuestion + 1} of {questions.length}
          </span>
          <span>{answeredCount}/{questions.length} answered</span>
        </div>

        <div className="quiz-progress-track">
          <div
            className="quiz-progress-fill"
            style={{
              width: `${((currentQuestion + 1) / questions.length) * 100}%`,
            }}
          />
        </div>

        <div className="quiz-question-numbers">
          {questions.map((_, index) => (
            <button
              key={index}
              className={[
                "quiz-number",
                currentQuestion === index ? "active" : "",
                answers[index] ? "answered" : "",
              ].join(" ")}
              onClick={() => setCurrentQuestion(index)}
            >
              {index + 1}
            </button>
          ))}
        </div>
      </div>

      <div className="quiz-question-card">
        <div className="quiz-question-label">
          <span>QUESTION {currentQuestion + 1}</span>
          <span>
            <Clock size={14} /> Multiple Choice
          </span>
        </div>

        <h2>{current.question}</h2>

        <div className="quiz-options">
          {current.options.map((option, index) => (
            <button
              key={index}
              className={getOptionClass(
                option,
                current,
                currentQuestion
              )}
              onClick={() => selectAnswer(option)}
            >
              <span className="quiz-option-letter">
                {String.fromCharCode(65 + index)}
              </span>

              <span className="quiz-option-text">{option}</span>

              {answers[currentQuestion] === option && (
                <CheckCircle className="quiz-selected-icon" size={19} />
              )}
            </button>
          ))}
        </div>

        {error && (
          <div className="quiz-error">
            <XCircle size={18} />
            {error}
          </div>
        )}

        <div className="quiz-navigation">
          <button
            className="quiz-back-btn"
            disabled={currentQuestion === 0}
            onClick={() => {
              setError("");
              setCurrentQuestion((previous) => previous - 1);
            }}
          >
            <ArrowLeft size={17} />
            Previous
          </button>

          {currentQuestion < questions.length - 1 ? (
            <button
              className="quiz-next-btn"
              onClick={() => {
                setError("");
                setCurrentQuestion((previous) => previous + 1);
              }}
            >
              Next Question
              <ArrowRight size={17} />
            </button>
          ) : (
            <button className="quiz-submit-btn" onClick={submitQuiz}>
              Submit Quiz
              <CheckCircle size={17} />
            </button>
          )}
        </div>
      </div>

      <p className="quiz-bottom-note">
        Make sure you answer every question before submitting.
      </p>
    </div>
  );
}
