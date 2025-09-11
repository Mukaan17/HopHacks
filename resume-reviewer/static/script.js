document.addEventListener('DOMContentLoaded', () => {
  const resumeInput = document.getElementById('resume-input');
  const jdInput = document.getElementById('jd-input');
  const resumeFile = document.getElementById('resume-file');
  const jdFile = document.getElementById('jd-file');
  const resumeFilename = document.getElementById('resume-filename');
  const jdFilename = document.getElementById('jd-filename');
  const analyzeBtn = document.getElementById('analyze-btn');
  const resultsContainer = document.getElementById('results-container');

  function renderLoading() {
    resultsContainer.innerHTML = '<p class="muted">Analyzing... please wait.</p>';
  }

  function renderResults(data) {
    const { score, matched_keywords = [], missing_keywords = [], total_keywords, error, note, ats_score, ats_breakdown, ats_suggestions = [] } = data;

    if (error) {
      resultsContainer.innerHTML = `<p style="color:#fca5a5;">${error}</p>`;
      return;
    }

    const scoreHtml = typeof score === 'number'
      ? `<p class="score">Match Score: <strong>${score}%</strong>${typeof total_keywords === 'number' ? ` <span class="muted">(${matched_keywords.length}/${total_keywords} keywords)</span>` : ''}</p>`
      : '';

    const matchedHtml = matched_keywords.length
      ? matched_keywords.map(k => `<span class="pill ok">${escapeHtml(k)}</span>`).join('')
      : '<span class="muted">No keyword matches yet.</span>';

    const missingHtml = missing_keywords.length
      ? missing_keywords.map(k => `<span class="pill missing">${escapeHtml(k)}</span>`).join('')
      : '<span class="muted">No missing keywords. Great job!</span>';

    const atsHtml = typeof ats_score === 'number'
      ? `
      <div class="ats">
        <h3>ATS Readiness</h3>
        <p class="score">ATS Score: <strong>${ats_score}%</strong></p>
        ${ats_breakdown ? `
          <ul class="muted" style="margin:0 0 0.5rem 1rem;">
            <li>Keyword Coverage: ${ats_breakdown.keyword_coverage}%</li>
            <li>Sections: ${ats_breakdown.section_score}%</li>
            <li>Contact: ${ats_breakdown.contact_score}%</li>
            <li>Formatting: ${ats_breakdown.formatting_score}%</li>
          </ul>
        `: ''}
        ${ats_suggestions && ats_suggestions.length ? `
          <div style="margin-top:0.25rem;">
            <div class="muted" style="margin-bottom:0.25rem;">Suggestions:</div>
            <ul style="margin:0 0 0 1rem;">
              ${ats_suggestions.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
          </div>
        `: ''}
      </div>
      ` : '';

    resultsContainer.innerHTML = `
      ${scoreHtml}
      ${note ? `<p class="muted">${escapeHtml(note)}</p>` : ''}
      ${atsHtml}
      <div class="keywords">
        <div class="keywords-section">
          <h3>Matched Keywords</h3>
          <div class="pill-list">${matchedHtml}</div>
        </div>
        <div class="keywords-section">
          <h3>Missing Keywords</h3>
          <div class="pill-list">${missingHtml}</div>
        </div>
      </div>
    `;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Handle file selection
  resumeFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      resumeFilename.textContent = `Selected: ${file.name}`;
    } else {
      resumeFilename.textContent = '';
    }
  });

  jdFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      jdFilename.textContent = `Selected: ${file.name}`;
    } else {
      jdFilename.textContent = '';
    }
  });

  analyzeBtn.addEventListener('click', async () => {
    const resume_text = (resumeInput.value || '').trim();
    const jd_text = (jdInput.value || '').trim();
    const resume_file = resumeFile.files[0];
    const jd_file = jdFile.files[0];

    // Check if we have any input (text or files)
    if (!resume_text && !resume_file) {
      resultsContainer.innerHTML = '<p style="color:#fca5a5;">Please provide resume text or upload a PDF file.</p>';
      return;
    }
    if (!jd_text && !jd_file) {
      resultsContainer.innerHTML = '<p style="color:#fca5a5;">Please provide job description text or upload a PDF file.</p>';
      return;
    }

    renderLoading();

    try {
      let resp;
      
      // If we have files, use FormData; otherwise use JSON
      if (resume_file || jd_file) {
        const formData = new FormData();
        if (resume_text) formData.append('resume_text', resume_text);
        if (jd_text) formData.append('jd_text', jd_text);
        if (resume_file) formData.append('resume_file', resume_file);
        if (jd_file) formData.append('jd_file', jd_file);
        
        resp = await fetch('/analyze', {
          method: 'POST',
          body: formData
        });
      } else {
        resp = await fetch('/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resume_text, jd_text })
        });
      }

      const data = await resp.json();
      renderResults(data);
    } catch (err) {
      resultsContainer.innerHTML = '<p style="color:#fca5a5;">An unexpected error occurred. Please try again.</p>';
      // eslint-disable-next-line no-console
      console.error(err);
    }
  });
});


