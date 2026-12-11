// Runs the OpenCV part of the pipeline in a background Web Worker.
// OpenCV.js is a large WebAssembly library; starting it and processing a 2000-pixel
// photo on the page's main thread froze the buttons for several seconds. In a
// worker the page stays responsive. The photo is passed in as raw pixels and
// never leaves the device.

import { detectEdges } from './edges.js';
import { findFlyerQuad } from './contours.js';
import { warpToFlat } from './warp.js';
import { cleanForOcr } from './threshold.js';

const OPENCV_URLS = [
  'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js',
  'https://docs.opencv.org/4.10.0/opencv.js',
];
const DETECT_SIDE = 900; // smaller copy for finding the outline (faster, less noise)

let cvReady = null;
function ensureCv() {
  if (!cvReady) {
    cvReady = (async () => {
      let code = null;
      for (const url of OPENCV_URLS) {
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          code = await res.text();
          break;
        } catch (e) {
          console.warn(`OpenCV.js from ${url} failed: ${e.message}`);
        }
      }
      if (!code) throw new Error('Could not download OpenCV.js. Check your internet connection and try again.');
      (0, eval)(code); // defines self.cv in this worker
      if (self.cv instanceof Promise) self.cv = await self.cv;
      const started = Date.now();
      while (!(self.cv && self.cv.Mat)) {
        if (Date.now() - started > 60000) throw new Error('OpenCV.js took too long to start.');
        await new Promise(r => setTimeout(r, 50));
      }
      // The OpenCV module object has its own .then() method. Returning it from an
      // async function makes JavaScript treat it as a promise and wait on it forever,
      // so hand it back wrapped in a plain object.
      return { cv: self.cv };
    })();
    cvReady.catch(() => { cvReady = null; });
  }
  return cvReady;
}

function toImageData(cv, mat) {
  const rgba = new cv.Mat();
  if (mat.channels() === 1) cv.cvtColor(mat, rgba, cv.COLOR_GRAY2RGBA);
  else if (mat.channels() === 3) cv.cvtColor(mat, rgba, cv.COLOR_RGB2RGBA);
  else mat.copyTo(rgba);
  const out = new ImageData(new Uint8ClampedArray(rgba.data), rgba.cols, rgba.rows);
  rgba.delete();
  return out;
}

function runPipeline(cv, imageData) {
  const mats = [];
  const keep = m => { mats.push(m); return m; };
  try {
    const src = keep(cv.matFromImageData(imageData));
    const s = Math.min(1, DETECT_SIDE / Math.max(src.cols, src.rows));
    const small = keep(new cv.Mat());
    cv.resize(src, small, new cv.Size(Math.round(src.cols * s), Math.round(src.rows * s)), 0, 0, cv.INTER_AREA);

    // 1. Edges (edges.js) and 2. outline (contours.js)
    const edges = keep(detectEdges(cv, small));
    const quadSmall = findFlyerQuad(cv, edges);

    const preview = keep(small.clone());
    if (quadSmall) {
      const color = new cv.Scalar(0, 255, 120, 255);
      const thick = Math.max(3, Math.round(preview.cols / 150));
      for (let i = 0; i < 4; i++) {
        const a = quadSmall[i], b = quadSmall[(i + 1) % 4];
        cv.line(preview, new cv.Point(a.x, a.y), new cv.Point(b.x, b.y), color, thick, cv.LINE_AA);
        cv.circle(preview, new cv.Point(a.x, a.y), thick * 2, color, -1, cv.LINE_AA);
      }
    }

    // 3. Straighten (warp.js), on the full-resolution photo
    const flat = quadSmall
      ? keep(warpToFlat(cv, src, quadSmall.map(p => ({ x: p.x / s, y: p.y / s }))))
      : keep(src.clone());

    // 4. Clean up for OCR (threshold.js)
    const { clean, cleanInverted, gray, inverted } = cleanForOcr(cv, flat);
    keep(clean); keep(cleanInverted); keep(gray);

    return {
      foundBorder: !!quadSmall,
      inverted,
      images: {
        original: toImageData(cv, preview),
        edges: toImageData(cv, edges),
        flat: toImageData(cv, flat),
        clean: toImageData(cv, clean),
        cleanInverted: toImageData(cv, cleanInverted),
        gray: toImageData(cv, gray),
      },
    };
  } finally {
    for (const m of mats) { try { m.delete(); } catch (_) { /* already freed */ } }
  }
}

self.onmessage = async e => {
  const { id, type, imageData } = e.data;
  try {
    const { cv } = await ensureCv();
    if (type === 'warmup') { self.postMessage({ id, ok: true }); return; }
    const result = runPipeline(cv, imageData);
    const transfer = Object.values(result.images).map(im => im.data.buffer);
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err.message || String(err) });
  }
};
