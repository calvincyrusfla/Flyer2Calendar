// TECHNIQUE 4 — Pixel arithmetic, adaptive thresholding and masks (Group A, Labs 01 and 02)
// Club flyers are often light or neon text on a dark background, with gradients,
// photos and glare. OCR wants dark text on a plain white page, so this step:
//   1. converts to grayscale and enlarges small images,
//   2. inverts dark flyers (pixel arithmetic: 255 - value) so text becomes dark,
//   3. applies an adaptive (local) threshold, which handles uneven lighting
//      that a single global threshold cannot.

export function cleanForOcr(cv, srcRgba) {
  const gray = new cv.Mat();
  cv.cvtColor(srcRgba, gray, cv.COLOR_RGBA2GRAY);

  let scale = 1;
  if (gray.cols < 1400) {
    scale = Math.min(3, 1400 / gray.cols);
    cv.resize(gray, gray, new cv.Size(0, 0), scale, scale, cv.INTER_CUBIC);
  }

  const mean = cv.mean(gray)[0];
  const inverted = mean < 110;
  if (inverted) cv.bitwise_not(gray, gray);

  cv.medianBlur(gray, gray, 3);

  // The neighbourhood must be wider than the thickest letter stroke, or bold
  // headline text comes out hollow (an "8" turns into a "3"). About 1/12 of the
  // page width keeps bold flyer type solid; found by testing on the sample flyer.
  let block = Math.max(15, Math.round(gray.cols / 12));
  if (block % 2 === 0) block += 1;
  const clean = new cv.Mat();
  cv.adaptiveThreshold(gray, clean, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, block, 10);

  // Also keep the opposite polarity, for flyers where the brightness test guessed wrong
  // (light text on a light-coloured background). OCR tries it if the first read is weak.
  const cleanInverted = new cv.Mat();
  cv.bitwise_not(clean, cleanInverted);

  return { clean, cleanInverted, gray, inverted, scale }; // caller deletes the Mats
}
