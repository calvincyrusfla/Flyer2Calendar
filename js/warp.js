// TECHNIQUE 3 — Alignment with a perspective transform (Group B, Lab 11)
// Takes the four corners found by contours.js and maps them onto a flat rectangle,
// so a flyer photographed at an angle on a bar or a wall becomes a straight,
// front-on page. Straight text lines are what the OCR model was trained on.

export function orderCorners(pts) {
  // top-left has the smallest x+y, bottom-right the largest;
  // top-right has the smallest y-x, bottom-left the largest.
  const bySum = [...pts].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  const byDiff = [...pts].sort((a, b) => (a.y - a.x) - (b.y - b.x));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]]; // tl, tr, br, bl
}

export function warpToFlat(cv, srcRgba, quad) {
  const [tl, tr, br, bl] = orderCorners(quad);
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const width = Math.max(1, Math.round(Math.max(dist(tl, tr), dist(bl, br))));
  const height = Math.max(1, Math.round(Math.max(dist(tl, bl), dist(tr, br))));

  const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]);
  const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width - 1, 0, width - 1, height - 1, 0, height - 1]);
  const M = cv.getPerspectiveTransform(srcPts, dstPts);
  const flat = new cv.Mat();
  cv.warpPerspective(srcRgba, flat, M, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());

  srcPts.delete(); dstPts.delete(); M.delete();
  return flat; // caller deletes
}
