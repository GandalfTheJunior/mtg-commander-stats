# Commander Scan evaluation tool

Evaluates the Commander Scan prototype for [#583](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/583):
find a row of cards in a photo, read the names with Tesseract and suggest a deck
for each starting seat. Results so far are in [REPORT.md](REPORT.md).

**This is not production code.** The application does not build, ship or call
anything in this folder. The local server uses an editable test roster, has no
accounts and listens only on this computer.

## Setup

You need JDK 25, Node.js 24 and Tesseract 5 on `PATH`. On Debian or Ubuntu
install `tesseract-ocr`, on macOS `brew install tesseract`, on Windows the
[UB Mannheim installer](https://github.com/UB-Mannheim/tesseract/wiki).

Run all commands in `tools/commander-scan`.

```bash
node run.mjs setup
```

| Command | What it does |
| --- | --- |
| `node run.mjs setup` | Downloads the pinned English and German language data and verifies checksums |
| `node run.mjs test` | Matching, card geometry and scoring checks. Needs neither Tesseract nor a browser |
| `node run.mjs ocr-test` | Real OCR on synthetic text |
| `node run.mjs browser-test` | Manual harness and full synthetic matrix in Chromium. Uses Playwright from `frontend/node_modules`. Set `CHROMIUM` to use another browser binary |
| `node run.mjs serve` | Starts the harness at <http://127.0.0.1:8765/> |
| `node run.mjs phone` | Starts the timing page for a phone in the same network |
| `node run.mjs bench` | Measures OCR in a container with 2 CPUs and 2 GB RAM. Needs Docker |

## Evaluate your own photos

1. Create the folder `local/` here with a subfolder `photos/`. Git ignores `local/`.
2. Add unmarked JPEG or PNG photos. Export HEIC photos as JPEG first, because
   most desktop browsers cannot read HEIC.
3. Write `local/cases.json` as described below. Describe what is really on the
   table, not what the scanner reports.
4. Run `node run.mjs serve` and open <http://127.0.0.1:8765/evaluate.html>.
5. Choose **Ordner auswerten** and select `local/`. Photos stay in the browser.
   Only title strips go to the server on the same computer.
6. Save both downloads. `report.md` holds only totals and can be published.
   `private-results.json` contains names and OCR text and belongs in `local/`.

```json
{
  "version": 1,
  "rosters": {
    "friday": [
      {"player": "Ada", "deck": "Goblins", "commanders": ["Krenko, Mob Boss"], "german": ["Krenko der Boss"]},
      {"player": "Dara", "deck": "Duo", "commanders": ["Tymna the Weaver", "Thrasios, Triton Hero"]}
    ]
  },
  "cases": [
    {
      "id": "photo-01",
      "kind": "phone",
      "image": "photos/photo-01.jpg",
      "device": "iPhone 15, iOS 26",
      "roster": "friday",
      "conditions": ["2 seats", "glare", "stacked partners"],
      "seats": [
        {"grouping": "single", "titles": ["Krenko der Boss"], "deck": "Ada | Goblins"},
        {"grouping": "stacked", "titles": ["Tymna the Weaver", "Thrasios, Triton Hero"], "deck": "Dara | Duo"}
      ]
    }
  ]
}
```

- `rosters`: every eligible deck of the group, not only the decks on the photo.
  `german` is optional. Use the printed names. Scryfall shows them for German printings.
- `kind`: `phone` for unmarked phone photos, `screenshot` for annotated or
  edited images. Only `phone` counts toward the limits.
- `seats`: from left to right, starting player first.
- `grouping`: `single`, `adjacent` or `stacked`. List a stack from the rear card to the front card.
- `titles`: exactly as printed. Use `null` when a person cannot read the name on the photo.
- `deck`: `"Player | Deck"`, or `null` when the seat must stay open, for example
  for an unknown card or two possible owners.
- `conditions`: tags for grouping. The report shows only the tags listed as
  `CONDITIONS` in [score.js](web/score.js). It leaves out all others and states how many.
- `device`: optional. The report shows model and system version, for example
  `iPhone 15 Pro, iOS 26.1` or `Android phone, Android 16`. Any other text appears as `other`.

A useful set of about 40 photos covers 2–6 players, up to 12 cards, both
languages, shadow, glare, uneven spacing, skew, hidden names, other rectangular
objects, stacked and adjacent pairs, several pairs and shared Commanders.

## How results are counted

The evaluation takes the first automatic result, before any manual correction.

- **False confident:** a direct or by-exclusion suggestion that differs from the
  expected deck of that seat, including suggestions for seats that must stay
  open. A right deck at a wrong seat counts too and is also listed separately.
- **Correct without correction:** position, number of cards and deck are right.
  The base is all seats with one expected deck.
- **Corrections:** the minimum a person would need, calculated from the result.
  It is not an observation of real use.
- **Order:** right only when the card count is right and every title is readable and
  resembles one of the expected titles. Otherwise it stays open and is not counted,
  unless the readable titles already show a wrong order.
- **Simple crops:** the same detected cards, but with an upright rectangle at the
  usual title position. No perspective correction and no search for the text.
  Their time is not measured, because they reuse the loaded photo and detected cards.
- **Title similarity:** the comparison the matcher uses, from 0 to 1.

## Measure the time from photo to suggestions

The [agreed limit](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/583)
is 10 seconds per photo. The prototype has no complete path on the phone, so the
total is put together from three parts:

1. **On the phone, measured:** run `node run.mjs phone`, open the printed address
   in Safari and choose the photos. The server offers five fixed files and
   accepts no uploads, so the photos stay on the phone. Use it only in a trusted
   network and allow the port in the computer's firewall if asked.
2. **Upload, estimated:** 12 uncompressed strips are about 1.4 MB. That is about
   2.2 seconds at 5 Mbit/s.
3. **OCR, measured:** `node run.mjs bench`.

## Reference environment

The synthetic results depend on fonts, browser and OCR version. The report names
all three. The numbers in [REPORT.md](REPORT.md) come from:

| Part | Version |
| --- | --- |
| System | Ubuntu 24.04.5, x86-64 |
| Browser | Chrome for Testing 159.0.8154.112, headless |
| OCR | Tesseract 5.3.4 (`tesseract-ocr` 5.3.4-1build5) with tessdata_fast 4.1.0 |
| Font of the drawn cards | Liberation Serif Bold (`fonts-liberation` 2.1.5-3) |

Without Liberation Serif the drawing falls back to Times New Roman, Georgia and
then the system serif font. The tests should still pass, but counts can differ slightly.

## Contents and licenses

| Part | Version | License | Delivery |
| --- | --- | --- | --- |
| `src/`, `web/`, `web-phone/`, `test/`, `bench/` | this repository | repository license | committed |
| Tesseract | 5.x, measured with 5.3.4 | Apache-2.0 | installed separately |
| `eng` and `deu` from [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) | 4.1.0 | Apache-2.0 | downloaded by `setup`, not committed |
| JDK, Node.js, Docker, Playwright | see Setup | their own licenses | installed separately |

Anyone who later ships Tesseract or its language data must include the
Apache-2.0 license text and existing notices.

The recognition package `cardrecognition` uses only the JDK and starts Tesseract
as a separate process for each title. The phone-to-PC bridge of the original
prototype was left out, because no measurement needs it.
