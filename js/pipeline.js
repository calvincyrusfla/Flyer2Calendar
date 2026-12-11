// The full computer vision pipeline, from a photo to calendar fields.
// Used by the main app (app.js) and by the evaluation on the "How it works" page.
//
//   photo -> [edges.js] edge map -> [contours.js] flyer outline -> [warp.js] flat flyer
//         -> [threshold.js] clean black-on-white text -> [ocr.js] text -> [parse.js] event
//
// Steps 1-4 (OpenCV) run in a Web Worker (cv-worker.js); OCR runs in Tesseract's worker.

import { loadOpenCV, runVision } from './loaders.js';
import { readText } from './ocr.js';
import { parseFlyer } from './parse.js';

const MAX_SIDE = 2000; // full-resolution working size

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

function draw(imageData, canvas) {
  const c = canvas || document.createElement('canvas');
  c.width = imageData.width;
  c.height = imageData.height;
  c.getContext('2d').putImageData(imageData, 0, 0);
  return c;
}

function thumbnailOf(canvas, maxSide = 320) {
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const t = document.createElement('canvas');
  t.width = Math.round(canvas.width * s);
  t.height = Math.round(canvas.height * s);
  t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.7);
}

// stages: optional { original, edges, flat, clean } canvases to draw each step into.
export async function processFlyer(source, { stages = {}, onStatus = () => {}, onOcrProgress, ref } = {}) {
  onStatus('Loading the vision library (OpenCV.js, about 10 MB the first time)…');
  await loadOpenCV();
  const t0 = performance.now();

  const input = toCanvas(source);
  const imageData = input.getContext('2d').getImageData(0, 0, input.width, input.height);

  onStatus('Finding the edges, outline and straightening the flyer…');
  const vision = await runVision(imageData);
  const im = vision.images;
  draw(im.original, stages.original);
  draw(im.edges, stages.edges);
  const flatCanvas = draw(im.flat, stages.flat);
  const cleanCanvas = draw(im.clean, stages.clean);
  const invertedCanvas = draw(im.cleanInverted);
  const grayCanvas = draw(im.gray);

  onStatus('Reading the text (OCR)…');
  const ocr = await readText(cleanCanvas, grayCanvas, invertedCanvas, onOcrProgress);
  const fields = parseFlyer(ocr.text, ref);
  // If the chosen reading missed the date or time, try the other readings for those fields.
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
    foundBorder: vision.foundBorder,
    inverted: vision.inverted,
    ms,
    thumbnail: thumbnailOf(flatCanvas),
  };
}
