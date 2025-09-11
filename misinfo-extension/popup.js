const resultsEl = document.getElementById('results');
const buttonEl = document.getElementById('verify-btn');

function renderLoading() {
	resultsEl.innerHTML = '<div class="loading">Analyzing page…</div>';
}

function renderResults(data) {
	if (!data || !Array.isArray(data.results) || data.results.length === 0) {
		resultsEl.innerHTML = '<div class="loading">No claims detected or no results.</div>';
		return;
	}

	const items = data.results.map(item => {
		const isMentioned = item.status === 'Mentioned';
		const icon = isMentioned ? '✅' : '❓';
		const statusColor = isMentioned ? 'var(--success)' : 'var(--warn)';
		return `
			<div class="result-item">
				<div class="status" style="color: ${statusColor}">${icon}</div>
				<div>
					<p class="result-claim">${escapeHtml(item.claim)}</p>
					<p class="result-meta">
						Status: <strong>${item.status}</strong>
						 &nbsp;•&nbsp; 
						<a href="${item.search_url}" target="_blank" rel="noreferrer noopener">View CDC search</a>
					</p>
				</div>
			</div>
		`;
	}).join('');

	resultsEl.innerHTML = items;
}

function escapeHtml(str) {
	return str
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#039;');
}

async function getActiveTabText() {
	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	const [{ result }] = await chrome.scripting.executeScript({
		target: { tabId: tab.id },
		func: () => document.body ? document.body.innerText : ''
	});
	return result || '';
}

async function analyzePage() {
	try {
		renderLoading();
		const text = await getActiveTabText();
		if (!text || text.trim().length < 30) {
			resultsEl.innerHTML = '<div class="loading">Not enough text on this page to analyze.</div>';
			return;
		}

		const response = await fetch('http://127.0.0.1:5000/verify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ article_text: text })
		});

		if (!response.ok) {
			const errText = await response.text();
			resultsEl.innerHTML = `<div class="loading">API error: ${escapeHtml(String(errText))}</div>`;
			return;
		}

		const data = await response.json();
		renderResults(data);
	} catch (err) {
		resultsEl.innerHTML = `<div class="loading">Unexpected error: ${escapeHtml(String(err))}</div>`;
	}
}

buttonEl.addEventListener('click', analyzePage);
