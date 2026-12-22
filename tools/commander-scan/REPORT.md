# Commander Scan evaluation report

Status: 2026-12-22. **There is no go/no-go result yet**, because no unmarked phone
photos have been evaluated. The results below show that the tool works and what
OCR costs. They are not evidence of accuracy on real cards.

| Limit from [#583](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/583) | Result |
| --- | --- |
| At most 1% false confident suggestions | Open, needs phone photos |
| At least 80% of seats correct without correction | Open, needs phone photos |
| At most 10 seconds from photo to suggestions | Open, needs timing on an iPhone. The OCR part takes about 2.1 seconds for 12 cards |

## Synthetic matrix

32 drawn photos with 2–6 seats and up to 12 cards, run in the
[reference environment](README.md#reference-environment). Drawn cards have clean
text and simple shapes, so real photos will give worse results.

| Measure | Detected strips | Simple crops |
| --- | --- | --- |
| Correct card count | 30 of 32 | 30 of 32 |
| Correct grouping | 30 of 32 | 28 of 32 |
| Correct order, where readings allow a statement | 28 of 28 | 26 of 26 |
| Whole scan rejected for ambiguous pairs | 0 of 32 | 1 of 32 |
| False confident suggestions | 3 of 128 (2.3%) | 4 of 128 (3.1%) |
| Correct without manual correction | 119 of 123 (96.7%) | 71 of 123 (57.7%) |
| Unresolved seats | 6 of 128 | 54 of 128 |
| Photos needing a frame or pairing correction | 2 of 32 | 4 of 32 |
| Seats needing a deck choice | 4 of 123 | 52 of 123 |
| Titles read with similarity of at least 0.90 | 147 of 148 | 95 of 136 |

Drawn with DejaVu Serif instead of Liberation Serif, the detected strips give the
same counts. Simple crops drop to 69 of 123 correct seats.

Finding the exact title position is worth its complexity: simple crops lose more
than a third of the correct seats even on clean drawings.

All three false suggestions are the right deck at a wrong seat. They come from
two cases in which the detection dropped a card, see finding 1.

## OCR cost in the reference container

2 CPUs and 2 GB RAM on an Intel Xeon at 2.10 GHz. Strips are synthetic with
added noise. Names are read one after another within a scan.

| Load | Median | Maximum | CPU per scan | Memory of all OCR processes |
| --- | --- | --- | --- | --- |
| 2 cards | 0.3 s | 0.4 s | 0.3 s | 44 MiB |
| 6 cards | 1.0 s | 1.0 s | 1.0 s | 44 MiB |
| 12 cards | 2.1 s | 2.1 s | 2.0 s | 44 MiB |
| 2 scans of 12 cards at once | 2.1 s | 2.2 s | 2.0 s | 86 MiB |
| 4 scans at once | 4.4 s | 4.6 s | 2.1 s | 172 MiB |
| 8 scans at once | 9.5 s | 12.5 s | 2.4 s | 340 MiB |

- Starting a process takes about 8 ms. Loading the language data and reading one
  name takes about 160 to 210 ms.
- One OCR process uses up to 46 MiB. With two scans at once, about 1.9 GiB of the
  2 GB remain for the Spring Boot process, the operating system and file cache.
  The memory use of the application itself was not measured.
- Results vary between runs. Earlier runs reached 2.7 seconds with 2 scans at once
  and 16.9 seconds with 8.

## Findings

1. **A dropped card shifts all later seats without a warning.** If the upper edge
   of a card is covered, or the front name of a stack is not visible, the whole
   card or stack is missing from the result. The remaining cards still get
   confident suggestions, one seat too early. #586 should make the detected
   number of cards and seats hard to miss and warn about unusually wide gaps.
2. **The five-second OCR limit does not always apply.** It starts only after the
   image has been written. If Tesseract hangs without reading its input, the call
   blocks and the process stays alive. A process that reads its input but never
   answers is stopped after five seconds as intended. #585 needs one deadline
   for the whole scan that also covers writing.
3. **Hand-written German names are unreliable.** Two of the names in the original
   test roster were wrong. "Breya, Ätheriumgestalterin" is really "Breya,
   Ätheriumformerin", with a similarity of about 0.71 below the threshold of
   0.72. "Karn, Silbergolem" is "Karn, der Silbergolem". The roster is corrected.
   This supports taking names from Scryfall in #584.
4. **Ambiguous neighbours reject the whole scan.** When two adjacent cards could
   be a pair or two single decks, the prototype returns no seats at all. #585
   should return the readings and leave only the grouping open.
5. **Correcting on a phone is untested.** The prototype corrected frames on the
   PC only. That belongs to #586.

6. **Fixed here: names in stacks could lose their first letters.** The search for
   the edge of a shifted sleeve mistook upright strokes, for example in l, d or h,
   for that edge. "Vollgrimm die Phiolenwerferin" became "rimm die Phiolenwerferin".
   Whether it happened depended on the font: with DejaVu Serif the previous code got
   115 of 123 seats right, with Liberation Serif 119. The edge must now end a dark
   area wider than a letter stroke. A geometry test covers strokes and sleeves.
   This is the only change to the recognition of the original prototype.

## Matching thresholds for #584

No change is recommended yet. In the synthetic matrix 147 of 148 titles reached
0.90 and no other name in the roster reached 0.72. Only phone photos can show
whether 0.72, 0.90 and the 0.12 distance fit real readings. The generated report
contains the counts needed for that decision.

## Preliminary operating budget

For the reference target, to be confirmed with real title strips:

- at most 2 scans at once and at most 2 waiting, others get a clear "try again" answer
- at most 8 seconds for a whole scan, including waiting, then fall back to manual setup
- 100 MiB reserved for OCR processes
- 12 strips of 960 × 120 grayscale pixels, about 1.4 MB per request before compression

## Still to do

- About 40 unmarked iPhone photos with expected results, evaluated as described
  in the [README](README.md#evaluate-your-own-photos)
- Timing on the iPhone with `node run.mjs phone`
- Comparison with the limits, then a go or no-go recommendation. The PO decides.
