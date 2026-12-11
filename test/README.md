# Test set

- `images/` — 20 flyer images (`flyer01.jpg` … `flyer20.jpg`).
- `ground-truth.json` — the right answer for each image: `date` (YYYY-MM-DD), `start` (24-hour HH:MM), `venue`, plus `source` (where the image came from) and an optional `note` explaining a failure.
- `results.json` — the latest scores, produced by **Run on the test set** on the How it works page. Commit it here to publish the numbers.

The 20 images are invented flyers (fictional events, DJs and venues) rendered and then "photographed" in simulation under realistic conditions: flyers on a table or wall at an angle, Instagram-style screenshots, flat scans, glare, dim light, motion blur, a busy background and a steep angle.

To add your own real flyers: put the photo in `images/`, add an entry to `ground-truth.json`, and re-run the evaluation. Only use flyers you have permission to publish.

Scoring: date counts as correct when the month and day match (many flyers print no year); start time must match exactly; venue matches ignoring case, spacing, punctuation and a leading "The".
