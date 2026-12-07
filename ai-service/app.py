from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from pypdf import PdfReader
from docx import Document
from io import BytesIO
from analyzer import analyze_resume

app = FastAPI(title="Resume Analyzer AI Service", version="1.0.0")
MAX_FILE_BYTES = 5 * 1024 * 1024

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/analyze")
async def analyze(
    resume: UploadFile = File(...),
    job_description: str = Form(...)
):
    filename = (resume.filename or "").lower()
    if not (filename.endswith(".pdf") or filename.endswith(".docx")):
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are supported.")
    if len(job_description.strip()) < 50:
        raise HTTPException(status_code=400, detail="Job description must be at least 50 characters.")
    raw = await resume.read()
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(raw) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 5 MB limit.")

    try:
        if filename.endswith(".pdf"):
            reader = PdfReader(BytesIO(raw))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
        else:
            doc = Document(BytesIO(raw))
            text = "\n".join(p.text for p in doc.paragraphs)
            for table in doc.tables:
                for row in table.rows:
                    text += "\n" + " ".join(cell.text for cell in row.cells)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not read this document. Please upload a valid PDF or DOCX.") from exc

    text = text.strip()
    if len(text) < 40:
        raise HTTPException(status_code=400, detail="No readable text found. Scanned/image-only PDFs are not supported yet; use a text-based PDF or DOCX.")
    if len(text) > 100_000:
        text = text[:100_000]

    result = analyze_resume(text, job_description)
    result["extractedText"] = text
    return result
