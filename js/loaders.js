// Loads OpenCV.js and Tesseract.js once, on demand.
// Both run entirely in the browser (WebAssembly). The user's images never leave the device:
// only the libraries and the English OCR model are downloaded, and Tesseract caches its
// model in IndexedDB so the second visit loads fast.

const OPENCV_URL = 'https://docs.opencv.org/4.10.0/opencv.js';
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

let cvPromise = null;
export function loadOpenCV() {
  if (cvPromise) return cvPromise;
  cvPromise = (async () => {
    await loadScript(OPENCV_URL);
    // Newer OpenCV.js builds expose cv as a Promise; older ones as a Module that
    // finishes initialising a moment later. Poll until cv.Mat exists.
    if (window.cv instanceof Promise) window.cv = await window.cv;
    const started = Date.now();
    while (!(window.cv && window.cv.Mat)) {
      if (Date.now() - started > 60000) throw new Error('OpenCV.js took too long to start');
      await new Promise(r => setTimeout(r, 50));
    }
    return window.cv;
  })();
  cvPromise.catch(() => { cvPromise = null; });
  return cvPromise;
}

export async function loadTesseract() {
  if (!window.Tesseract) await loadScript(TESSERACT_URL);
  return window.Tesseract;
}
