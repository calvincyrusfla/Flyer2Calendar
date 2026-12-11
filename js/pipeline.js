// The full computer vision pipeline, from a photo to calendar fields.
// Used by the main app (app.js) and by the evaluation on the "How it works" page.
//
//   photo -> [edges.js] edge map -> [contours.js] flyer outline -> [warp.js] flat flyer
//         -> [threshold.js] clean black-on-white text -> [ocr.js] text -> [parse.js] event

import { loadOpenCV } from './loaders.js';
import { detectEdges } from './edges.js';
import { findFlyerQuad } from './contours.js';
import { warpToFlat } from './warp.js';
import { cleanForOcr } from './threshold.js';
import { readText } from './ocr.js';
import { parseFlyer } from './parse.js';

const MAX_SIDE = 2000;   // full-resolution working size
const DETECT_SIDE = 900; // smaller copy for finding the outline (faster, less noise)

// Draws any image source onto a canvas no larger than maxSide.
export function toCanvas(source, maxSide = MAX_SIDE) {
  const w = source.naturalWidth || source.videoWidth || source.width;
  const h = source.naturalHeight || source.videoHeight || source.height;
  const s = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be opened as an image.')); };
    img.src = url;
  });
}

export function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${url}`));
    img.src = url;
  });
}

// stages: optional { original, edges, flat, clean } canvases to draw each step into.
export async function processFlyer(source, { stages = {}, onStatus = () => {}, onOcrProgress, ref } = {}) {
  onStatus('Loading the vision library (OpenCV.js, about 10 MB the first time)…');
  const cv = await loadOpenCV();
  const t0 = performance.now();
  const inputCanvas = toCanvas(source);
  const mats = [];
  const keep = m => { mats.push(m); return m; };
  try {
    onStatus('Finding the flyer edges…');
    const src = keep(cv.imread(inputCanvas));
    const s = Math.min(1, DETECT_SIDE / Math.max(src.cols, src.rows));
    const small = keep(new cv.Mat());
    cv.resize(src, small, new cv.Size(Math.round(src.cols * s), Math.round(src.rows * s)), 0, 0, cv.INTER_AREA);

    const edges = keep(detectEdges(cv, small));
    if (stages.edges) cv.imshow(stages.edges, edges);

    onStatus('Measuring outlines…');
    const quadSmall = findFlyerQuad(cv, edges);
    if (stages.original) {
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
      cv.imshow(stages.original, preview);
    }

    onStatus(quadSmall ? 'Straightening the flyer…' : 'No border found, using the whole image…');
    let flat;
    if (quadSmall) {
      const quad = quadSmall.map(p => ({ x: p.x / s, y: p.y / s }));
      flat = keep(warpToFlat(cv, src, quad));
    } else {
      flat = keep(src.clone());
    }
    if (stages.flat) cv.imshow(stages.flat, flat);

    onStatus('Cleaning up the text…');
    const { clean, cleanInverted, gray, inverted } = cleanForOcr(cv, flat);
    keep(clean); keep(cleanInverted); keep(gray);
    const cleanCanvas = stages.clean || document.createElement('canvas');
    cv.imshow(cleanCanvas, clean);
    const grayCanvas = document.createElement('canvas');
    cv.imshow(grayCanvas, gray);
    const invertedCanvas = document.createElement('canvas');
    cv.imshow(invertedCanvas, cleanInverted);

    const flatThumb = document.createElement('canvas');
    {
      const tmp = document.createElement('canvas');
      cv.imshow(tmp, flat);
      const ts = Math.min(1, 320 / Math.max(tmp.width, tmp.height));
      flatThumb.width = Math.round(tmp.width * ts);
      flatThumb.height = Math.round(tmp.height * ts);
      flatThumb.getContext('2d').drawImage(tmp, 0, 0, flatThumb.width, flatThumb.height);
    }

    onStatus('Reading the text (OCR)…');
    const ocr = await readText(cleanCanvas, grayCanvas, invertedCanvas, onOcrProgress);
    let fields = parseFlyer(ocr.text, ref);
    // If the chosen reading missed the date or time, try the other reading for those fields.
    if (ocr.alternateText && (!fields.date || !fields.start)) {
      const alt = parseFlyer(ocr.alternateText, ref);
      for (const k of ['date', 'start', 'end', 'venue', 'address']) if (!fields[k] && alt[k]) fields[k] = alt[k];
      if (!fields.title && alt.title) fields.title = alt.title;
      if (!fields.lineup.length && alt.lineup.length) fields.lineup = alt.lineup;
    }

    const ms = Math.round(performance.now() - t0);
    onStatus(`Done in ${(ms / 1000).toFixed(1)} s`);
    return {
      fields,
      ocr: { text: ocr.text, confidence: Math.round(ocr.confidence), source: ocr.source },
      foundBorder: !!quadSmall,
      inverted,
      ms,
      thumbnail: flatThumb.toDataURL('image/jpeg', 0.7),
    };
  } finally {
    for (const m of mats) { try { m.delete(); } catch (_) { /* already freed */ } }
  }
}
