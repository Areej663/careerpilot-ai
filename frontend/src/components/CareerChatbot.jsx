import { useState, useRef, useEffect } from "react";
import { postAi, sourceLabel } from "../utils/api";

const INITIAL_MESSAGES = [
  {
    id: "msg-1",
    sender: "bot",
    text: "Hello! I am CareerPilot\u2019s career guide. Ask me about resumes, ATS keywords, cover letters, or interview prep. When the AI backend is configured my answers are AI-generated; otherwise I use prepared guidance and label it clearly.",
  },
];

const QUICK_PROMPTS = [
  "How can I improve my resume match score above 80%?",
  "What are top interview questions for a Full-Stack AI Engineer?",
  "How do I beat ATS keyword filters?",
  "What skills should I highlight for Remote Developer jobs?",
];

function CareerChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const chatEndRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  // Prepared answers, used only if the backend is unreachable.
  // Always labelled as template guidance, never as AI output.
  const preparedAnswer = (query) => {

    let botResponse = "That's a great question! ";
    const qLower = query.toLowerCase();

    if (qLower.includes("match score") || qLower.includes("score")) {
      botResponse +=
        "To boost your match score above 80%:\n1. Quantify achievements (e.g. 'Improved speed by 35%').\n2. Include exact keywords from the job description in your Skills & Experience sections.\n3. Ensure your resume format is standard PDF without tables or embedded graphics.";
    } else if (qLower.includes("interview") || qLower.includes("questions")) {
      botResponse +=
        "Top Interview Preparation Tips:\n1. Prepare STAR format stories (Situation, Task, Action, Result) for behavioral questions.\n2. Be ready to explain system architecture decisions (FastAPI vs Flask, React state management).\n3. Practice technical problem solving out loud.";
    } else if (qLower.includes("ats") || qLower.includes("filters")) {
      botResponse +=
        "To beat ATS filters:\n1. Use standard section headers ('Work Experience', 'Technical Skills', 'Education').\n2. Match job description terminology (e.g. use 'React.js' if specified).\n3. Avoid putting critical skills inside header/footer text frames.";
    } else if (qLower.includes("remote") || qLower.includes("skills")) {
      botResponse +=
        "For Remote Roles, highlight:\n1. Self-management and asynchronous communication skills.\n2. Version control (GitHub, PR reviews, CI/CD).\n3. Documentation hygiene (READMEs, Swagger API docs).";
    } else {
      botResponse +=
        "CareerPilot AI recommends tailoring your resume for every application. Use our 'AI Resume Matcher' tab to isolate missing skill gaps and generate a customized Cover Letter!";
    }

    return botResponse;
  };

  const handleSend = async (textToSend) => {
    const query = textToSend || input.trim();
    if (!query || isTyping) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: query,
    };
    const history = messages
      .filter((m) => m.id !== "msg-1")
      .slice(-6)
      .map((m) => ({ role: m.sender === "user" ? "user" : "assistant", text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setIsTyping(true);

    try {
      const data = await postAi("/ai/chat", { message: query, history });
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: data.result,
          source: data.source,
          model: data.model,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: preparedAnswer(query),
          source: "client-fallback",
          model: null,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="chatbot-widget-container">
      {/* Floating Toggle Button */}
      <button
        type="button"
        className={`chatbot-toggle-btn ${isOpen ? "active" : ""}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Career guidance assistant"
      >
        {isOpen ? (
          "×"
        ) : (
          <>
            <span className="bot-pulse"></span>
            🤖 <span className="chatbot-btn-text">AI Career Chat</span>
          </>
        )}
      </button>

      {/* Chat Window Popup */}
      {isOpen && (
        <div className="chatbot-window">
          <div className="chatbot-header">
            <div className="bot-info">
              <div className="bot-avatar">🤖</div>
              <div>
                <strong>Career Guide</strong>
                <span className="bot-status-text">● Career advice • AI when configured, labelled template otherwise</span>
              </div>
            </div>
            <button className="chat-close-btn" onClick={() => setIsOpen(false)}>
              ×
            </button>
          </div>

          <div className="chatbot-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-bubble-row ${msg.sender === "user" ? "user-row" : "bot-row"}`}
              >
                {msg.sender === "bot" && <span className="msg-avatar">🤖</span>}
                <div className={`chat-bubble ${msg.sender}`}>
                  <p>{msg.text}</p>
                  {msg.sender === "bot" && msg.source && (
                    <span className="chat-source-label">
                      {sourceLabel(msg.source, msg.model)}
                    </span>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="chat-bubble-row bot-row">
                <span className="msg-avatar">🤖</span>
                <div className="chat-bubble bot typing">
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span style={{ fontSize: "12px", marginLeft: "6px" }}>
                    Thinking… the first reply can take up to a minute
                    while the server wakes up.
                  </span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Prompts */}
          <div className="quick-prompts-bar">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="prompt-chip"
                onClick={() => handleSend(p)}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <div className="chatbot-input-bar">
            <input
              type="text"
              placeholder="Ask career or resume question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
            />
            <button
              type="button"
              className="chat-send-btn"
              onClick={() => handleSend()}
              disabled={!input.trim() || isTyping}
            >
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default CareerChatbot;
