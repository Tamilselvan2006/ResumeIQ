# AI Resume Analyzer

A beginner-friendly full-stack project using **HTML, CSS, JavaScript, Node.js, Python, and MySQL**.

It accepts a PDF or DOCX resume, extracts text in Python, compares it with a job description, calculates an explainable match score, and saves the analysis in MySQL.

> This starter uses transparent, rule-based analysis rather than a paid LLM API. It is useful for learning and can be extended with an LLM later. Scores are advisory, not hiring decisions.

## Architecture

- `frontend/` — responsive HTML/CSS/vanilla JavaScript interface
- `server/` — Node.js + Express API, upload validation, orchestration, MySQL persistence
- `ai-service/` — Python + FastAPI resume extraction and analysis
- `database/schema.sql` — database and table definition
- `docker-compose.yml` — one-command local environment

## Requirements

Recommended: Docker Desktop. If running without Docker, install Node.js 20+, Python 3.11+, and MySQL 8+.

## Run with Docker (easiest)

1. Install and start Docker Desktop.
2. In a terminal, move into this project folder.
3. Copy `.env.example` to `.env`.
4. Start everything:

   ```bash
   docker compose up --build
   ```

5. Open <http://localhost:3000>.
6. Upload a PDF/DOCX resume, paste a job description, and select **Analyze resume**.

The first build downloads dependencies and may take a few minutes. To stop: `Ctrl+C`, then `docker compose down`. To remove the database volume too (this permanently deletes saved analyses): `docker compose down -v`.

## Run without Docker

### 1. Create the MySQL database

Run the SQL in `database/schema.sql` using MySQL Workbench or the MySQL CLI:

```bash
mysql -u root -p < database/schema.sql
```

### 2. Start the Python AI service

```bash
cd ai-service
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Start the Node API

In a second terminal:

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

On Windows, copy `.env.example` to `.env` manually if `cp` is unavailable. Edit the database settings in `server/.env`. Set `AI_SERVICE_URL=http://localhost:8000`.

### 4. Serve the frontend

In a third terminal, from the project root:

```bash
cd frontend
python -m http.server 5500
```

Open <http://localhost:5500>. The browser calls the API at `http://localhost:3001` by default. If you change that port, update `API_BASE` near the top of `frontend/app.js`.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API and database health |
| POST | `/api/analyze` | Upload resume + job description; analyze and save |
| GET | `/api/analyses` | List recent saved analyses |
| GET | `/api/analyses/:id` | Get one saved analysis |

`POST /api/analyze` uses `multipart/form-data` with:
- `resume`: PDF or DOCX file, max 5 MB
- `jobDescription`: text, 50–20,000 characters

## How the score works

The Python service:
1. Extracts text from PDF or DOCX.
2. Normalizes text and identifies skills from a curated skills dictionary.
3. Compares required job skills with resume skills.
4. Calculates a weighted score: 70% skill coverage + 20% relevant-term coverage + 10% resume completeness.
5. Returns matched skills, missing skills, suggestions, and extracted text.

This is a learning-oriented heuristic. It does not understand context as deeply as a language model, and it can miss synonyms or skills expressed indirectly. Review the resume manually.

## Project structure

```text
ai-resume-analyzer/
├── ai-service/
│   ├── app.py
│   ├── analyzer.py
│   ├── requirements.txt
│   └── Dockerfile
├── database/
│   └── schema.sql
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── server/
│   ├── src/
│   │   ├── db.js
│   │   └── index.js
│   ├── package.json
│   ├── .env.example
│   └── Dockerfile
├── .env.example
└── docker-compose.yml
```

## Deployment

For a beginner-friendly deployment, use a VPS or a platform that supports Docker Compose and persistent volumes:

1. Push this folder to a private Git repository.
2. Provision a Linux VPS and install Docker Engine + Docker Compose plugin.
3. Copy the project to the VPS.
4. Create `.env` from `.env.example`; use a long, unique `MYSQL_ROOT_PASSWORD` and `DB_PASSWORD`.
5. Set `CORS_ORIGIN` to your public frontend origin (or keep the frontend and API on the same origin behind a reverse proxy).
6. Run `docker compose up -d --build`.
7. Put Nginx or Caddy in front of the app and configure HTTPS with a valid TLS certificate.
8. Keep MySQL private; do not expose port 3306 publicly. Back up the MySQL volume regularly.

For production, serve the frontend and `/api` through the same HTTPS domain using a reverse proxy. Update `frontend/app.js` to use `const API_BASE = "";` when the frontend and API share an origin. Do not deploy with default passwords.

### Important production hardening

- Add authentication and per-user authorization before storing real candidate data.
- Add a privacy notice, retention/deletion workflow, and explicit consent.
- Keep uploads private, virus-scan them, and delete temporary files promptly.
- Use HTTPS, rate limiting, request logging without resume contents, and regular backups.
- Do not use automated scores as the sole basis for hiring decisions.
