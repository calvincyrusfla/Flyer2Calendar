// TECHNIQUE 1 — Filtering and edge detection (Group A, Lab 08)
// Grayscale -> Gaussian blur (removes paper texture and print noise) -> Canny edge detection.
// The edges are dilated slightly so the flyer's border forms one closed outline,
// which the contour step (contours.js) then looks for.

export function detectEdges(cv, srcRgba) {
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  cv.cvtColor(srcRgba, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);

  // Canny thresholds adapt to the photo's overall brightness, so dim club
  // lighting and bright daylight both produce a usable outline.
  const mean = cv.mean(blurred)[0];
  const low = Math.max(30, 0.66 * mean);
  const high = Math.min(250, Math.max(low + 40, 1.33 * mean));
  cv.Canny(blurred, edges, low, high);

  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  cv.dilate(edges, edges, kernel);

  gray.delete(); blurred.delete(); kernel.delete();
  return edges; // caller deletes
}
