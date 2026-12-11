// "How it works" page: shows the saved test-set results (test/results.json) and can
// re-run the whole pipeline on the test set in the browser.
//
// test/ground-truth.json format (one entry per image in test/images/):
//   { "file": "flyer01.jpg", "date": "2026-12-18", "start": "22:00", "venue": "The Grove Room",
//     "source": "own photo of a printed flyer", "note": "optional: why it fails, for failure cases" }
//
// Scoring: date = month and day match (many flyers print no year); start = exact HH:MM;
// venue = same name ignoring case, spacing, punctuation and a leading "The".

import { processFlyer, loadImageFromUrl } from './pipeline.js';
import { venueMatches } from './parse.js';

const $ = id => document.getElementById(id);
const FIELDS = [
  { key: 'date', label: 'Date' },
  { key: 'start', label: 'Start time' },
  { key: 'venue', label: 'Venue' },
];
let lastResults = null;

function judge(field, expected, got) {
  if (!got) return 'missed';
  if (field === 'date') return expected && expected.slice(5) === got.slice(5) ? 'correct' : 'wrong';
  if (field === 'start') return expected === got ? 'correct' : 'wrong';
  if (field === 'venue') return venueMatches(expected, got) ? 'correct' : 'wrong';
  return 'wrong';
}

function pct(n, d) { return d ? Math.round((100 * n) / d) : 0; }
function esc(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }

function summarize(rows) {
  const summary = {};
  for (const f of FIELDS) {
    const scored = rows.filter(r => r.expected[f.key]);
    const c = { correct: 0, wrong: 0, missed: 0, total: scored.length };
    for (const r of scored) c[r.verdict[f.key]]++;
    summary[f.key] = c;
  }
  const all = rows.filter(r => FIELDS.every(f => !r.expected[f.key] || r.verdict[f.key] === 'correct')).length;
  summary.allCorrect = { correct: all, total: rows.length };
  return summary;
}

function render(results) {
  const { rows, summary, ranAt } = results;
  const meanMs = Math.round(rows.reduce((a, r) => a + (r.ms || 0), 0) / (rows.length || 1));
  $('results-summary').innerHTML = `Test set: <b>${rows.length} flyer images</b> with known right answers (see <code>test/ground-truth.json</code> for where each came from). Last run ${esc(new Date(ranAt).toLocaleString())}. Average time per flyer: ${(meanMs / 1000).toFixed(1)} s. Dates are scored on month and day.`;

  $('scores').innerHTML = FIELDS.map(f => {
    const c = summary[f.key];
    return `<div class="score"><b>${pct(c.correct, c.total)}%</b><span>${f.label} correct (${c.correct}/${c.total})</span></div>`;
  }).join('') + `<div class="score"><b>${pct(summary.allCorrect.correct, summary.allCorrect.total)}%</b><span>All fields correct (${summary.allCorrect.correct}/${summary.allCorrect.total})</span></div>`;

  $('confusion').innerHTML = `<thead><tr><th>Field</th><th>Correct</th><th>Wrong</th><th>Not found</th><th>Total</th></tr></thead><tbody>` +
    FIELDS.map(f => { const c = summary[f.key]; return `<tr><td>${f.label}</td><td class="ok">${c.correct}</td><td class="bad">${c.wrong}</td><td>${c.missed}</td><td>${c.total}</td></tr>`; }).join('') +
    '</tbody>';

  const mark = v => v === 'correct' ? '<span class="ok">✓</span>' : v === 'wrong' ? '<span class="bad">✗</span>' : '<span class="bad">—</span>';
  $('per-image').innerHTML = `<thead><tr><th>Image</th>${FIELDS.map(f => `<th>${f.label}: expected / got</th>`).join('')}<th>OCR conf.</th></tr></thead><tbody>` +
    rows.map(r => `<tr><td><a href="test/images/${encodeURIComponent(r.file)}" target="_blank" rel="noopener">${esc(r.file)}</a></td>` +
      FIELDS.map(f => `<td>${mark(r.verdict[f.key])} ${esc(r.expected[f.key] || '')} / ${esc(r.got[f.key] || '—')}</td>`).join('') +
      `<td>${r.ocrConfidence ?? ''}%</td></tr>`).join('') + '</tbody>';

  renderFailures(rows);
}

function renderFailures(rows) {
  const wrongCount = r => FIELDS.filter(f => r.expected[f.key] && r.verdict[f.key] !== 'correct').length;
  // Prefer images that have an explanation note, then the ones with the most errors.
  const failures = rows.filter(r => wrongCount(r) > 0)
    .sort((a, b) => (b.note ? 1 : 0) - (a.note ? 1 : 0) || wrongCount(b) - wrongCount(a))
    .slice(0, 2);
  if (!failures.length) { $('failures').innerHTML = '<p class="hint">No failures in the current run.</p>'; return; }
  $('failures').innerHTML = failures.map(r => {
    const errs = FIELDS.filter(f => r.expected[f.key] && r.verdict[f.key] !== 'correct')
      .map(f => `<li>${f.label}: expected <b>${esc(r.expected[f.key])}</b>, got <b>${esc(r.got[f.key] || 'nothing')}</b></li>`).join('');
    return `<div class="failure"><img src="test/images/${encodeURIComponent(r.file)}" alt="Test flyer ${esc(r.file)}">
      <h3>${esc(r.file)}</h3><ul>${errs}</ul>
      <p><b>Why:</b> ${esc(r.note || 'Add a "note" to this image in test/ground-truth.json explaining the failure.')}</p></div>`;
  }).join('');
}

async function loadSaved() {
  try {
    const res = await fetch('test/results.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('none');
    lastResults = await res.json();
    render(lastResults);
  } catch (_) {
    $('results-summary').textContent = 'No saved results yet. Run the evaluation below, download results.json, and commit it to test/results.json.';
    $('failures').innerHTML = '<p class="hint">Appears after the evaluation has been run.</p>';
  }
}

async function runEvaluation() {
  const btn = $('run-eval');
  btn.disabled = true;
  const status = $('eval-status');
  try {
    const res = await fetch('test/ground-truth.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('test/ground-truth.json not found');
    const truth = await res.json();
    const rows = [];
    for (let i = 0; i < truth.length; i++) {
      const t = truth[i];
      status.textContent = `Image ${i + 1} of ${truth.length}: ${t.file}…`;
      let got = {}, ocrConfidence = null, ms = 0, error = null;
      try {
        const img = await loadImageFromUrl(`test/images/${encodeURIComponent(t.file)}`);
        const out = await processFlyer(img);
        got = out.fields; ocrConfidence = out.ocr.confidence; ms = out.ms;
      } catch (e) { error = e.message; }
      const expected = { date: t.date || null, start: t.start || null, venue: t.venue || null };
      const verdict = {};
      for (const f of FIELDS) if (expected[f.key]) verdict[f.key] = judge(f.key, expected[f.key], got[f.key]);
      rows.push({
        file: t.file, source: t.source || '', note: t.note || '', expected,
        got: { date: got.date || null, start: got.start || null, venue: got.venue || null },
        verdict, ocrConfidence, ms, error,
      });
    }
    lastResults = { ranAt: new Date().toISOString(), rows, summary: summarize(rows) };
    render(lastResults);
    status.textContent = 'Done. Download results.json and commit it to test/results.json so this page shows it for everyone.';
    $('download-results').disabled = false;
  } catch (e) {
    status.textContent = `Could not run: ${e.message}`;
  } finally {
    btn.disabled = false;
  }
}

$('run-eval').addEventListener('click', runEvaluation);
$('download-results').addEventListener('click', () => {
  if (!lastResults) return;
  const blob = new Blob([JSON.stringify(lastResults, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'results.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

loadSaved();
