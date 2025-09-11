from flask import Flask, request, jsonify
from flask_cors import CORS
import spacy
import requests
from bs4 import BeautifulSoup
from urllib.parse import quote_plus
from typing import List, Dict, Set


app = Flask(__name__)
CORS(app)

# Load spaCy model once at startup
try:
	 nlp = spacy.load("en_core_web_sm")
except OSError as exc:
	 raise RuntimeError(
		 "spaCy model 'en_core_web_sm' is not installed. Run: python -m spacy download en_core_web_sm"
	 ) from exc


CDC_SEARCH_BASE = "https://www.cdc.gov/search/index.html?query={query}"


def extract_claims(article_text: str, max_claims: int = 20) -> List[str]:
	 """Extract simple claims as multi-word noun chunks.

	 - Returns unique, cleaned chunks
	 - Filters to chunks with 2+ words and <= 8 words
	 - Deduplicates by lowercase string
	 """
	 if not article_text or not article_text.strip():
		 return []

	 doc = nlp(article_text)

	 unique_claims: List[str] = []
	 seen: Set[str] = set()

	 for chunk in doc.noun_chunks:
		 text = chunk.text.strip()
		 # Basic cleanup
		 text = " ".join(text.split())
		 word_count = len(text.split())
		 if word_count < 2 or word_count > 8:
			 continue
		 key = text.lower()
		 if key in seen:
			 continue
		 seen.add(key)
		 unique_claims.append(text)
		 if len(unique_claims) >= max_claims:
			 break

	 return unique_claims


def cdc_search_has_results(query_text: str, timeout_seconds: int = 12) -> bool:
	 """Return True if CDC search for the query appears to have results.

	 Heuristics:
	 - HTTP 200 and does not contain known `no results` phrases
	 - Presence of typical search result containers or links
	 """
	 query = quote_plus(query_text)
	 url = CDC_SEARCH_BASE.format(query=query)

	 try:
		 response = requests.get(url, timeout=timeout_seconds, headers={
			 "User-Agent": "Mozilla/5.0 (compatible; MisinfoDetector/1.0; +https://example.com)"
		 })
	 except requests.RequestException:
		 return False

	 if response.status_code != 200:
		 return False

	 html = response.text
	 if not html:
		 return False

	 # Quick text checks
	 lower_html = html.lower()
	 no_result_markers = [
		 "no results found",
		 "did not match any documents",
		 "0 results",
	 ]
	 if any(marker in lower_html for marker in no_result_markers):
		 return False

	 soup = BeautifulSoup(html, "html.parser")

	 # Heuristics: look for common result containers/links
	 # CDC search often returns lists of result items with anchors
	 result_links = soup.select("a")
	 # Filter out navigational anchors by requiring href with cdc.gov and excluding empty anchors
	 candidate_links = [
		 a for a in result_links
		 if a.get("href") and "cdc.gov" in a.get("href") and a.get_text(strip=True)
	 ]
	 return len(candidate_links) > 0


@app.post("/verify")
def verify():
	 """Analyze article text, extract claims, and check CDC mentions."""
	 try:
		 payload = request.get_json(silent=True) or {}
		 article_text = (payload.get("article_text") or "").strip()
		 if not article_text:
			 return jsonify({
				 "results": [],
				 "error": "Missing 'article_text' in request body.",
			 }), 400

		 claims = extract_claims(article_text)
		 results: List[Dict[str, str]] = []

		 for claim in claims:
			 search_url = CDC_SEARCH_BASE.format(query=quote_plus(claim))
			 mentioned = cdc_search_has_results(claim)
			 results.append({
				 "claim": claim,
				 "status": "Mentioned" if mentioned else "Not Found",
				 "search_url": search_url,
			 })

		 return jsonify({"results": results})

	 except Exception as exc:  # pragma: no cover - safety net for runtime errors
		 return jsonify({
			 "results": [],
			 "error": f"Internal error: {type(exc).__name__}: {exc}",
		 }), 500


if __name__ == "__main__":
	 app.run(host="127.0.0.1", port=5000, debug=True)
