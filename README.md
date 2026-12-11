# Flyer2Calendar

**Snap a gig flyer, get the gig in your calendar.**

Live app: https://flyer2calendar.netlify.app
How it works and test results: https://flyer2calendar.netlify.app/how-it-works.html

## What it does

Flyer2Calendar is for working DJs and promoters who get gig flyers in their DMs, as screenshots and as printed handouts, and then type every booking into a calendar by hand. You upload or photograph a flyer (or point the webcam at it). The app:

1. finds the flyer in the photo and straightens it,
2. cleans up the text,
3. reads it with OCR,
4. picks out the date, start and end time, venue, address and lineup,
5. lets you correct anything, then downloads a calendar file (.ics) or opens Google Calendar, and saves the gig to a local history.

Everything runs in the browser. **Photos are never uploaded to any server.** The app only downloads its libraries and the English OCR model, and saved gigs stay in your browser's IndexedDB.

## Who it is for

A DJ playing several nights a week, juggling bookings from different promoters, who loses time copying flyer details and occasionally double-books or shows up at the wrong set time.

## Computer vision techniques

| # | Technique | Course group | Lab | File |
|---|-----------|--------------|-----|------|
| 1 | Filtering and edge detection (Gaussian blur, Canny) | A. Image fundamentals | Lab 08 | [`js/edges.js`](js/edges.js) |
| 2 | Contours, counting and shape measurement (largest convex 4-corner contour) | B. Shapes, geometry and motion | Lab 05 | [`js/contours.js`](js/contours.js) |
| 3 | Alignment: perspective transform | B. Shapes, geometry and motion | Lab 11 | [`js/warp.js`](js/warp.js) |
| 4 | Pixel arithmetic (inversion) and adaptive thresholding | A. Image fundamentals | Labs 01 and 02 | [`js/threshold.js`](js/threshold.js) |
| 5 | Text detection and recognition (OCR, Tesseract LSTM) | C. Deep learning | Lab 19 | [`js/ocr.js`](js/ocr.js) |

How the pieces connect: [`js/pipeline.js`](js/pipeline.js). The OpenCV steps (1–4) run in a background Web Worker, [`js/cv-worker.js`](js/cv-worker.js), so the page never freezes while OpenCV.js starts up. Turning text into event fields: [`js/parse.js`](js/parse.js). Calendar file: [`js/ics.js`](js/ics.js). Local history (IndexedDB): [`js/storage.js`](js/storage.js). Page wiring: [`js/app.js`](js/app.js). Evaluation page: [`how-it-works.html`](how-it-works.html) and [`js/evaluate.js`](js/evaluate.js).

## Evaluation

The test set is in [`test/`](test/): 20 flyer images in `test/images/` with the right answers in `test/ground-truth.json` (date, start time, venue, and where each image came from). The "How it works" page shows the scores, a confusion table (correct / wrong / not found for each field) and two failure cases with explanations. Press **Run on the test set** on that page to re-run the whole pipeline in your browser; download `results.json` and commit it to `test/results.json` to publish the numbers.

## Run it locally

It is a static site with no build step. Serve the folder with any web server, for example:

```
npx serve .
```

or `python3 -m http.server`, then open http://localhost:8000. (Opening `index.html` directly from disk will not work, because the JavaScript modules need a web server.)

## Deploy

Connected to Netlify: every push to `main` deploys automatically. No build command; the publish directory is the repository root (see `netlify.toml`).

## Credits

- [OpenCV.js](https://docs.opencv.org/4.10.0/) 4.10 (Apache 2.0)
- [Tesseract.js](https://github.com/naptha/tesseract.js) 5 and the [Tesseract English model](https://github.com/tesseract-ocr/tessdata) (Apache 2.0)
- Test flyers and the sample flyer are invented: the events, DJs and venues are fictional, rendered and photographed in simulation (angle, glare, blur, dim light) for this project.
- Built with help from Claude (Anthropic) as an AI coding assistant.
