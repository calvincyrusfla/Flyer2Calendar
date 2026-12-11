// TECHNIQUE 5 — Text detection and recognition, OCR (Group C, Lab 19)
// Tesseract.js runs an LSTM text-recognition network compiled to WebAssembly,
// in a Web Worker, on the user's device. It reads the cleaned flyer first; if it
// is not confident, it also reads the inverted version, then the grayscale version
// with "sparse text" mode (better for scattered layouts), and keeps the best read.

import { loadTesseract } from './loaders.js';

let workerPromise = null;
let progressHandler = null;

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const Tesseract = await loadTesseract();
      return Tesseract.createWorker('eng', 1, {
        logger: m => { if (progressHandler) progressHandler(m); },
      });
    })();
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

async function recognize(worker, canvas, psm) {
  await worker.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: '1' });
  const { data } = await worker.recognize(canvas);
  return { text: data.text || '', confidence: data.confidence || 0, psm };
}

const weak = r => r.confidence < 60 || r.text.replace(/\s/g, '').length < 25;

export async function readText(cleanCanvas, grayCanvas, invertedCanvas, onProgress) {
  progressHandler = onProgress || null;
  try {
    const worker = await getWorker();
    const reads = [{ ...(await recognize(worker, cleanCanvas, 3)), source: 'cleaned' }]; // automatic layout
    if (weak(reads[0]) && invertedCanvas) {
      reads.push({ ...(await recognize(worker, invertedCanvas, 3)), source: 'cleaned, inverted' });
    }
    if (reads.every(weak)) {
      reads.push({ ...(await recognize(worker, grayCanvas, 11)), source: 'grayscale, sparse text' });
    }
    reads.sort((a, b) => b.confidence - a.confidence);
    const best = reads[0];
    best.alternateText = reads.slice(1).map(r => r.text).join('\n');
    return best;
  } finally {
    progressHandler = null;
  }
}
