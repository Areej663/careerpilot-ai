import { useState } from "react";
import { postAi, sourceLabel } from "../utils/api";

const COMPANY_QUESTIONS = {
  Google: [
    {
      id: "g1",
      company: "Google",
      role: "Software Engineer / AI Specialist",
      question: "How do you design a distributed cache system (like Redis) handling 1M+ queries per second with low latency and high availability?",
      hint: "Discuss consistent hashing, LRU eviction policy, replication clusters, and memory overhead.",
    },
    {
      id: "g2",
      company: "Google",
      role: "AI / ML Engineer",
      question: "Explain the architecture of Multi-Head Self Attention in LLMs and how sparse attention speeds up context windows.",
      hint: "Talk about Query, Key, Value projection matrices, time complexity O(N^2), and FlashAttention optimization.",
    },
  ],
  Amazon: [
    {
      id: "a1",
      company: "Amazon",
      role: "SDE II / Full-Stack",
      question: "Amazon Leadership Principle: Tell me about a time you had to make a complex technical decision under time constraints with incomplete data.",
      hint: "Use STAR methodology (Situation, Task, Action, Result). Highlight 'Bias for Action' and 'Customer Obsession'.",
    },
    {
      id: "a2",
      company: "Amazon",
      role: "Backend Engineer",
      question: "How would you design Amazon's Order Fulfillment & Notification Queue using AWS SQS and Lambda?",
      hint: "Discuss idempotency, dead-letter queues, message deduplication, and retry policies.",
    },
  ],
  "Systems Ltd": [
    {
      id: "sys1",
      company: "Systems Ltd",
      role: "Senior Full-Stack Developer",
      question: "How do you manage state synchronization and API response caching in large enterprise React applications?",
      hint: "Mention React Query / RTK Query, optimistic UI updates, and stale-while-revalidate strategies.",
    },
  ],
  TPS: [
    {
      id: "tps1",
      company: "TPS / Fintech",
      role: "Backend & API Developer",
      question: "How do you ensure transaction security, double-spending prevention, and ACID compliance in payment gateway APIs?",
      hint: "Discuss database locking (pessimistic vs optimistic), atomic transactions, and TLS 1.3 encryption.",
    },
  ],
};

const DEFAULT_QUESTIONS = [
  {
    id: "def1",
    company: "General Tech",
    role: "Full-Stack Software Engineer",
    question: "Can you explain the difference between Overfitting and Underfitting, and how do you mitigate them in production ML/software models?",
    hint: "Mention regularization, cross-validation, data augmentation, and early stopping.",
  },
  {
    id: "def2",
    company: "General Tech",
    role: "React / Frontend Specialist",
    question: "How does React 19 / Fiber handle concurrency and state batching under high UI update frequency?",
    hint: "Mention render scheduling, useTransition, useDeferredValue, and DOM reconciliation.",
  },
];

function MockInterview({ onShowToast }) {
  const [selectedCompany, setSelectedCompany] = useState("All Companies");
  const [difficulty, setDifficulty] = useState("Mid-Level");
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState("");
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [evaluation, setEvaluation] = useState(null);

  const getFilteredQuestions = () => {
    if (selectedCompany === "All Companies") {
      return [...COMPANY_QUESTIONS.Google, ...COMPANY_QUESTIONS.Amazon, ...COMPANY_QUESTIONS["Systems Ltd"], ...DEFAULT_QUESTIONS];
    }
    return COMPANY_QUESTIONS[selectedCompany] || DEFAULT_QUESTIONS;
  };

  const questions = getFilteredQuestions();
  const currentQuestion = questions[currentQIndex] || questions[0];

  const startVoiceDictation = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onShowToast("Voice recognition is not supported in this browser. Please type your response.", "error");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsRecording(true);
        onShowToast("Listening... Speak your answer out loud!", "info");
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setUserAnswer((prev) => (prev ? prev + " " + transcript : transcript));
        setIsRecording(false);
        onShowToast("Voice response transcribed!", "success");
      };

      recognition.onerror = () => {
        setIsRecording(false);
        onShowToast("Voice recording completed.", "info");
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognition.start();
    } catch {
      setIsRecording(false);
      onShowToast("Unable to access microphone.", "error");
    }
  };

  // Rule-based estimate, used only if the backend is unreachable.
  // Always labelled as an estimate, never as AI scoring.
  const ruleBasedEvaluation = () => {
    const length = userAnswer.trim().length;
    let score = 45;
    if (length > 150) score += 15;
    if (length > 300) score += 15;
    if (length > 600) score += 10;
    score = Math.min(85, score);
    return {
      score,
      verdict: "Rule-based estimate (backend unreachable)",
      feedback:
        "This score is estimated from answer length and structure only. " +
        "Structure your answer: direct definition, how it works, an example " +
        "from your own project, then trade-offs and edge cases.",
      source: "client-fallback",
      model: null,
    };
  };

  const handleEvaluate = async () => {
    if (!userAnswer.trim()) {
      onShowToast("Please write or speak your answer before submitting.", "error");
      return;
    }
    setIsEvaluating(true);
    setEvaluation(null);
    try {
      const data = await postAi("/ai/interview-feedback", {
        question: currentQuestion.question,
        answer: userAnswer.trim(),
        company: currentQuestion.company,
        role: currentQuestion.role,
        level: difficulty,
      });
      setEvaluation({
        score: typeof data.score === "number" ? data.score : null,
        verdict:
          data.source === "ai"
            ? "AI evaluation"
            : "Rule-based estimate (AI not configured on server)",
        feedback: data.result,
        source: data.source,
        model: data.model,
      });
      onShowToast(
        data.source === "ai"
          ? "AI interview evaluation ready!"
          : "Rule-based evaluation ready (AI not configured).",
        "success"
      );
    } catch {
      setEvaluation(ruleBasedEvaluation());
      onShowToast("Backend unreachable — showing a rule-based estimate.", "info");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleNextQuestion = () => {
    setUserAnswer("");
    setEvaluation(null);
    setCurrentQIndex((prev) => (prev + 1) % questions.length);
  };

  return (
    <div className="interview-container">
      <div className="interview-header">
        <div className="hero-badge small">
          <span className="badge-sparkle">🎙️</span> VOICE MOCK INTERVIEW
        </div>
        <h2>Company-Specific Mock Interview</h2>
        <p>
          Practice target technical questions for Google, Amazon and local tech companies (Systems Ltd, TPS). Speak or type your answer. Feedback is AI-generated when the backend AI is configured, otherwise a clearly labelled rule-based estimate.
        </p>
      </div>

      <div className="interview-grid">
        {/* Controls Column */}
        <div className="interview-sidebar">
          <h3>Interview Setup</h3>

          <div className="form-group">
            <label>Target Company Question Bank</label>
            <select
              value={selectedCompany}
              onChange={(e) => {
                setSelectedCompany(e.target.value);
                setCurrentQIndex(0);
                setUserAnswer("");
                setEvaluation(null);
              }}
            >
              <option value="All Companies">🌐 All Target Companies</option>
              <option value="Google">🔍 Google (FAANG)</option>
              <option value="Amazon">📦 Amazon (FAANG)</option>
              <option value="Systems Ltd">🏛️ Systems Ltd (Local Tech Leader)</option>
              <option value="TPS">💳 TPS / Fintech (Rozee.pk / Regional)</option>
            </select>
          </div>

          <div className="form-group">
            <label>Experience Level</label>
            <div className="tone-selector">
              {["Entry Level", "Mid-Level", "Senior / Lead"].map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  className={`tone-pill ${difficulty === lvl ? "active" : ""}`}
                  onClick={() => setDifficulty(lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="question-progress-card">
            <span>Target Company</span>
            <strong style={{ color: "var(--accent-primary)", fontSize: "14px" }}>
              {currentQuestion.company}
            </strong>
            <span style={{ marginTop: "6px" }}>
              Question {currentQIndex + 1} of {questions.length}
            </span>
          </div>
        </div>

        {/* Question & Answer Stage */}
        <div className="interview-main-stage">
          <div className="question-card">
            <div className="q-badge">
              {currentQuestion.company} • {currentQuestion.role}
            </div>
            <h4>{currentQuestion.question}</h4>
            <span className="q-hint">💡 Hint: {currentQuestion.hint}</span>
          </div>

          <div className="answer-section">
            <div className="label-with-action">
              <label>Your Response (Type or Speak using Web Speech API)</label>
              <button
                type="button"
                className={`ai-action-btn ${isRecording ? "recording" : ""}`}
                onClick={startVoiceDictation}
                style={{ background: isRecording ? "#EF4444" : undefined, color: isRecording ? "#ffffff" : undefined }}
              >
                {isRecording ? "🔴 Listening... (Speak Now)" : "🎙️ Speak Answer (Voice)"}
              </button>
            </div>

            <textarea
              rows="6"
              placeholder="Structure your answer clearly with key technical concepts and metrics..."
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
            />

            <div className="answer-actions">
              <button
                className="analyze-button"
                style={{ width: "auto", padding: "0 28px" }}
                onClick={handleEvaluate}
                disabled={isEvaluating}
              >
                {isEvaluating ? (
                  <>
                    <span className="spinner" /> Evaluating Response...
                  </>
                ) : (
                  "Submit Answer for Feedback →"
                )}
              </button>

              {evaluation && (
                <button type="button" className="nav-back" onClick={handleNextQuestion}>
                  Next Question →
                </button>
              )}
            </div>
          </div>

          {/* Evaluation Report */}
          {evaluation && (
            <div className="evaluation-card">
              <div className="eval-header">
                <div>
                  <span className="score-label">INTERVIEW SCORE</span>
                  <div className="eval-score-num" style={{ color: (evaluation.score ?? 0) >= 80 ? "#10B981" : "#F59E0B" }}>
                    {evaluation.score ?? "—"}<span className="eval-percent">/100</span>
                  </div>
                </div>
                <span className="eval-badge">{evaluation.verdict}</span>
              </div>

              <span className="ai-source-label">
                {sourceLabel(evaluation.source, evaluation.model)}
              </span>
              <pre className="eval-feedback" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>
                {evaluation.feedback}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MockInterview;
