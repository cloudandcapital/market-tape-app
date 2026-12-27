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

Each basket in `/api/live-multiples` has a source and a `dataAsOf` field. For a live estimate the time records retrieval. For an unavailable basket the date belongs to the archived reference.

| Basket | Tickers | Source |
|--------|---------|--------|
| Public Cloud | AMZN, MSFT, GOOGL, ORCL | Yahoo Finance |
| SaaS Average | CRM, NOW, SNOW, DDOG, ZS, HUBS, WDAY, VEEV | Yahoo Finance |
| AI Infrastructure | NVDA, AVGO, AMD, MU, MRVL, CBRS | Yahoo Finance |

Estimate the next 12 months’ P/S for each eligible company with `TTM P/S ÷ (1 + trailing revenue growth)`. Both inputs must be finite numbers. Require positive P/S and growth strictly above −40% and below 200%. Keep zero growth. Exclude missing or invalid inputs before counting coverage. Using the trailing multiple alone would assume zero growth.

Show the median with `~` when at least half the basket qualifies (2 of 4 public cloud, 4 of 8 SaaS or 3 of 6 AI infrastructure). Otherwise return `Unavailable` for that basket. The dashboard hides the section if all three are unavailable.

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
| `hyperscalerCapexTrend` | Expanding | Amazon, Microsoft, Alphabet, Meta and Oracle. Full review November 8, 2026. Next review February 6, 2027 | Quarterly |
| `nvidiaDcRevenue` | $107.6B Q3 FY2027 Data Center; Q4 total-revenue guidance $130B ±3% | NVIDIA November 17, 2026 financial results; reviewed November 29; next review February 27, 2027 | Quarterly |

### Where to find updated values

**NVIDIA Data Center revenue** — Use the [Q3 FY2027 release](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027/) for the quarter ended October 25, 2026: $107.6B Data Center revenue and $115.8B total revenue. Keep Q4 total-revenue guidance ($130B ±3%) separate from reported actuals. Q4 includes an additional week and the outlook assumes no Data Center compute revenue from China. The February 27 review date is 90 days after the November 29 source review, not a scheduled earnings announcement. Add exact period/value/source assertions when refreshing this entry.

**GPU supply status** — Use NVIDIA earnings disclosures for supply commentary and a dated, transparent cloud-market survey for rental availability and pricing. Keep rental prices separate from hardware procurement and do not publish backlog or lead-time estimates unless the linked source states them directly. Review pricing and availability monthly, and refresh NVIDIA-specific commentary after each NVIDIA earnings call.

The December 6 review uses selected provider endpoints from Thunder Compute’s December tables. Marketplace medians are excluded from the displayed ranges; the H100 table separately lists a $2.29 Vast.ai median. H200’s Google Cloud endpoint is reservation-only, and B200’s is an on-demand-equivalent rate for reservation, Spot, or Flex-start. Regional prices can fall outside the selected endpoints. Keep these qualifications with the values and retain NVIDIA earnings in their separate benchmark.

**DC supply/demand** — CBRE North America Data Center Trends (published semi-annually). Also: JLL Data Center Outlook, CBRE Data Center Trends. The key metrics: absorption (demand) and construction pipeline, both in MW. Update twice a year after CBRE publishes.

**Hyperscaler CapEx trend** — Use each provider’s investor-relations releases and transcripts. Distinguish delivery timing and accounting classification from investment direction. Amazon expects approximately $220B of 2026 cash capex. Microsoft expects approximately $170B for calendar 2026 after third-party capacity deliveries shifted later, with FY2027 Q2 above $50B. Alphabet expects $195–205B. Meta narrowed its range to $135–145B on October 21.

[Oracle’s December 14, 2026 Q2 FY2027 release](https://investor.oracle.com/investor-news/news-details/2026/Oracle-announces-Strong-Q2-Results-beating-revenue-guidance-by-nearly-1-billion/default.aspx) reported $10.0B of IaaS revenue (+146% YoY) and $638B in remaining performance obligations. Oracle reaffirmed $90–95B of FY2027 capex guidance. Expected net cash outlay was approximately $70B after prepayments and financing adjustments. Keep these measures and aggregate contracts out of individual deal totals.

**SaaS 2021 peak multiple** — Historical reference. Bessemer’s State of the Cloud 2021 supports the 20x+ framing. The BVP Cloud Index displayed a 7.4x average revenue multiple when checked November 8, 2026, but its cohort and methodology differ from Market Tape’s live Yahoo Finance SaaS basket; never use it to backfill an unavailable live basket. Review semi-annually to confirm the framing and source presentation.

---

## How to update a benchmark

1. Confirm the period, units, figures and accounting basis against the primary release.
2. Update the relevant fields, citations and notes in `lib/industryBenchmarks.ts`. For earnings, record the reviewed 8-K’s zero-padded CIK, accession number and SEC filing date under `earnings`. Use the individual source link for each hyperscaler and the benchmark itself for NVIDIA.
3. For an individual disclosure, keep the full benchmark’s `lastUpdated` and `nextReviewDue` unchanged. Only a full review resets those dates. Allow one calendar month, 90 days or 180 days for monthly, quarterly or semi-annual reviews respectively.
4. Reconcile this guide and the regression tests with the reviewed source. Run the checks below and verify the dates and links on `/sources`.

---

## Review dates and new earnings

```bash
npm run check-benchmarks
```

The offline check reports OVERDUE, DUE SOON (within 14 days) or ON SCHEDULE. It exits with code 1 for an overdue benchmark. A future review date alone says nothing about newer earnings.

During weekly maintenance and after earnings announcements, run the optional read-only filing check.

```bash
npm run check-benchmarks -- --earnings
```

The command reads [SEC submissions](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) once for each of the five hyperscalers and NVIDIA. It looks for Item 2.02 results on Forms 8-K and 8-K/A after the reviewed filing, including separate filings that day. It runs only on request and never edits benchmarks.

- **REVIEW (exit 1)** means a filing needs attention. Open the linked SEC index, then compare the investor-relations release with the current citation. Check amendments before updating the reviewed filing.
- **UNVERIFIED (exit 2)** means the check could not confirm the filing history. Check that issuer manually. This status takes priority if other issuers also need review.
- **No new filings** covers only the checked Item 2.02 filings. An issuer may publish results before filing. Check primary releases directly for that gap and for other material announcements.

**Server-side staleness logging:** `checkServerStaleness()` in `lib/industryBenchmarks.ts` runs on every ISR revalidation cycle (every 30 min). It logs a `console.warn` to deployment output if any benchmark is >6 months past its `nextReviewDue` date. This is internal-only — never shown to users.

---

## Quarterly review

Run after each earnings season (mid-February, mid-May, mid-August, mid-November):

1. Review the schedule and earnings results for all six issuers.
2. Check NVIDIA Data Center actuals and total-revenue guidance in `nvidiaDcRevenue`. Keep the monthly GPU rental comparison on its own schedule in the table above.
3. Reconcile Amazon, Microsoft, Alphabet, Meta and Oracle guidance before advancing the full `hyperscalerCapexTrend` review.
4. Check CBRE for a new half-year report before changing `dataCenterConstructionYoY`.
