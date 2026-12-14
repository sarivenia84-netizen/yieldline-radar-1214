# Yieldline Desk

**YIELDLINE — pre-token desk** is a deterministic token-launch radar presented as a broadsheet financial ledger. It scores the sealed DefiLlama snapshot, forces every watchlist protocol onto the board, and turns each result into an auditable valuation and a concrete 30-day field plan.

The runtime uses Node 22 and the standard library only. The dashboard is plain HTML, CSS and JavaScript: no packages, web fonts, APIs or other network access.

## Model

A protocol is considered pre-token when both `gecko_id` and `symbol` are `null`. Board selection starts with all 40 watchlist slugs, then adds pre-token protocols below the snapshot TVL floor in descending TVL order until the board has at least 150 rows. Duplicate slugs are removed before scoring.

For each selected protocol:

```text
growth    = change_7d is null ? 1 : clamp(1 + change_7d / 100 × 0.6, 0.5, 2.2)
freshness = listed_at is null ? 0.85 : 1 + 0.35 × exp(-age_days / 540)
chain     = 1 + 0.05 × min(chain_count, 6)
implied   = max(1, round(TVL × 0.22 × growth × freshness × chain))
```

Unknown listing dates use an `age_days` display value of 365 and the explicit 0.85 freshness factor. Scored rows are sorted by implied value descending, with slug as the deterministic tie-breaker; ranks are then assigned sequentially from 1 to N. The exported model version is `yieldline-v1.1`.

Every row also contains its multiplier breakdown and five category-and-chain-specific farm steps. Each step states a concrete USD or token cost and an explicit duration. These are bounded research templates, not promises of rewards or financial advice.

## Differentiation

Yieldline Desk pairs a **paper-ledger design**—cream stock, ink-black rules, serif headlines and monospaced figures—with evidence rather than visual theme alone. Its **substituted-formula detail view** inserts the selected protocol’s actual TVL, growth, freshness and chain multipliers into the valuation equation, while the value bridge connects observed TVL to implied value. **Cost-and-duration farm plans** then turn each score into a bounded field test: every numbered action has an explicit USD or token budget, a defined schedule and an exit review.

- **Combined exploration.** Search, category, chain chips and watchlist-only filtering compose with AND semantics. Arrow keys move through the current filtered selection.
- **Offline and reproducible.** `board.json` and `data.js` come from the same scored rows, and the dashboard consumes only `window.RADAR`.

## Run

From the repository root:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

`--input` accepts either a snapshot JSON file or a directory containing `snapshot.json`. Without the environment override, output defaults to `/output`; input defaults to `/input/snapshot.json`.

The generator writes:

- `out/board.json` — the ranked rows and complete model breakdowns;
- `out/data.js` — the compact `window.RADAR` browser payload;
- `out/dashboard/` — the complete static desk, copied recursively;
- `out/screenshots/` — copied when a repository `screenshots/` directory is present;
- `out/dossier.json` — written last through the vendored make.fun dossier helper.

Open `out/dashboard/index.html` after generation. It loads `out/data.js` through the relative `../data.js` path.

## Three screenshots

The repository’s `screenshots/` directory contains the three submission files, and the generator copies them unchanged to the matching paths under `out/screenshots/`:

1. **`screenshots/board.png`** — the full ranked ledger with the masthead, filter desk, stats strip and inline implied-value bars.
2. **`screenshots/detail.png`** — a selected protocol with its substituted formula, TVL-to-implied value bridge and numbered cost/time field plan.
3. **`screenshots/filtered.png`** — a combined search/category/chain or watchlist-filtered view demonstrating that the board, statistics and selection update together.

Capture them at a desktop viewport so the 60/40 board-and-detail composition is visible.

## Make.fun

Entered in [token-radar-01](https://make.fun/bounty/token-radar-01).

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sarivenia84-netizen/yieldline-radar-1214/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/sarivenia84-netizen/yieldline-radar-1214/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
