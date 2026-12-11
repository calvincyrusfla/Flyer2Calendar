// Starts the vision libraries once, on demand.
// OpenCV.js runs in a background Web Worker (cv-worker.js) so the page never freezes;
// Tesseract.js runs in its own worker. The user's images never leave the device:
// only the libraries and the English OCR model are downloaded, and Tesseract caches
// its model in IndexedDB so the second visit loads fast.

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded) return resolve();
    const s = existing || document.createElement('script');
    s.src = src;
    s.async = true;
    s.addEventListener('load', () => { s.dataset.loaded = '1'; resolve(); });
    s.addEventListener('error', () => reject(new Error(`Could not load ${src}`)));
    if (!existing) document.head.appendChild(s);
  });
}

let worker = null;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./cv-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => {
      const { id, ok, result, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve(result); else p.reject(new Error(error));
    };
    worker.onerror = e => {
      const err = new Error(e.message || 'The vision worker stopped unexpectedly.');
      for (const p of pending.values()) p.reject(err);
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

function call(type, imageData) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const w = getWorker();
    if (imageData) w.postMessage({ id, type, imageData }, [imageData.data.buffer]);
    else w.postMessage({ id, type });
  });
}

let warm = null;
// Downloads and starts OpenCV.js in the worker (safe to call many times).
export function loadOpenCV() {
  if (!warm) {
    warm = call('warmup');
    warm.catch(() => { warm = null; });
  }
  return warm;
}

// Runs edges -> contours -> warp -> threshold in the worker. Takes ownership of imageData.
export async function runVision(imageData) {
  await loadOpenCV();
  return call('process', imageData);
}

export async function loadTesseract() {
  if (!window.Tesseract) await loadScript(TESSERACT_URL);
  return window.Tesseract;
}
