
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");

const fetch = global.fetch;
const pool = require("./db");
const authenticateToken = require("./auth");


const emailTransporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

const app = express();

const PORT = Number(process.env.PORT || 3001);
const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("ERROR: JWT_SECRET is missing or too short in .env");
  process.exit(1);
}

app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:5500"
}));

app.use(express.json({ limit: "100kb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." }
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60
});

app.use("/api/", apiLimiter);

// ------------------------------------
// AUTHENTICATION ROUTES
// ------------------------------------

app.post("/api/auth/register", authLimiter, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({
        error: "Name must contain between 2 and 100 characters."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return res.status(400).json({
        error: "Please enter a valid email address."
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        error: "Password must contain between 8 and 72 characters."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await pool.execute(
      `INSERT INTO users (name, email, password_hash)
       VALUES (?, ?, ?)`,
      [name, email, passwordHash]
    );

    const userId = result.insertId;

    const token = jwt.sign(
      { userId, email },
      JWT_SECRET,
      { expiresIn: "2h" }
    );

    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: {
        id: userId,
        name,
        email
      }
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        error: "An account with this email already exists."
      });
    }

    console.error("Registration error:", error.message);

    return res.status(500).json({
      error: "Registration failed. Please try again."
    });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        error: "Please enter your email and password."
      });
    }

    const [rows] = await pool.execute(
      `SELECT id, name, email, password_hash
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );

    if (!rows.length) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const user = rows[0];

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: "2h" }
    );

    return res.json({
      message: "Login successful.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      error: "Login failed. Please try again."
    });
  }
});



// ------------------------------------
// FORGOT PASSWORD
// ------------------------------------

app.post("/api/auth/forgot-password", authLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: "Please enter a valid email address."
      });
    }

    const [users] = await pool.execute(
      "SELECT id, email FROM users WHERE email = ? LIMIT 1",
      [email]
    );

    // Always return the same message to avoid revealing registered emails.
    const message =
      "If an account exists with this email, a password reset link will be sent.";

    if (!users.length) {
      return res.json({ message });
    }

    const crypto = require("crypto");

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await pool.execute(
      "DELETE FROM password_reset_tokens WHERE user_id = ?",
      [users[0].id]
    );

    await pool.execute(
      `INSERT INTO password_reset_tokens
       (user_id, token_hash, expires_at)
       VALUES (?, ?, ?)`,
      [users[0].id, tokenHash, expiresAt]
    );

    const resetLink =
      `${process.env.APP_URL}/reset-password.html?token=${rawToken}`;

    await emailTransporter.sendMail({
      from: process.env.SMTP_USER,
      to: users[0].email,
      subject: "ResumeIQ - Password Reset",
      text: `You requested a password reset.

Open this link to set a new password:
${resetLink}

This link expires in 15 minutes.
If you did not request this, ignore this email.`
    });

    return res.json({ message });
  } catch (error) {
    console.error("Forgot password error:", error.message);

    return res.status(500).json({
      error: "Could not process your request. Please try again."
    });
  }
});


 // ------------------------------------
 // RESET PASSWORD
 // ------------------------------------

app.post("/api/auth/reset-password", authLimiter, async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    const newPassword = String(req.body.password || "");

    if (!token || token.length !== 64) {
      return res.status(400).json({
        error: "Invalid or expired reset link."
      });
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      return res.status(400).json({
        error: "Password must contain between 8 and 72 characters."
      });
    }

    const crypto = require("crypto");

    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const [rows] = await pool.execute(
      `SELECT id, user_id
       FROM password_reset_tokens
       WHERE token_hash = ?
       AND expires_at > NOW()
       AND used_at IS NULL
       LIMIT 1`,
      [tokenHash]
    );

    if (!rows.length) {
      return res.status(400).json({
        error: "Invalid or expired reset link."
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        [passwordHash, rows[0].user_id]
      );

      await connection.execute(
        "UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?",
        [rows[0].id]
      );

      await connection.execute(
        "DELETE FROM password_reset_tokens WHERE user_id = ? AND id != ?",
        [rows[0].user_id, rows[0].id]
      );

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    return res.json({
      message: "Password reset successful. Please log in with your new password."
    });

  } catch (error) {
    console.error("Reset password error:", error.message);

    return res.status(500).json({
      error: "Could not reset password. Please try again."
    });
  }
});


// Check the currently logged-in user
app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT id, name, email FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );

    if (!rows.length) {
      return res.status(401).json({
        error: "User account not found."
      });
    }

    return res.json({ user: rows[0] });
  } catch (error) {
    console.error("User check error:", error.message);

    return res.status(500).json({
      error: "Could not verify your account."
    });
  }
});

// JWT is stateless. The frontend removes its stored token on logout.
app.post("/api/auth/logout", authenticateToken, (_req, res) => {
  res.json({ message: "Logout successful." });
});

// ------------------------------------
// HEALTH CHECK
// ------------------------------------

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      database: "connected"
    });
  } catch (error) {
    res.status(503).json({
      status: "error",
      database: "unavailable"
    });
  }
});

// ------------------------------------
// RESUME UPLOAD CONFIGURATION
// ------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || "").toLowerCase();

    const valid =
      name.endsWith(".pdf") || name.endsWith(".docx");

    cb(
      valid ? null : new Error("Only PDF and DOCX files are supported."),
      valid
    );
  }
});

// ------------------------------------
// ANALYZE RESUME - LOGIN REQUIRED
// ------------------------------------

app.post(
  "/api/analyze",
  authenticateToken,
  upload.single("resume"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: "Please attach a PDF or DOCX resume."
        });
      }

      const jobDescription = String(
        req.body.jobDescription || ""
      ).trim();

      if (
        jobDescription.length < 50 ||
        jobDescription.length > 20000
      ) {
        return res.status(400).json({
          error: "Job description must be between 50 and 20,000 characters."
        });
      }

      const form = new FormData();

      form.append(
        "resume",
        new Blob([req.file.buffer], {
          type: req.file.mimetype
        }),
        req.file.originalname
      );

      form.append("job_description", jobDescription);

      const aiResponse = await fetch(
        `${AI_SERVICE_URL}/analyze`,
        {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(60000)
        }
      );

      const result = await aiResponse.json();

      if (!aiResponse.ok) {
        return res.status(aiResponse.status).json({
          error: result.detail || "AI analysis failed."
        });
      }

      const [insert] = await pool.execute(
        `INSERT INTO analyses
        (
          user_id,
          original_filename,
          job_description,
          match_score,
          matched_skills,
          missing_skills,
          suggestions,
          extracted_text
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          req.file.originalname.slice(0, 255),
          jobDescription,
          result.matchScore,
          JSON.stringify(result.matchedSkills),
          JSON.stringify(result.missingSkills),
          JSON.stringify(result.suggestions),
          result.extractedText
        ]
      );

      return res.status(201).json({
        id: insert.insertId,
        filename: req.file.originalname,
        ...result
      });
    } catch (error) {
      console.error("Analyze error:", error.message);

      return res.status(500).json({
        error: "Analysis could not be completed. Check that the AI service and database are running."
      });
    }
  }
);

// ------------------------------------
// USER'S ANALYSIS HISTORY
// ------------------------------------

app.get("/api/analyses", authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
        id,
        original_filename AS filename,
        match_score AS matchScore,
        created_at AS createdAt
       FROM analyses
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 20`,
      [req.user.id]
    );

    return res.json(rows);
  } catch (error) {
    console.error("History error:", error.message);

    return res.status(500).json({
      error: "Could not load analysis history."
    });
  }
});

// ------------------------------------
// VIEW ONE ANALYSIS - OWNER ONLY
// ------------------------------------

app.get(
  "/api/analyses/:id",
  authenticateToken,
  async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT *
         FROM analyses
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [req.params.id, req.user.id]
      );

      if (!rows.length) {
        return res.status(404).json({
          error: "Analysis not found."
        });
      }

      const row = rows[0];

      return res.json({
        id: row.id,
        filename: row.original_filename,
        jobDescription: row.job_description,
        matchScore: row.match_score,
        matchedSkills: row.matched_skills,
        missingSkills: row.missing_skills,
        suggestions: row.suggestions,
        extractedText: row.extracted_text,
        createdAt: row.created_at
      });
    } catch (error) {
      console.error("Analysis detail error:", error.message);

      return res.status(500).json({
        error: "Could not load this analysis."
      });
    }
  }
);

// ------------------------------------
// ERROR HANDLING
// ------------------------------------

app.use((err, _req, res, _next) => {
  if (
    err instanceof multer.MulterError &&
    err.code === "LIMIT_FILE_SIZE"
  ) {
    return res.status(413).json({
      error: "Resume must be 5 MB or smaller."
    });
  }

  return res.status(400).json({
    error: err.message || "Invalid request."
  });
});

// ------------------------------------
// START SERVER
// ------------------------------------

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
