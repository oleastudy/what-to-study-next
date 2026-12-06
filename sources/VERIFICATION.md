# Source verification

Checked on 2026-12-06 against the Census Bureau PDFs listed in `manifest.json`. Run `scripts/fetch-sources.sh` to download them into `sources/cache/` (not committed) and confirm their SHA-256 sums.

Page numbers are physical PDF page indexes (1-based). For the slide deck, the printed slide number equals the PDF page. Quotes are verbatim `pdftotext -layout` output with whitespace normalised.

## What is and is not Bureau material

- The two block-group income figures (block groups 1 and 5) come from a **hypothetical** example. The Bureau says so explicitly ("our hypothetical block group", "In this hypothetical example"). They are not real places.
- The median ages (US 39.2, New York 40.1) are 2024 ACS 1-year figures presented by the Bureau as a real example.
- The briefing goal, exercises and learners in this demo are authored for this example. They are not Bureau material, and the Bureau has not reviewed or endorsed them.

## Passages

`scripts/fetch-sources.sh` checks every passage. It extracts the stated PDF page with `pdftotext -layout`, normalises whitespace, and requires the **entire** quote to appear on that page. All 18 passages pass. The per-passage commands below were the first lookups used to find each passage. They match only the opening words of each quote.

- `psg.intro-units` (doc.acs-intro-2025.transcript, PDF page 6)
  - Command: `pdftotext -layout -f 6 -l 6 2025-08-20-intro-to-acs-transcript.pdf - | tr -s ' \n' ' ' | grep -c "the margin of error provided by the Cens"`
  - Result: 1 match.
- `psg.intro-confidence` (doc.acs-intro-2025.transcript, PDF page 6)
  - Command: `pdftotext -layout -f 6 -l 6 2025-08-20-intro-to-acs-transcript.pdf - | tr -s ' \n' ' ' | grep -c "The Census Bureau uses a 90% confidence "`
  - Result: 1 match.
- `psg.moe-plusminus` (doc.acs-moe-2026.transcript, PDF page 7)
  - Command: `pdftotext -layout -f 7 -l 7 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "our MOEs are always displayed with a plu"`
  - Result: 1 match.
- `psg.slide-units` (doc.acs-moe-2026.slides, PDF page 8)
  - Command: `pdftotext -layout -f 8 -l 8 2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf - | tr -s ' \n' ' ' | grep -c "90% confidence level is the Census stand"`
  - Result: 1 match.
- `psg.bg1-hypothetical` (doc.acs-moe-2026.transcript, PDF page 7)
  - Command: `pdftotext -layout -f 7 -l 7 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "our hypothetical block group has a media"`
  - Result: 1 match.
- `psg.slide-bg1` (doc.acs-moe-2026.slides, PDF page 16)
  - Command: `pdftotext -layout -f 16 -l 16 2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf - | tr -s ' \n' ' ' | grep -c "Block Group 1 37,284 +/-20,922"`
  - Result: 1 match.
- `psg.slide-bg5` (doc.acs-moe-2026.slides, PDF page 16)
  - Command: `pdftotext -layout -f 16 -l 16 2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf - | tr -s ' \n' ' ' | grep -c "Block Group 5 76,850 +/-47,200"`
  - Result: 1 match.
- `psg.bg5-moe` (doc.acs-moe-2026.transcript, PDF page 8)
  - Command: `pdftotext -layout -f 8 -l 8 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "the seemingly highest median has an MOE "`
  - Result: 1 match.
- `psg.hypothetical-moes` (doc.acs-moe-2026.transcript, PDF page 8)
  - Command: `pdftotext -layout -f 8 -l 8 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "In this hypothetical example, the MOEs f"`
  - Result: 1 match.
- `psg.income-not-different` (doc.acs-moe-2026.transcript, PDF page 10)
  - Command: `pdftotext -layout -f 10 -l 10 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "The red “NO” in the statistically differ"`
  - Result: 1 match.
  - Which pair: the sentences before it on the same page say "we couldn't tell if the first block group estimate of about 37,284 was significantly different from the fifth block group estimate of 76,850".
- `psg.income-cannot-conclude` (doc.acs-moe-2026.transcript, PDF page 8)
  - Command: `pdftotext -layout -f 8 -l 8 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "Unless you take into account these MOEs,"`
  - Result: 1 match.
- `psg.age-ny-state` (doc.acs-moe-2026.transcript, PDF page 10)
  - Command: `pdftotext -layout -f 10 -l 10 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "median age of the total population of New York State"`
  - Result: 1 match.
- `psg.age-values` (doc.acs-moe-2026.transcript, PDF page 10)
  - Command: `pdftotext -layout -f 10 -l 10 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "This example uses 2024 ACS 1-year data. "`
  - Result: 1 match.
- `psg.age-moes` (doc.acs-moe-2026.transcript, PDF page 12)
  - Command: `pdftotext -layout -f 12 -l 12 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "For the U.S. MOE, 0.1 squared is 0.01. F"`
  - Result: 1 match.
- `psg.age-significant` (doc.acs-moe-2026.transcript, PDF page 12)
  - Command: `pdftotext -layout -f 12 -l 12 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "Since 4.02 is greater than 1, we can say"`
  - Result: 1 match.
- `psg.test-rule` (doc.acs-moe-2026.transcript, PDF page 12)
  - Command: `pdftotext -layout -f 12 -l 12 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "If the result of the formula is greater "`
  - Result: 1 match.
- `psg.critical-value` (doc.acs-moe-2026.transcript, PDF page 5)
  - Command: `pdftotext -layout -f 5 -l 5 2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf - | tr -s ' \n' ' ' | grep -c "to calculate the MOE at Census Bureau's "`
  - Result: 1 match.
- `psg.slide-rule` (doc.acs-moe-2026.slides, PDF page 24)
  - Command: `pdftotext -layout -f 24 -l 24 2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf - | tr -s ' \n' ' ' | grep -c "If the result is greater than 1.0, then "`
  - Result: 1 match.

## Notes on anchors and wording

- The 2025 intro transcript passage on matching MOE units to the estimate is on PDF page 6.
- The two worked conclusions are on different pages of the 2026 transcript. The income result for the block groups is on PDF page 10, with the method point that MOEs must be tested on page 8. The age figures are on page 10, and the age result and its MOEs are on page 12.
- The Bureau says the block groups are "not statistically different". It does **not** say that this proves the medians are equal; no such caveat appears in either transcript (searched for "prove", "no difference", "equal"). The "cannot claim they are equal" sentence in `concl.income` is this example's own briefing text. It is kept in a separate `briefing` field from the Bureau's finding.
- The Bureau's stated test: take the difference of the estimates, divide by the square root of the sum of squared MOEs, and compare to 1.0 (greater than 1.0 means different at 90 percent). For the age example this is about 4.02. The critical value 1.645 is stated for converting standard errors to 90 percent MOEs. These are recorded, not derived here.
- The age example compares the US with "the total population of New York State" (2026 transcript, PDF page 10). Later sentences shorten this to "New York". The manifest and exercises use "New York State" throughout.
- The MOE confidence level (90 percent) is stated in both webinars; the units statement is on page 6 of the 2025 transcript and slide 8 of the 2026 deck.

## Reuse

See `reuse` in `manifest.json`. No explicit copyright statement was found on the policy pages checked; the PDFs are linked, not bundled.
