// Main page: input (upload, camera, webcam, sample), runs the pipeline, shows the
// result in an editable form, and exports to .ics / Google Calendar / saved history.

import { processFlyer, loadImageFromFile, loadImageFromUrl, toCanvas } from './pipeline.js';
import { loadOpenCV } from './loaders.js';
import { downloadIcs, googleCalendarUrl } from './ics.js';
import { saveGig, listGigs, deleteGig } from './storage.js';

const $ = id => document.getElementById(id);
let current = null; // { thumbnail }
let stream = null;
let busy = false;

// Start downloading OpenCV in the background once the page is idle, so the first
// flyer is faster without making the buttons wait while the page opens.
const preload = () => loadOpenCV().catch(() => {});
if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 3000 }); else setTimeout(preload, 1500);

function setStatus(msg) { $('status').textContent = msg; }

function showProgress(p) {
  const wrap = $('progress-wrap');
  if (p == null) { wrap.hidden = true; return; }
  wrap.hidden = false;
  $('progress-bar').style.width = `${Math.round(p * 100)}%`;
}

function showWorking(msg) {
  $('stages-card').hidden = false;
  setStatus(msg);
  $('stages-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function run(source) {
  if (busy) { setStatus('Still working on the last flyer — one moment…'); return; }
  busy = true;
  $('stages-card').hidden = false;
  $('result-card').hidden = true;
  $('stages-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const result = await processFlyer(source, {
      stages: {
        original: $('stage-original'),
        edges: $('stage-edges'),
        flat: $('stage-flat'),
        clean: $('stage-clean'),
      },
      onStatus: setStatus,
      onOcrProgress: m => {
        if (m.status === 'recognizing text') showProgress(m.progress);
        else if (/loading|initializ/i.test(m.status)) setStatus(`Preparing OCR model… ${Math.round((m.progress || 0) * 100)}%`);
      },
    });
    showProgress(null);
    current = result;
    fillForm(result);
    const note = result.foundBorder ? 'Flyer outline found and straightened.' : 'No flyer border found, so the whole image was read (normal for screenshots).';
    setStatus(`${note} Done in ${(result.ms / 1000).toFixed(1)} s.`);
  } catch (err) {
    console.error(err);
    showProgress(null);
    setStatus(`Something went wrong: ${err.message} The first run downloads the vision libraries (about 10 MB), so it needs an internet connection.`);
  } finally {
    busy = false;
  }
}

function fillForm(result) {
  const f = result.fields;
  $('f-title').value = f.title || '';
  $('f-date').value = f.date || '';
  $('f-start').value = f.start || '';
  $('f-end').value = f.end || '';
  $('f-venue').value = f.venue || '';
  $('f-address').value = f.address || '';
  $('f-lineup').value = (f.lineup || []).join('\n');
  $('ocr-text').textContent = result.ocr.text.trim() || '(no text found)';
  $('ocr-conf').textContent = `(confidence ${result.ocr.confidence}%)`;
  $('form-msg').textContent = f.date ? '' : 'No date was found — please enter it.';
  $('result-card').hidden = false;
  updateGcal();
}

function readForm() {
  return {
    title: $('f-title').value.trim(),
    date: $('f-date').value,
    start: $('f-start').value || null,
    end: $('f-end').value || null,
    venue: $('f-venue').value.trim(),
    address: $('f-address').value.trim(),
    lineup: $('f-lineup').value.split('\n').map(s => s.trim()).filter(Boolean),
  };
}

function updateGcal() {
  const url = googleCalendarUrl(readForm());
  const a = $('gcal-btn');
  if (url) { a.href = url; a.removeAttribute('aria-disabled'); }
  else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
}

function needDate() {
  if ($('f-date').value) return false;
  $('form-msg').textContent = 'Add a date first.';
  $('f-date').focus();
  return true;
}

// ---- Inputs ----
$('file-input').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  showWorking('Opening your photo…');
  try { run(await loadImageFromFile(file)); } catch (err) { setStatus(err.message); }
});

$('sample-btn').addEventListener('click', async () => {
  showWorking('Loading the sample flyer…');
  try { run(await loadImageFromUrl('assets/sample-flyer.jpg')); } catch (err) { setStatus(err.message); }
});

$('webcam-btn').addEventListener('click', async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    const v = $('video');
    v.srcObject = stream;
    await v.play();
    $('webcam').hidden = false;
  } catch (err) {
    alert('Could not open the camera. Allow camera access, or use "Upload or take a photo" instead.');
  }
});

function stopWebcam() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  $('webcam').hidden = true;
}
$('stop-btn').addEventListener('click', stopWebcam);
$('snap-btn').addEventListener('click', () => {
  const frame = toCanvas($('video'));
  stopWebcam();
  run(frame);
});

// ---- Outputs ----
['f-title', 'f-date', 'f-start', 'f-end', 'f-venue', 'f-address', 'f-lineup'].forEach(id => $(id).addEventListener('input', updateGcal));

$('ics-btn').addEventListener('click', () => {
  if (needDate()) return;
  downloadIcs(readForm());
  $('form-msg').textContent = 'Calendar file downloaded — open it to add the gig.';
});

$('gcal-btn').addEventListener('click', e => { if (needDate()) e.preventDefault(); });

$('save-btn').addEventListener('click', async () => {
  if (needDate()) return;
  await saveGig({ ...readForm(), thumbnail: current ? current.thumbnail : null });
  $('form-msg').textContent = 'Saved to My gigs.';
  renderHistory();
});

async function renderHistory() {
  const list = $('history');
  let gigs = [];
  try { gigs = await listGigs(); } catch (_) { /* private mode may block IndexedDB */ }
  list.innerHTML = '';
  if (!gigs.length) { list.innerHTML = '<li class="empty">No saved gigs yet.</li>'; return; }
  for (const g of gigs) {
    const li = document.createElement('li');
    if (g.thumbnail) { const img = document.createElement('img'); img.src = g.thumbnail; img.alt = ''; li.appendChild(img); }
    const info = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = g.title || 'Gig';
    const meta = document.createElement('span');
    meta.textContent = [g.date, g.start, g.venue].filter(Boolean).join(' · ');
    info.append(strong, meta);
    const actions = document.createElement('div');
    actions.className = 'actions';
    const ics = document.createElement('button'); ics.className = 'btn small'; ics.textContent = '.ics';
    ics.onclick = () => downloadIcs(g);
    const del = document.createElement('button'); del.className = 'btn small ghost'; del.textContent = 'Delete';
    del.onclick = async () => { await deleteGig(g.id); renderHistory(); };
    actions.append(ics, del);
    li.append(info, actions);
    list.appendChild(li);
  }
}
renderHistory();
