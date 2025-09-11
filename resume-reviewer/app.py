# -*- coding: utf-8 -*-
# @Author: Mukhil Sundararaj
# @Date:   2025-09-11 14:29:22
# @Last Modified by:   Mukhil Sundararaj
# @Last Modified time: 2025-09-11 15:02:25
from flask import Flask, request, jsonify, render_template
import spacy
import os
import logging
from logging.handlers import RotatingFileHandler
import json
import time
import uuid
import traceback
import re
import PyPDF2
import io
from werkzeug.exceptions import HTTPException


# Load spaCy English model once at startup
try:
    nlp = spacy.load("en_core_web_sm")
    app_healthy = True
    health_message = "AI Resume Reviewer is running"
except Exception as e:
    # If the model isn't available or any error occurs, mark app unhealthy but keep server running
    nlp = None
    app_healthy = False
    health_message = f"spaCy model failed to load: {e}"


app = Flask(__name__)

# Configure logging to logs/access.log and logs/error.log with JSON format and rotation
LOG_DIR = os.path.join(os.path.dirname(__file__), "logs")
os.makedirs(LOG_DIR, exist_ok=True)


class JSONFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        ansi_re = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
        msg = record.getMessage()
        # Strip ANSI color codes (e.g., from werkzeug banner)
        if isinstance(msg, str):
            msg = ansi_re.sub("", msg)
        base = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "msg": msg,
        }
        # Attach extra fields if present
        for key in ("request_id", "method", "path", "status", "duration_ms", "remote_addr", "user_agent"):
            if hasattr(record, key):
                base[key] = getattr(record, key)
        if record.exc_info:
            base["exc_type"] = record.exc_info[0].__name__ if record.exc_info[0] else None
            base["exc_message"] = str(record.exc_info[1]) if record.exc_info[1] else None
            base["stack"] = "".join(traceback.format_exception(*record.exc_info))
        return json.dumps(base, ensure_ascii=False)


access_handler = RotatingFileHandler(os.path.join(LOG_DIR, "access.log"), maxBytes=2_000_000, backupCount=5)
error_handler = RotatingFileHandler(os.path.join(LOG_DIR, "error.log"), maxBytes=2_000_000, backupCount=5)
json_formatter = JSONFormatter()
access_handler.setFormatter(json_formatter)
error_handler.setFormatter(json_formatter)
access_handler.setLevel(logging.INFO)
error_handler.setLevel(logging.WARNING)

# App logger for general info
app.logger.setLevel(logging.INFO)
app.logger.addHandler(access_handler)

# Error/failure logger
error_logger = logging.getLogger("app.error")
error_logger.setLevel(logging.WARNING)
error_logger.addHandler(error_handler)

# Capture werkzeug access logs to access.log in JSON
werkzeug_logger = logging.getLogger("werkzeug")
werkzeug_logger.setLevel(logging.INFO)
werkzeug_logger.addHandler(access_handler)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/health")
def health():
    status = "healthy" if app_healthy else "unhealthy"
    app.logger.info("Health check", extra={
        "request_id": getattr(request, "request_id", None),
        "method": request.method,
        "path": request.path,
        "status": status,
        "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
        "user_agent": request.headers.get("User-Agent", "")
    })
    return jsonify({
        "status": status, 
        "message": health_message,
        "spacy_model_loaded": app_healthy
    })


def extract_keywords_from_job_description(job_doc: spacy.tokens.Doc) -> set[str]:
    """Extract a set of keyword lemmas from the job description using noun chunks and verbs.

    - Include noun chunks as joined lemmas (e.g., "data science") and their head nouns
    - Include individual token lemmas for verbs
    - Filter out stop words, punctuation, spaces, and pronouns
    """
    keywords: set[str] = set()

    # Noun chunks: add multi-word chunk lemma (joined) and head noun lemma
    for chunk in job_doc.noun_chunks:
        token_lemmas = [t.lemma_.lower() for t in chunk if t.is_alpha and not t.is_stop]
        if token_lemmas:
            keywords.add(" ".join(token_lemmas))
        # Add head lemma if it's a content word
        if chunk.root.is_alpha and not chunk.root.is_stop and chunk.root.pos_ not in {"PRON"}:
            keywords.add(chunk.root.lemma_.lower())

    # Verbs: add their lemmas
    for token in job_doc:
        if (
            token.pos_ == "VERB"
            and token.is_alpha
            and not token.is_stop
        ):
            keywords.add(token.lemma_.lower())

    # Also include standalone content nouns/adjectives that might not be in chunks
    for token in job_doc:
        if (
            token.is_alpha
            and not token.is_stop
            and token.pos_ in {"NOUN", "PROPN", "ADJ"}
        ):
            keywords.add(token.lemma_.lower())

    # Remove trivial empty strings if any
    keywords.discard("")
    return keywords


def extract_resume_lemmas(resume_doc: spacy.tokens.Doc) -> set[str]:
    """Build a set of lemmas present in the resume for matching.

    Include nouns, proper nouns, adjectives, and verbs. Exclude stop words and non-alpha tokens.
    """
    return {
        tok.lemma_.lower()
        for tok in resume_doc
        if tok.is_alpha and not tok.is_stop and tok.pos_ in {"NOUN", "PROPN", "ADJ", "VERB"}
    }


def extract_text_from_pdf(file) -> str:
    """Extract text content from a PDF file.
    
    Args:
        file: Flask file object
        
    Returns:
        Extracted text as string
        
    Raises:
        Exception: If PDF cannot be read or processed
    """
    try:
        # Read the PDF file
        pdf_reader = PyPDF2.PdfReader(file)
        text = ""
        
        # Extract text from each page
        for page_num in range(len(pdf_reader.pages)):
            page = pdf_reader.pages[page_num]
            text += page.extract_text() + "\n"
            
        return text.strip()
    except Exception as e:
        raise Exception(f"Failed to extract text from PDF: {str(e)}")


def compute_ats_score(resume_text: str, matched_keywords: set[str], total_keywords: int) -> dict:
    """Compute a simple ATS readiness score and breakdown.

    Uses keyword coverage, section presence, contact info, and formatting heuristics.
    """
    text_lower = resume_text.lower()

    # Keyword coverage from JD match
    keyword_coverage = 0.0
    if total_keywords > 0:
        keyword_coverage = min(100.0, (len(matched_keywords) / total_keywords) * 100.0)

    # Section presence
    sections = {
        "experience": any(s in text_lower for s in ["experience", "work experience", "professional experience"]),
        "education": "education" in text_lower,
        "skills": "skills" in text_lower,
        "projects": "projects" in text_lower,
        "summary": any(s in text_lower for s in ["summary", "profile", "objective"]),
    }
    section_count = sum(1 for v in sections.values() if v)
    section_score = (section_count / 5.0) * 100.0

    # Contact info
    import re as _re
    has_email = bool(_re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", resume_text))
    has_phone = bool(_re.search(r"(\+?\d[\d\s\-()]{7,}\d)", resume_text))
    has_link = any(k in text_lower for k in ["linkedin.com", "github.com", "portfolio", "http://", "https://"])
    contact_score = (sum([has_email, has_phone, has_link]) / 3.0) * 100.0

    # Formatting heuristics
    bullets = text_lower.count("\n- ") + text_lower.count("\n* ") + text_lower.count("•")
    bullet_score = 100.0 if bullets >= 5 else 60.0 if bullets >= 2 else 30.0
    special_ratio = sum(1 for ch in resume_text if not ch.isalnum() and not ch.isspace()) / max(1, len(resume_text))
    special_penalty = 20.0 if special_ratio > 0.2 else 0.0
    formatting_score = max(0.0, min(100.0, bullet_score - special_penalty))

    # Weighted aggregation
    ats_score = (
        keyword_coverage * 0.45
        + section_score * 0.25
        + contact_score * 0.15
        + formatting_score * 0.15
    )
    ats_score = round(ats_score, 2)

    suggestions: list[str] = []
    if section_score < 80:
        missing_sections = [name for name, present in sections.items() if not present]
        if missing_sections:
            suggestions.append(f"Add sections: {', '.join(missing_sections)}")
    if not has_email:
        suggestions.append("Add a professional email address")
    if not has_phone:
        suggestions.append("Add a phone number with country/area code")
    if not has_link:
        suggestions.append("Add a LinkedIn/GitHub/portfolio link")
    if bullet_score < 60:
        suggestions.append("Use bullet points to highlight achievements")
    if special_penalty > 0:
        suggestions.append("Reduce special characters/graphics; keep text ATS-friendly")

    return {
        "ats_score": ats_score,
        "breakdown": {
            "keyword_coverage": round(keyword_coverage, 2),
            "section_score": round(section_score, 2),
            "contact_score": round(contact_score, 2),
            "formatting_score": round(formatting_score, 2),
        },
        "suggestions": suggestions,
    }

@app.route("/analyze", methods=["POST"])
def analyze():
    if not app_healthy:
        app.logger.warning("Analyze rejected: unhealthy", extra={
            "request_id": getattr(request, "request_id", None),
            "method": request.method,
            "path": request.path,
            "status": 503,
            "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
            "user_agent": request.headers.get("User-Agent", "")
        })
        return jsonify({
            "error": "Application is not healthy. spaCy model not loaded.",
            "status": "unhealthy"
        }), 503
    
    # Handle both JSON and form data (for file uploads)
    resume_text = ""
    jd_text = ""
    
    if request.is_json:
        # Handle JSON request (text only)
        data = request.get_json(silent=True) or {}
        resume_text = (data.get("resume_text") or "").strip()
        jd_text = (data.get("jd_text") or "").strip()
    else:
        # Handle form data (text + files)
        resume_text = (request.form.get("resume_text") or "").strip()
        jd_text = (request.form.get("jd_text") or "").strip()
        
        # Extract text from uploaded PDF files if present
        if 'resume_file' in request.files:
            resume_file = request.files['resume_file']
            if resume_file and resume_file.filename and resume_file.filename.lower().endswith('.pdf'):
                try:
                    pdf_text = extract_text_from_pdf(resume_file)
                    resume_text = (resume_text + "\n" + pdf_text).strip()
                    app.logger.info("Extracted text from resume PDF", extra={
                        "request_id": getattr(request, "request_id", None),
                        "uploaded_filename": resume_file.filename,
                        "text_length": len(pdf_text)
                    })
                except Exception as e:
                    app.logger.error("Failed to extract resume PDF", extra={
                        "request_id": getattr(request, "request_id", None),
                        "uploaded_filename": resume_file.filename,
                        "error": str(e)
                    })
                    return jsonify({"error": f"Failed to process resume PDF: {str(e)}"}), 400
        
        if 'jd_file' in request.files:
            jd_file = request.files['jd_file']
            if jd_file and jd_file.filename and jd_file.filename.lower().endswith('.pdf'):
                try:
                    pdf_text = extract_text_from_pdf(jd_file)
                    jd_text = (jd_text + "\n" + pdf_text).strip()
                    app.logger.info("Extracted text from JD PDF", extra={
                        "request_id": getattr(request, "request_id", None),
                        "uploaded_filename": jd_file.filename,
                        "text_length": len(pdf_text)
                    })
                except Exception as e:
                    app.logger.error("Failed to extract JD PDF", extra={
                        "request_id": getattr(request, "request_id", None),
                        "uploaded_filename": jd_file.filename,
                        "error": str(e)
                    })
                    return jsonify({"error": f"Failed to process job description PDF: {str(e)}"}), 400

    if not resume_text or not jd_text:
        app.logger.info("Analyze missing fields", extra={
            "request_id": getattr(request, "request_id", None),
            "method": request.method,
            "path": request.path,
            "status": 400,
            "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
            "user_agent": request.headers.get("User-Agent", ""),
            "duration_ms": getattr(request, "_start_time_ms", None),
        })
        return jsonify({
            "error": "Both resume and job description text are required (from text input or PDF files)."
        }), 400

    # Process texts with spaCy
    jd_doc = nlp(jd_text)
    resume_doc = nlp(resume_text)

    # Extract keyword lemmas from JD and lemmas from resume
    jd_keywords = extract_keywords_from_job_description(jd_doc)
    resume_lemmas = extract_resume_lemmas(resume_doc)

    if not jd_keywords:
        return jsonify({
            "score": 0,
            "matched_keywords": [],
            "missing_keywords": [],
            "note": "No meaningful keywords found in the job description."
        })

    # Match: consider a keyword matched if:
    # - exact lemma match for single-word keywords
    # - for multi-word keywords, all component lemmas appear in resume lemmas
    matched = set()
    for kw in jd_keywords:
        parts = kw.split()
        if len(parts) == 1:
            if parts[0] in resume_lemmas:
                matched.add(kw)
        else:
            if all(p in resume_lemmas for p in parts):
                matched.add(kw)

    missing = sorted(jd_keywords - matched)
    matched_sorted = sorted(matched)

    score = round((len(matched) / len(jd_keywords)) * 100, 2)
    ats = compute_ats_score(resume_text, matched, len(jd_keywords))
    app.logger.info("Analyze success", extra={
        "request_id": getattr(request, "request_id", None),
        "method": request.method,
        "path": request.path,
        "status": 200,
        "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
        "user_agent": request.headers.get("User-Agent", ""),
        "duration_ms": round((time.time() - getattr(request, "_start_ts", time.time())) * 1000, 2),
    })

    return jsonify({
        "score": score,
        "matched_keywords": matched_sorted,
        "missing_keywords": missing,
        "total_keywords": len(jd_keywords),
        "ats_score": ats["ats_score"],
        "ats_breakdown": ats["breakdown"],
        "ats_suggestions": ats["suggestions"],
    })


# ----- Request lifecycle logging with request IDs -----
@app.before_request
def _before_request_logging():
    request.request_id = str(uuid.uuid4())
    request._start_ts = time.time()
    request._start_time_ms = 0  # placeholder; computed on after_request


@app.after_request
def _after_request_logging(response):
    # Compute duration
    duration_ms = round((time.time() - getattr(request, "_start_ts", time.time())) * 1000, 2)
    request._start_time_ms = duration_ms

    # Add request id header
    response.headers["X-Request-Id"] = getattr(request, "request_id", "")

    # Access log entry
    app.logger.info("access", extra={
        "request_id": getattr(request, "request_id", None),
        "method": request.method,
        "path": request.full_path if request.query_string else request.path,
        "status": response.status_code,
        "duration_ms": duration_ms,
        "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
        "user_agent": request.headers.get("User-Agent", ""),
    })
    return response


@app.errorhandler(Exception)
def _handle_exception(err):
    # Preserve HTTPException status codes (e.g., 404 for /favicon.ico)
    if isinstance(err, HTTPException):
        app.logger.info("http_exception", extra={
            "request_id": getattr(request, "request_id", None),
            "method": request.method,
            "path": request.path,
            "status": err.code,
            "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
            "user_agent": request.headers.get("User-Agent", ""),
        })
        return jsonify({
            "error": err.name,
            "message": err.description,
            "status": err.code,
            "request_id": getattr(request, "request_id", None)
        }), err.code

    # Log unexpected errors with stack and return 500
    error_logger.exception("unhandled exception", extra={
        "request_id": getattr(request, "request_id", None),
        "method": request.method,
        "path": request.path,
        "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
        "user_agent": request.headers.get("User-Agent", ""),
    })
    return jsonify({
        "error": "Internal Server Error",
        "request_id": getattr(request, "request_id", None)
    }), 500


if __name__ == "__main__":
    # Enable debug for development; do not use debug in production
    app.run(host="0.0.0.0", port=5000, debug=True)


