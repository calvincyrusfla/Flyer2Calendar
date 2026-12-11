// Loads OpenCV.js and Tesseract.js once, on demand.
// Both run entirely in the browser (WebAssembly). The user's images never leave the device:
// only the libraries and the English OCR model are downloaded, and Tesseract caches its
// model in IndexedDB so the second visit loads fast.

// OpenCV.js sources, fastest first. jsDelivr is a global CDN; docs.opencv.org is the
// official copy but is often slow, so it is only a fallback.
const OPENCV_URLS = [
  'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js',
  'https://docs.opencv.org/4.10.0/opencv.js',
];
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

function loadScript(src, timeoutMs = 0) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded) return resolve();
    const s = existing || document.createElement('script');
    let timer = null;
    if (timeoutMs) timer = setTimeout(() => reject(new Error(`Timed out loading ${src}`)), timeoutMs);
    s.src = src;
    s.async = true;
    s.addEventListener('load', () => { clearTimeout(timer); s.dataset.loaded = '1'; resolve(); });
    s.addEventListener('error', () => { clearTimeout(timer); reject(new Error(`Could not load ${src}`)); });
    if (!existing) document.head.appendChild(s);
  });
}

let cvPromise = null;
export function loadOpenCV() {
  if (cvPromise) return cvPromise;
  cvPromise = (async () => {
    let lastError = null;
    for (const url of OPENCV_URLS) {
      try {
        await loadScript(url, 60000);
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        console.warn(e.message);
      }
    }
    if (lastError) throw new Error('Could not download OpenCV.js. Check your internet connection and try again.');
    // Some OpenCV.js builds expose cv as a Promise; others as a Module that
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
