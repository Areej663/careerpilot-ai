import { useState } from "react";
import { postAi, sourceLabel } from "../utils/api";

function CoverLetterGenerator({ onShowToast }) {
  const [jobTitle, setJobTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobDetails, setJobDetails] = useState("");
  const [userSkills, setUserSkills] = useState("");
  const [tone, setTone] = useState("Professional");
  const [generatedLetter, setGeneratedLetter] = useState("");
  const [resultSource, setResultSource] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Client-side template, used only if the backend is unreachable.
  // Always labelled as a template draft, never as AI output.
  const buildTemplateLetter = () => {
      const skillsArray = userSkills.trim()
        ? userSkills.split(",").map((s) => s.trim())
        : ["problem solving", "teamwork", "continuous learning"];

      const dateStr = new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });

      const letterText = `${dateStr}

Hiring Manager
${companyName}

Subject: Application for ${jobTitle} Position

Dear Hiring Team at ${companyName},

I am writing to express my strong enthusiasm for the ${jobTitle} position at ${companyName}. With a solid foundation in ${skillsArray.slice(0, 3).join(", ")}, I am confident in my ability to make an immediate, impactful contribution to your engineering and product goals.

Through my studies and project work, I have focused on building clean, user-centric software solutions. What excites me most about ${companyName} is the opportunity to learn from a real team and contribute to meaningful products. My background aligns with your key requirements:

• Core Skills: Hands-on project experience using ${skillsArray.join(", ")}.
• Problem Solving: I break requirements into small steps and test as I build.
• Collaboration: I am comfortable working in a team, using Git/GitHub and documenting my work.

${
  jobDetails.trim()
    ? `Having reviewed the key objectives for this role—specifically "${jobDetails.slice(0, 120)}..."—I am excited to bring my proactive mindset and technical expertise to solve these challenges at ${companyName}.`
    : `I am eager to bring my technical skills and enthusiasm for continuous learning to the ${jobTitle} team.`
}

Thank you for your time and consideration. I would welcome the opportunity to discuss how my background, skills, and passion for engineering align with the goals of ${companyName}.

Sincerely,

[Your Name]
[Your Title]
your.email@example.com | github.com/your-username`;

      return letterText;
  };

  const handleGenerate = async () => {
    if (!jobTitle.trim() || !companyName.trim()) {
      onShowToast("Please enter the Job Title and Company Name.", "error");
      return;
    }
    setIsGenerating(true);
    setGeneratedLetter("");
    setResultSource(null);
    try {
      const data = await postAi("/ai/cover-letter", {
        job_title: jobTitle.trim(),
        company_name: companyName.trim(),
        skills: userSkills.trim(),
        job_details: jobDetails.trim(),
        tone,
      });
      setGeneratedLetter(data.result);
      setResultSource({ source: data.source, model: data.model });
      onShowToast(
        data.source === "ai"
          ? "AI cover letter generated!"
          : "Template draft generated (AI not configured on server).",
        "success"
      );
    } catch {
      // Backend unreachable — honest client-side template fallback.
      setGeneratedLetter(buildTemplateLetter());
      setResultSource({ source: "client-fallback", model: null });
      onShowToast("Backend unreachable — showing a template draft.", "info");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedLetter) return;
    try {
      await navigator.clipboard.writeText(generatedLetter);
      setCopied(true);
      onShowToast("Cover letter copied to clipboard!", "success");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onShowToast("Failed to copy text.", "error");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="cover-letter-container">
      <div className="cover-letter-header">
        <div className="hero-badge small">
          <span className="badge-sparkle">📝</span> DOCUMENT SUITE
        </div>
        <h2>Cover Letter Generator</h2>
        <p>
          Generate a cover letter draft for a target position. When the AI backend is configured it is AI-written; otherwise you get a clearly labelled template draft. Always personalise before sending.
        </p>
      </div>

      <div className="cover-letter-grid">
        {/* Form Controls Card */}
        <div className="cl-form-card">
          <h3>Target Role Information</h3>

          <div className="form-group">
            <label>Target Job Title *</label>
            <input
              type="text"
              placeholder="e.g. Senior Full-Stack Engineer / AI Developer"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Company Name *</label>
            <input
              type="text"
              placeholder="e.g. Google / Microsoft / Innovative Startup"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Your Key Skills (Comma separated)</label>
            <input
              type="text"
              placeholder="e.g. React, Python, FastAPI, Docker, SQL"
              value={userSkills}
              onChange={(e) => setUserSkills(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Job Description / Key Requirements (Optional)</label>
            <textarea
              rows="4"
              placeholder="Paste key responsibilities or job description snippets to personalize further..."
              value={jobDetails}
              onChange={(e) => setJobDetails(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Writing Tone</label>
            <div className="tone-selector">
              {["Professional", "Enthusiastic", "Executive", "Creative"].map((t) => (
                <button
                  type="button"
                  key={t}
                  className={`tone-pill ${tone === t ? "active" : ""}`}
                  onClick={() => setTone(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button
            className="analyze-button"
            style={{ width: "100%", marginTop: "12px" }}
            onClick={handleGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <>
                <span className="spinner" />
                Generating Cover Letter...
              </>
            ) : (
              <>
                ⚡ Generate Cover Letter
              </>
            )}
          </button>
        </div>

        {/* Preview Output Card */}
        <div className="cl-preview-card">
          <div className="preview-header">
            <h3>Generated Document Preview</h3>
            {generatedLetter && (
              <div className="preview-actions">
                <button type="button" className="copy-button" onClick={handleCopy}>
                  {copied ? "✓ Copied!" : "📋 Copy Text"}
                </button>
                <button type="button" className="copy-button" onClick={handlePrint}>
                  🖨️ Print / PDF
                </button>
              </div>
            )}
          </div>

          {generatedLetter && resultSource && (
            <span className="ai-source-label">
              {sourceLabel(resultSource.source, resultSource.model)}
            </span>
          )}
          {generatedLetter ? (
            <div className="letter-paper">
              <pre className="letter-text">{generatedLetter}</pre>
            </div>
          ) : (
            <div className="letter-placeholder">
              <div className="placeholder-icon">📄</div>
              <h4>No Document Generated Yet</h4>
              <p>
                Fill in the job details on the left and click <strong>Generate Cover Letter</strong> to view your custom document.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CoverLetterGenerator;
