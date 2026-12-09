
const API_BASE = "https://resumeiq-backend-3eh1.onrender.com";

// ==========================================
// AUTHENTICATION HELPERS
// ==========================================

function getToken() {
  return localStorage.getItem("resumeiq_token");
}

async function apiFetch(url, options = {}) {
  const token = getToken();

  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });

  if (response.status === 401) {
    localStorage.removeItem("resumeiq_token");
    localStorage.removeItem("resumeiq_user");
    window.location.href = "login.html";
    throw new Error("Session expired. Please login again.");
  }

  return response;
}

async function checkAuth() {
  const token = getToken();

  if (!token) {
    window.location.href = "login.html";
    return;
  }

  try {
    const response = await apiFetch(`${API_BASE}/api/auth/me`);

    if (!response.ok) {
      throw new Error("Authentication failed");
    }

    const savedUser = localStorage.getItem("resumeiq_user");

    if (savedUser) {
      const user = JSON.parse(savedUser);
      const userElement = document.getElementById("loggedInUser");

      if (userElement) {
        userElement.textContent = `Welcome, ${user.name}!`;
      }
    }

    await loadHistory();

  } catch (error) {
    console.error("Authentication error:", error);
  }
}

async function logout() {
  const token = getToken();

  try {
    if (token) {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
    }
  } catch (error) {
    console.error("Logout request failed:", error);
  } finally {
    localStorage.removeItem("resumeiq_token");
    localStorage.removeItem("resumeiq_user");
    window.location.href = "login.html";
  }
}

// DOM elements
const fileInput = document.getElementById("resumeFile");
const dropzone = document.getElementById("dropzone");
const fileTitle = document.getElementById("fileTitle");
const fileSubtitle = document.getElementById("fileSubtitle");
const jobInput = document.getElementById("jobDescription");
const analyzeBtn = document.getElementById("analyzeBtn");
const errorMessage = document.getElementById("errorMessage");
const results = document.getElementById("results");

let currentAnalysis = null;

// File selection
fileInput.addEventListener("change", () => {
  showSelectedFile(fileInput.files[0]);
});

// Character count
jobInput.addEventListener("input", () => {
  document.getElementById("charCount").textContent =
    `${jobInput.value.length} characters`;
});

// Drag and drop
["dragenter", "dragover"].forEach(type => {
  dropzone.addEventListener(type, e => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach(type => {
  dropzone.addEventListener(type, e => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
  });
});

dropzone.addEventListener("drop", e => {
  const file = e.dataTransfer.files[0];

  if (!file) return;

  const transfer = new DataTransfer();
  transfer.items.add(file);
  fileInput.files = transfer.files;

  showSelectedFile(file);
});

// Show selected file
function showSelectedFile(file) {
  if (!file) return;

  fileTitle.textContent = file.name;

  fileSubtitle.textContent =
    `${(file.size / 1024 / 1024).toFixed(2)} MB · Ready to analyze`;
}

// Button events
analyzeBtn.addEventListener("click", analyzeResume);

document.getElementById("newAnalysisBtn").addEventListener("click", () => {
  results.classList.add("hidden");
  currentAnalysis = null;
  window.scrollTo({ top: 0, behavior: "smooth" });
});

document.getElementById("refreshHistory").addEventListener("click", loadHistory);

// Error message
function showError(message) {
  errorMessage.textContent = message;
}

// Analyze resume
async function analyzeResume() {
  errorMessage.textContent = "";

  const file = fileInput.files[0];
  const jobDescription = jobInput.value.trim();

  if (!file) {
    return showError("Choose a PDF or DOCX resume first.");
  }

  if (!/\.(pdf|docx)$/i.test(file.name)) {
    return showError("Only PDF and DOCX files are supported.");
  }

  if (file.size > 5 * 1024 * 1024) {
    return showError("Your file must be 5 MB or smaller.");
  }

  if (jobDescription.length < 50) {
    return showError(
      "Paste a job description with at least 50 characters."
    );
  }

  const form = new FormData();

  form.append("resume", file);
  form.append("jobDescription", jobDescription);

  analyzeBtn.disabled = true;

  analyzeBtn.querySelector("span:first-child").textContent =
    "Analyzing your resume…";

  try {
    const response = await apiFetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      body: form
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Something went wrong.");
    }

    // Keep filename for PDF report
    data.filename = data.filename || file.name;

    renderResults(data);

    await loadHistory();

    results.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    showError(
      error.message.includes("fetch")
        ? "Cannot reach the API. Make sure the Node server is running."
        : error.message
    );

  } finally {
    analyzeBtn.disabled = false;

    analyzeBtn.querySelector("span:first-child").textContent =
      "Analyze my resume";
  }
}

// Render all results
function renderResults(data) {
  currentAnalysis = data;

  results.classList.remove("hidden");

  const score = Math.max(
    0,
    Math.min(100, Number(data.matchScore) || 0)
  );

  document.getElementById("scoreValue").textContent = `${score}%`;

  document.getElementById("scoreRing").style.background =
    `conic-gradient(var(--green) ${score * 3.6}deg, #e9efeb 0deg)`;

  document.getElementById("scoreNote").textContent =
    score >= 75
      ? "Strong keyword alignment. Review the gaps below before applying."
      : score >= 45
        ? "Some relevant overlap. A few targeted updates may improve alignment."
        : "Limited detected overlap. Check the missing skills and tailor your resume where accurate.";

  renderChips("matchedSkills", data.matchedSkills, false);

  renderChips("missingSkills", data.missingSkills, true);

  renderAtsDashboard(data);

  const list = document.getElementById("suggestions");

  list.replaceChildren();

  (data.suggestions || []).forEach(item => {
    const li = document.createElement("li");
    li.textContent = item;
    list.appendChild(li);
  });
}

// Professional ATS dashboard
function renderAtsDashboard(data) {
  const oldDashboard = document.getElementById("atsDashboard");

  if (oldDashboard) {
    oldDashboard.remove();
  }

  const matched = data.matchedSkills || [];
  const missing = data.missingSkills || [];
  const jobSkills = data.jobSkills || [];
  const resumeSkills = data.resumeSkills || [];
  const terms = data.termMatches || [];

  const totalSkills = jobSkills.length;

  const skillRate = totalSkills
    ? Math.round((matched.length / totalSkills) * 100)
    : 0;

  const dashboard = document.createElement("section");

  dashboard.id = "atsDashboard";

  dashboard.style.cssText = `
    margin-top: 28px;
    padding: 24px;
    border: 1px solid #e2e8e5;
    border-radius: 18px;
    background: #ffffff;
    color: #1e293b;
    box-shadow: 0 5px 20px rgba(0,0,0,0.04);
  `;

  // Dashboard heading
  const heading = document.createElement("h2");

  heading.textContent = "Professional ATS Analysis";

  heading.style.cssText = `
    margin: 0 0 8px;
    font-size: 23px;
    font-weight: 700;
  `;

  dashboard.appendChild(heading);

  const subtitle = document.createElement("p");

  subtitle.textContent =
    "Detailed breakdown of your resume and job description match.";

  subtitle.style.cssText = `
    margin: 0 0 24px;
    color: #64748b;
    font-size: 14px;
  `;

  dashboard.appendChild(subtitle);

  // Metric cards
  const metrics = document.createElement("div");

  metrics.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
    gap: 14px;
  `;

  const cards = [
    { label: "Job Skills", value: totalSkills, color: "#2563eb" },
    { label: "Skills Matched", value: matched.length, color: "#16a34a" },
    { label: "Skills Missing", value: missing.length, color: "#dc2626" },
    { label: "Skill Match Rate", value: `${skillRate}%`, color: "#7c3aed" },
    { label: "Resume Skills", value: resumeSkills.length, color: "#0891b2" },
    { label: "Keyword Matches", value: terms.length, color: "#d97706" }
  ];

  cards.forEach(item => {
    const card = document.createElement("div");

    card.style.cssText = `
      padding: 18px;
      background: #f8fafc;
      border: 1px solid #edf0f2;
      border-radius: 13px;
    `;

    const number = document.createElement("div");

    number.textContent = item.value;

    number.style.cssText = `
      font-size: 27px;
      font-weight: 750;
      color: ${item.color};
    `;

    const label = document.createElement("div");

    label.textContent = item.label;

    label.style.cssText = `
      margin-top: 7px;
      font-size: 13px;
      color: #64748b;
    `;

    card.append(number, label);
    metrics.appendChild(card);
  });

  dashboard.appendChild(metrics);

  // Skill coverage
  const progressTitle = document.createElement("h3");

  progressTitle.textContent = "Job Skill Coverage";

  progressTitle.style.cssText =
    "margin:26px 0 12px;font-size:17px;";

  dashboard.appendChild(progressTitle);

  const progressBackground = document.createElement("div");

  progressBackground.style.cssText = `
    width: 100%;
    height: 13px;
    background: #e2e8f0;
    border-radius: 20px;
    overflow: hidden;
  `;

  const progressBar = document.createElement("div");

  progressBar.style.cssText = `
    width: ${skillRate}%;
    height: 100%;
    background: #16a34a;
    border-radius: 20px;
    transition: width 0.5s ease;
  `;

  progressBackground.appendChild(progressBar);
  dashboard.appendChild(progressBackground);

  const progressText = document.createElement("p");

  progressText.textContent =
    `${skillRate}% of recognized job skills are present in your resume.`;

  progressText.style.cssText =
    "margin:10px 0 0;font-size:13px;color:#64748b;";

  dashboard.appendChild(progressText);

  // Resume skills
  const inventoryTitle = document.createElement("h3");

  inventoryTitle.textContent = "Skills Detected in Your Resume";

  inventoryTitle.style.cssText =
    "margin:26px 0 12px;font-size:17px;";

  dashboard.appendChild(inventoryTitle);

  const inventory = document.createElement("div");

  inventory.style.cssText = `
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
  `;

  if (resumeSkills.length) {
    resumeSkills.forEach(skill => {
      const chip = document.createElement("span");

      chip.textContent = skill;

      chip.style.cssText = `
        padding: 7px 12px;
        background: #ecfdf5;
        color: #166534;
        border: 1px solid #bbf7d0;
        border-radius: 20px;
        font-size: 13px;
      `;

      inventory.appendChild(chip);
    });

  } else {
    inventory.textContent = "No recognized skills detected.";
  }

  dashboard.appendChild(inventory);

  // Score explanation
  const explanation = document.createElement("div");

  explanation.style.cssText = `
    margin-top: 24px;
    padding: 15px;
    background: #f8fafc;
    border-radius: 11px;
    border: 1px solid #e2e8f0;
  `;

  const explanationTitle = document.createElement("strong");

  explanationTitle.textContent = "Important Score Information";

  explanationTitle.style.cssText =
    "display:block;margin-bottom:7px;font-size:14px;";

  const explanationText = document.createElement("p");

  explanationText.textContent =
    data.note ||
    "This is a heuristic estimate, not an official ATS score.";

  explanationText.style.cssText = `
    margin: 0;
    font-size: 12px;
    line-height: 1.7;
    color: #64748b;
  `;

  explanation.append(explanationTitle, explanationText);

  dashboard.appendChild(explanation);

  // PDF report button
  const pdfButton = document.createElement("button");

  pdfButton.type = "button";
  pdfButton.textContent = "⬇ Download PDF Report";

  pdfButton.style.cssText = `
    margin-top: 22px;
    padding: 13px 22px;
    background: #166534;
    color: white;
    border: none;
    border-radius: 9px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  `;

  pdfButton.addEventListener("click", () => {
    downloadPdfReport(data);
  });

  dashboard.appendChild(pdfButton);

  results.appendChild(dashboard);
}

// Download / print PDF report
function downloadPdfReport(data) {
  const score = Math.max(
    0,
    Math.min(100, Number(data.matchScore) || 0)
  );

  const matched = data.matchedSkills || [];
  const missing = data.missingSkills || [];
  const resumeSkills = data.resumeSkills || [];
  const jobSkills = data.jobSkills || [];
  const terms = data.termMatches || [];
  const suggestions = data.suggestions || [];

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function makeList(items) {
    if (!items.length) {
      return "<li>None detected</li>";
    }

    return items.map(item =>
      `<li>${escapeHTML(item)}</li>`
    ).join("");
  }

  const reportWindow = window.open("", "_blank");

  if (!reportWindow) {
    showError(
      "Please allow pop-ups in your browser to create the PDF report."
    );
    return;
  }

  const reportDate = new Date().toLocaleString();

  const filename = escapeHTML(
    data.filename || "Resume Analysis"
  );

  const skillRate = jobSkills.length
    ? Math.round((matched.length / jobSkills.length) * 100)
    : 0;

  reportWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">

      <title>ATS Resume Analysis Report</title>

      <style>
        * {
          box-sizing: border-box;
        }

        body {
          font-family: Arial, sans-serif;
          margin: 40px;
          color: #1e293b;
          line-height: 1.6;
        }

        h1 {
          color: #166534;
          margin-bottom: 5px;
        }

        h2 {
          margin-top: 28px;
          padding-bottom: 7px;
          border-bottom: 1px solid #ddd;
        }

        .subtitle {
          color: #64748b;
        }

        .score {
          margin: 25px 0;
          padding: 22px;
          background: #ecfdf5;
          border-radius: 12px;
          text-align: center;
        }

        .score strong {
          display: block;
          font-size: 42px;
          color: #166534;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }

        .metric {
          padding: 15px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 9px;
        }

        .metric strong {
          display: block;
          font-size: 24px;
        }

        li {
          margin-bottom: 7px;
        }

        .note {
          margin-top: 25px;
          padding: 12px;
          background: #f8fafc;
          font-size: 12px;
          color: #64748b;
        }

        .print-button {
          margin-top: 25px;
          padding: 12px 20px;
          background: #166534;
          color: white;
          border: none;
          border-radius: 7px;
          cursor: pointer;
          font-size: 14px;
        }

        @media print {
          body {
            margin: 20px;
          }

          .no-print {
            display: none !important;
          }
        }

        @media (max-width: 600px) {
          body {
            margin: 18px;
          }

          .grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
      </style>
    </head>

    <body>
      <h1>ResumeIQ - ATS Analysis Report</h1>

      <p class="subtitle">
        Professional Resume Analysis
      </p>

      <p><strong>Resume:</strong> ${filename}</p>

      <p><strong>Analysis Date:</strong> ${escapeHTML(reportDate)}</p>

      <div class="score">
        <span>Overall Resume Match Score</span>
        <strong>${score}%</strong>
      </div>

      <h2>ATS Score Breakdown</h2>

      <div class="grid">
        <div class="metric">
          <strong>${jobSkills.length}</strong>
          Job Skills
        </div>

        <div class="metric">
          <strong>${matched.length}</strong>
          Skills Matched
        </div>

        <div class="metric">
          <strong>${missing.length}</strong>
          Skills Missing
        </div>

        <div class="metric">
          <strong>${skillRate}%</strong>
          Skill Match Rate
        </div>

        <div class="metric">
          <strong>${resumeSkills.length}</strong>
          Resume Skills
        </div>

        <div class="metric">
          <strong>${terms.length}</strong>
          Keyword Matches
        </div>
      </div>

      <h2>Matched Skills</h2>
      <ul>${makeList(matched)}</ul>

      <h2>Missing Skills</h2>
      <ul>${makeList(missing)}</ul>

      <h2>Skills Found in Resume</h2>
      <ul>${makeList(resumeSkills)}</ul>

      <h2>Resume Improvement Suggestions</h2>
      <ul>${makeList(suggestions)}</ul>

      <div class="note">
        ${escapeHTML(
          data.note ||
          "This is a heuristic estimate, not an official ATS score."
        )}

        <br><br>

        Review all findings manually before making career decisions.
      </div>

      <button
        class="print-button no-print"
        onclick="window.print()"
      >
        Print / Save as PDF
      </button>

    </body>
    </html>
  `);

  reportWindow.document.close();
  reportWindow.focus();
}

// Render skill chips
function renderChips(id, items, missing) {
  const target = document.getElementById(id);

  target.replaceChildren();

  if (!items || !items.length) {
    const empty = document.createElement("span");

    empty.className = "empty-chip";

    empty.textContent = missing
      ? "No missing skills detected from the supported list."
      : "No recognized matching skills found.";

    target.appendChild(empty);

    return;
  }

  items.forEach(item => {
    const chip = document.createElement("span");

    chip.className = `chip${missing ? " missing" : ""}`;

    chip.textContent = item;

    target.appendChild(chip);
  });
}

// Load analysis history
async function loadHistory() {
  const target = document.getElementById("historyList");

  try {
    const response = await apiFetch(`${API_BASE}/api/analyses`);

    if (!response.ok) {
      throw new Error("History unavailable");
    }

    const items = await response.json();

    target.replaceChildren();

    if (!items.length) {
      const p = document.createElement("p");

      p.className = "muted";

      p.textContent =
        "No analyses yet. Your saved results will appear here.";

      target.appendChild(p);

      return;
    }

    items.forEach(item => {
      const row = document.createElement("div");

      row.className = "history-row";

      const info = document.createElement("div");

      const name = document.createElement("div");

      name.className = "history-name";
      name.textContent = item.filename;

      const date = document.createElement("div");

      date.className = "history-date";
      date.textContent = new Date(item.createdAt).toLocaleString();

      info.append(name, date);

      const right = document.createElement("div");

      const score = document.createElement("span");

      score.className = "history-score";
      score.textContent = `${item.matchScore}%`;

      const open = document.createElement("button");

      open.className = "history-open";
      open.textContent = "View";

      open.addEventListener("click", () => {
        viewAnalysis(item.id);
      });

      right.append(score, open);

      row.append(info, right);

      target.appendChild(row);
    });

  } catch {
    target.replaceChildren();

    const error = document.createElement("p");

    error.className = "muted";

    error.textContent =
      "Could not load history. Check the API and database connection.";

    target.appendChild(error);
  }
}

// View previous analysis
async function viewAnalysis(id) {
  try {
    const response = await apiFetch(`${API_BASE}/api/analyses/${id}`);

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not open analysis.");
    }

    renderResults(data);

    results.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    showError(error.message);

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }
}

// Check login session and load history on page opening
checkAuth();
