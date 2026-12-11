// TECHNIQUE 2 — Contours and shape measurement (Group B, Lab 05)
// Finds the outlines in the edge map, measures their area, and keeps the largest
// convex four-cornered shape that covers at least 20% of the photo: the flyer.
// If no such shape exists (for example an Instagram screenshot with no border),
// it returns null and the whole image is used.

export function findFlyerQuad(cv, edges, minAreaFraction = 0.2) {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const imageArea = edges.rows * edges.cols;
  const candidates = [];
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    const area = cv.contourArea(c);
    if (area >= minAreaFraction * imageArea) candidates.push({ c, area });
    else c.delete();
  }
  candidates.sort((a, b) => b.area - a.area);

  let quad = null;
  for (const { c, area } of candidates) {
    if (!quad) {
      const perimeter = cv.arcLength(c, true);
      // Try a few simplification strengths: torn or curled flyers need more.
      for (const eps of [0.02, 0.03, 0.05]) {
        const approx = new cv.Mat();
        cv.approxPolyDP(c, approx, eps * perimeter, true);
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          quad = [];
          for (let j = 0; j < 4; j++) {
            quad.push({ x: approx.data32S[j * 2], y: approx.data32S[j * 2 + 1] });
          }
          quad.areaFraction = area / imageArea;
        }
        approx.delete();
        if (quad) break;
      }
    }
    c.delete();
  }
  contours.delete(); hierarchy.delete();
  return quad;
}
