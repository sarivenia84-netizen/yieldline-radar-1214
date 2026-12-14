You are continuing work on the Yieldline Desk entry in this repository (a make.fun token-radar-01 entry). The build already works. Your job now is a measured improvement pass, using the edit_file/replace tools (not full rewrites):

1. Run: MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json — confirm it prints success.
2. Read README.md and lib/model.ts.
3. Improve README.md: sharpen the differentiation paragraph (paper-ledger design, substituted-formula detail view, cost-and-duration farm plans) and document the screenshot files. Use at least 2 separate edit/replace calls on README.md.
4. Improve lib/model.ts: refine the farm-step template text for one category so each step states cost and duration more precisely, and bump MODEL_VERSION to 'yieldline-v1.1' in BOTH lib/model.ts and dashboard/app.js (if app.js shows the version). Use at least 2 separate edit/replace calls on lib/model.ts.
5. Re-run the build from step 1; fix any error.
6. Verify out/board.json still has 150 rows covering all 40 watchlist slugs with ranks 1..150 and non-increasing implied_value_usd.

Print a short summary of the edits made.
