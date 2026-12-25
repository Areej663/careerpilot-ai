function Dashboard({ onNavigateTab }) {
  const applications = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("cp_applications") || "[]");
      // Drop the two seeded demo rows shipped in older builds.
      return Array.isArray(saved) ? saved.filter((a) => !["app-1", "app-2"].includes(a.id)) : [];
    } catch {
      return [];
    }
  })();
  const totalApps = applications.length;
  const interviewing = applications.filter((a) => a.status === "Interviewing").length;
  const offers = applications.filter((a) => a.status === "Offered").length;

  return (
    <div className="dashboard-container">
      {/* Welcome Banner */}
      <div className="dashboard-hero">
        <div className="dash-hero-content">
          <div className="hero-badge small">
            <span className="badge-sparkle">👋</span> WELCOME TO CAREERPILOT AI
          </div>
          <h2>Your Personal Career Command Center</h2>
          <p>
            Track your job applications, check how your resume matches a job description, and prepare cover letters and interviews. Your tracker data stays in this browser.
          </p>
        </div>

        <div className="dash-hero-quick-actions">
          <button className="dash-action-btn primary" onClick={() => onNavigateTab("matcher")}>
            <div>⚡ Run AI Resume Matcher</div>
            <span className="dash-btn-sub">Keyword match score and skill gaps</span>
          </button>
          <button className="dash-action-btn secondary" onClick={() => onNavigateTab("cover-letter")}>
            <div>📝 Create Cover Letter</div>
            <span className="dash-btn-sub">Template-based draft you can edit</span>
          </button>
          <button className="dash-action-btn secondary" onClick={() => onNavigateTab("tracker")}>
            <div>📌 Job Application Tracker</div>
            <span className="dash-btn-sub">Track pipeline & local jobs</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="dash-metrics-grid">
        <div className="dash-metric-card">
          <div className="metric-header">
            <span className="metric-icon-box indigo">🎯</span>
            <span className="metric-trend positive">Start here</span>
          </div>
          <span className="dash-metric-num">—</span>
          <span className="dash-metric-label">Match Score (run the matcher first)</span>
        </div>

        <div className="dash-metric-card">
          <div className="metric-header">
            <span className="metric-icon-box emerald">📌</span>
            <span className="metric-trend positive">Active</span>
          </div>
          <span className="dash-metric-num">{totalApps}</span>
          <span className="dash-metric-label">Job Applications Tracked</span>
        </div>

        <div className="dash-metric-card">
          <div className="metric-header">
            <span className="metric-icon-box amber">⚡</span>
            <span className="metric-trend positive">From your tracker</span>
          </div>
          <span className="dash-metric-num">{interviewing}</span>
          <span className="dash-metric-label">Active Interviews</span>
        </div>

        <div className="dash-metric-card">
          <div className="metric-header">
            <span className="metric-icon-box purple">🏆</span>
            <span className="metric-trend positive">From your tracker</span>
          </div>
          <span className="dash-metric-num">{offers}</span>
          <span className="dash-metric-label">Job Offers Received</span>
        </div>
      </div>

      {/* Grid Content: Activity & Skill Gaps */}
      <div className="dash-content-grid">
        {/* Recent Applications Widget */}
        <div className="dash-card">
          <div className="dash-card-header">
            <h3>Recent Applications</h3>
            <button className="dash-link-btn" onClick={() => onNavigateTab("tracker")}>
              View All Pipeline →
            </button>
          </div>

          <div className="dash-app-list">
            {applications.length > 0 ? (
              applications.slice(0, 4).map((app) => (
                <div className="dash-app-item" key={app.id || app.company}>
                  <div className="dash-app-left">
                    <div className="company-avatar">{app.company[0]}</div>
                    <div>
                      <strong>{app.role}</strong>
                      <span>{app.company} • {app.location}</span>
                    </div>
                  </div>

                  <span className={`status-badge-pill status-${app.status?.toLowerCase()}`}>
                    {app.status}
                  </span>
                </div>
              ))
            ) : (
              <div className="empty-column-state" style={{ padding: "32px 16px", textAlign: "center" }}>
                <span style={{ fontSize: "32px", display: "block", marginBottom: "10px" }}>📂</span>
                <strong style={{ fontSize: "15px", color: "var(--text-main)", display: "block", marginBottom: "6px" }}>
                  Upload your first resume to get started
                </strong>
                <p style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "14px" }}>
                  Analyze your compatibility against target roles and track your progress.
                </p>
                <button className="share-button" style={{ padding: "8px 16px", fontSize: "12px" }} onClick={() => onNavigateTab("matcher")}>
                  + Upload Your First Resume
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Skill Gap Priority Summary */}
        <div className="dash-card">
          <div className="dash-card-header">
            <h3>Starter Skill Suggestions</h3>
            <button className="dash-link-btn" onClick={() => onNavigateTab("matcher")}>
              Analyze Resume →
            </button>
          </div>

          <div className="dash-skill-radar-list">
            <div className="radar-item">
              <div className="radar-top">
                <strong>TypeScript</strong>
                <span className="priority-tag priority-high">High Priority</span>
              </div>
              <p>A common requirement in many web and AI job descriptions — check the roles you target.</p>
            </div>

            <div className="radar-item">
              <div className="radar-top">
                <strong>AWS / Cloud Services</strong>
                <span className="priority-tag priority-quick">Quick Win</span>
              </div>
              <p>Required for production application deployments.</p>
            </div>

            <div className="radar-item">
              <div className="radar-top">
                <strong>Machine Learning / Scikit-learn</strong>
                <span className="priority-tag priority-rec">Recommended</span>
              </div>
              <p>Enhance model evaluation and preprocessing skills.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Honest getting-started guidance (no invented predictions) */}
      <div className="dash-content-grid" style={{ marginTop: "24px" }}>
        <div className="dash-card">
          <div className="dash-card-header"><h3>Getting Started</h3></div>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", lineHeight: 1.7 }}>
            1. Run the Resume Matcher against a real job description.<br />
            2. Add the jobs you apply to in the tracker — the counts above come only from your own entries.<br />
            3. Use the cover letter and mock interview tools to prepare, then edit everything in your own words.
          </p>
          <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
            Scores in this app are keyword-based estimates to guide revision, not a prediction of selection.
          </p>
        </div>
        <div className="dash-card">
          <div className="dash-card-header"><h3>Your Progress So Far</h3></div>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", lineHeight: 1.7 }}>
            {totalApps === 0
              ? "No applications tracked yet. Add your first application to see your pipeline here."
              : `You are tracking ${totalApps} application${totalApps === 1 ? "" : "s"}, with ${interviewing} at interview stage and ${offers} offer${offers === 1 ? "" : "s"}.`}
          </p>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
