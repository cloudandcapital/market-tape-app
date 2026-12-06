# Industry Benchmarks Maintenance Guide

## Architecture: two data layers, not one

Market Tape separates its external data into two distinct layers:

| Layer | File | Cadence | Who updates |
|-------|------|---------|-------------|
| **Valuation baskets** | `lib/liveMultiples.ts` | Yahoo request every 30 min; archived quarterly values reviewed separately | Automatic fetch, manual fallback review |
| **Static benchmarks** | `lib/industryBenchmarks.ts` | Monthly / quarterly / semi-annual | You, manually |

**Valuation caveat:** Cloud valuation multiples (Public Cloud, SaaS, AI Infrastructure NTM P/S) are attempted from Yahoo Finance stock baskets every 30 minutes. If a basket is unavailable, the current multiple is suppressed. The archived April 24, 2026 quarterly values require manual review and must not be described as live.

**What stays in the static layer:** Supply chain data, construction statistics, qualitative trends — things that update with research reports and earnings calls, not with daily stock prices.

---

## Valuation baskets (lib/liveMultiples.ts)

These three baskets attempt approximate NTM P/S automatically. Check source and `dataAsOf` per basket in `/api/live-multiples`; request time is not the valuation data date. Archived fallback values need manual quarterly review.

| Basket | Tickers | Source |
|--------|---------|--------|
| Public Cloud | AMZN, MSFT, GOOGL, ORCL | Yahoo Finance |
| SaaS Average | CRM, NOW, SNOW, DDOG, ZS, HUBS, WDAY, VEEV | Yahoo Finance |
| AI Infrastructure | NVDA, AVGO, AMD, MU, MRVL, CBRS | Yahoo Finance |

Method: `TTM P/S ÷ (1 + trailing revenue growth)` = approx NTM P/S. Equal-weighted median per basket.
Labeled `~` on the dashboard to communicate approximation.

If Yahoo Finance is unavailable, the affected basket displays `Unavailable`. Archived Q1 2026 fallback values and their April 24 date remain in `lib/liveMultiples.ts` as provenance only; they are not shown as fresh values. The pre-deploy checker flags their overdue review.

If basket composition changes (ticker renamed, delisted, better proxy found), update the `BASKETS` constant in `lib/liveMultiples.ts`.

---

## Static benchmarks (lib/industryBenchmarks.ts)

Five entries remain that require manual monthly, quarterly, or semi-annual review:

| Benchmark | Current Value | Source | Review Cadence |
|-----------|---------------|--------|---------------|
| `gpuSupplyStatus` | H100 $2.99–$12.29 / H200 $3.99–$10.85 / B200 $5.99–$16.11 per GPU-hour; selected provider rates, excluding marketplace medians | Thunder Compute December 2026 comparisons; checked December 6; next review January 6, 2027 | Monthly |
| `dataCenterConstructionYoY` | Absorption +11.7% / construction +24.8% YoY · vacancy 1.4% | CBRE H1 2026 | Semi-annual |
| `saas2021PeakMultiple` | 20x+ | Bessemer Cloud Index (historical) | Semi-annual |
| `hyperscalerCapexTrend` | Expanding | Meta Q3 2026 plus current Amazon, Microsoft, Alphabet, and Oracle disclosures | Quarterly |
| `nvidiaDcRevenue` | $107.6B Q3 FY2027 Data Center; Q4 total-revenue guidance $130B ±3% | NVIDIA November 17, 2026 financial results; reviewed November 29; next review February 27, 2027 | Quarterly |

### Where to find updated values

**NVIDIA Data Center revenue** — Use the [Q3 FY2027 release](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027/) for the quarter ended October 25, 2026: $107.6B Data Center revenue and $115.8B total revenue. Keep Q4 total-revenue guidance ($130B ±3%) separate from reported actuals. Q4 includes an additional week and the outlook assumes no Data Center compute revenue from China. The February 27 review date is 90 days after the November 29 source review, not a scheduled earnings announcement. Add exact period/value/source assertions when refreshing this entry.

**GPU supply status** — Use NVIDIA earnings disclosures for supply commentary and a dated, transparent cloud-market survey for rental availability and pricing. Keep rental prices separate from hardware procurement and do not publish backlog or lead-time estimates unless the linked source states them directly. Review pricing and availability monthly, and refresh NVIDIA-specific commentary after each NVIDIA earnings call.

The December 6 review uses selected provider endpoints from Thunder Compute’s December tables. Marketplace medians are excluded from the displayed ranges; the H100 table separately lists a $2.29 Vast.ai median. H200’s Google Cloud endpoint is reservation-only, and B200’s is an on-demand-equivalent rate for reservation, Spot, or Flex-start. Regional prices can fall outside the selected endpoints. Keep these qualifications with the values and retain NVIDIA earnings in their separate benchmark.

**DC supply/demand** — CBRE North America Data Center Trends (published semi-annually). Also: JLL Data Center Outlook, CBRE Data Center Trends. The key metrics: absorption (demand) and construction pipeline, both in MW. Update twice a year after CBRE publishes.

**Hyperscaler CapEx trend** — Amazon, Microsoft, Alphabet, Meta, and Oracle earnings calls (quarterly), plus material regional infrastructure commitments. Use company investor-relations releases or transcripts. Distinguish delivery timing and accounting classification from investment direction. Current disclosures: Amazon approximately $220B of 2026 cash capex; Microsoft approximately $170B for calendar 2026 after third-party capacity deliveries shifted later, with FY2027 Q2 expected above $50B; Alphabet $195–205B; Meta $135–145B after its October 21 Q3 update narrowed the prior $130–145B range. Oracle Q1 FY2027 reported $7.4B cloud-infrastructure revenue and $664B RPO; neither is an individual compute-deal value. Next quarterly review: February 6, 2027.

**SaaS 2021 peak multiple** — Historical reference. Bessemer’s State of the Cloud 2021 supports the 20x+ framing. The BVP Cloud Index displayed a 7.4x average revenue multiple when checked November 8, 2026, but its cohort and methodology differ from Market Tape’s live Yahoo Finance SaaS basket; never use it to backfill an unavailable live basket. Review semi-annually to confirm the framing and source presentation.

---

## How to update a benchmark

1. Find the new value from the source above
2. Open `lib/industryBenchmarks.ts`
3. Update: `value`, `numeric`, `source`, `sourceUrl`, `lastUpdated`, `nextReviewDue`
   - Set `nextReviewDue` based on cadence: monthly = one calendar month after review, quarterly = +90 days, semi-annual = +180 days
4. Run `npm run check-benchmarks` — confirm the entry turns 🟢 green
5. Commit with a claim-specific message, for example: `Update GPU supply benchmark after NVIDIA earnings`
6. Push and deploy

---

## Freshness checker

```bash
npm run check-benchmarks
```

Shows 🔴 OVERDUE / 🟡 DUE SOON (within 14 days) / 🟢 FRESH for each benchmark.
Exits with code 1 if anything is overdue — wire into CI pre-deploy when ready.

**Server-side staleness logging:** `checkServerStaleness()` in `lib/industryBenchmarks.ts` runs on every ISR revalidation cycle (every 30 min). It logs a `console.warn` to deployment output if any benchmark is >6 months past its `nextReviewDue` date. This is internal-only — never shown to users.

---

## Quarterly review ritual (Sunday brain folder)

Run after each earnings season (mid-February, mid-May, mid-August, mid-November):

1. `npm run check-benchmarks` — note overdue and due-soon items
2. Check NVIDIA earnings transcript for GPU supply commentary → update `gpuSupplyStatus`
3. Check AWS/Azure/GCP earnings transcripts for CapEx guidance → update `hyperscalerCapexTrend`
4. If CBRE H2 or H1 report just published → update `dataCenterConstructionYoY`
5. Commit, push, deploy

The `/sources` page at `/sources` reflects the current state of all benchmarks automatically — no separate documentation update needed.

The NVIDIA Q2 earnings cross-reference was removed from the GPU-rental entry. Rental comparisons retain their existing November 8 review and December 8 due date; the NVIDIA revenue entry independently carries the newly checked Q3 results.
