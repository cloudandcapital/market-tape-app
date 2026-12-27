// Single source of truth for slow-moving, manually-maintained industry benchmarks.
// Every number here is an external industry stat that is reviewed monthly, quarterly, or semi-annually.
//
// What does NOT belong here:
//   - Live stock market data (prices, live P/S multiples) → lib/liveMultiples.ts
//   - yFinance pipeline data → fetched via lib/data.ts
//
// Run `npm run check-benchmarks` for review dates. Add `-- --earnings` to check SEC filings.
// See BENCHMARKS-MAINTENANCE.md for the update protocol.

export interface EarningsFiling {
  cik: string
  accession: string
  filed: string // SEC filing date, independent of the full benchmark review
}

export interface BenchmarkSource {
  label: string
  url: string
  earnings?: EarningsFiling
}

export interface Benchmark {
  value: string                                                              // human-readable string used in UI + prompts
  numeric?: number | { min: number; max: number } | Record<string, number>  // machine-readable form for comparisons
  source: string                                                             // citation or "Industry consensus — needs verification"
  sourceUrl: string                                                          // direct link to report/post; empty if unverified
  sourceLinks?: BenchmarkSource[]                                            // separate links for multi-source benchmarks
  earnings?: EarningsFiling                                                  // for a single earnings source
  lastUpdated: string                                                        // YYYY-MM-DD — date this entry was last confirmed
  nextReviewDue: string                                                      // YYYY-MM-DD — when to recheck the value
  reviewCadence: 'monthly' | 'quarterly' | 'semi-annual'
  notes: string                                                              // what it measures, caveats, how to update it
}

export const BENCHMARKS = {

  // ─── GPU Supply Status ─────────────────────────────────────────────────────

  gpuSupplyStatus: {
    value: 'Selected provider rates: H100 $2.99–$12.29/GPU-hr · H200 $3.99–$10.85/GPU-hr · B200 $5.99–$16.11/GPU-hr; excludes marketplace medians; includes reservation-only/equivalent endpoints; availability and regional rates vary',
    source: 'Thunder Compute December 2026 GPU rental comparisons (one vendor’s compilation; selected provider rates excluding marketplace medians)',
    sourceUrl: 'https://www.thundercompute.com/blog/nvidia-h100-pricing',
    sourceLinks: [
      { label: 'Thunder Compute — H100 pricing (December 2026)', url: 'https://www.thundercompute.com/blog/nvidia-h100-pricing' },
      { label: 'Thunder Compute — H200 pricing (December 2026)', url: 'https://www.thundercompute.com/blog/nvidia-h200-pricing' },
      { label: 'Thunder Compute — B200 pricing (December 2026)', url: 'https://www.thundercompute.com/blog/nvidia-b200-pricing' },
    ],
    lastUpdated: '2026-12-06',
    nextReviewDue: '2027-01-06',
    reviewCadence: 'monthly',
    notes: 'December comparisons checked December 6, 2026; source tables reviewed December 1. Selected provider endpoints: H100 Vultr $2.99 to Azure $12.29; H200 Hyperbolic $3.99 to Google Cloud $10.85; B200 Hyperbolic $5.99 to Google Cloud $16.11, in USD/GPU-hour. This review excludes changing marketplace medians from the ranges; the H100 table separately lists Vast.ai at $2.29. Regional rates can exceed the selected endpoints. H200’s Google Cloud rate is reservation-only; B200’s is an on-demand-equivalent rate for reservation, Spot, or Flex-start capacity. Multi-GPU nodes are normalized per GPU. These sampled rates do not establish market-wide bounds, executable quotes, uniform availability, or hardware purchase prices. Check configuration, commitment, storage and bandwidth terms. NVIDIA earnings remain a separate benchmark.',
  } satisfies Benchmark,

  // ─── Data Center Supply/Demand ─────────────────────────────────────────────

  dataCenterConstructionYoY: {
    value: 'Absorption +11.7% / construction +24.8% YoY · vacancy 1.4%',
    numeric: { absorption_yoy_pct: 11.7, construction_yoy_pct: 24.8, supply_yoy_pct: 33.7, vacancy_pct: 1.4, construction_preleased_pct: 80.4 },
    source: 'CBRE North America Data Center Trends H1 2026',
    sourceUrl: 'https://www.cbre.com/insights/books/north-america-data-center-trends-h1-2026',
    lastUpdated: '2026-08-31',
    nextReviewDue: '2027-02-28',
    reviewCadence: 'semi-annual',
    notes: 'CBRE H1 2026 primary-market figures: net absorption 1,456.2 MW (+11.7% YoY), under construction 7,481.1 MW (+24.8%), and total supply 10,903 MW (+33.7%). Capacity remains tight despite construction growth: vacancy held steady at 1.4% versus year-end 2025, 80.4% of construction was preleased, and less than 1,500 MW remained available. The prior construction-decline explanation is no longer current.',
  } satisfies Benchmark,

  // ─── Historical reference (stable — infrequent review) ────────────────────

  saas2021PeakMultiple: {
    value: '20x+',
    numeric: 20,
    source: 'Bessemer Venture Partners State of the Cloud 2021 (historical 20x+ reference); BVP Cloud Index current context checked November 8, 2026',
    sourceUrl: 'https://www.bvp.com/atlas/state-of-the-cloud-2021',
    sourceLinks: [
      { label: 'Bessemer — State of the Cloud 2021', url: 'https://www.bvp.com/atlas/state-of-the-cloud-2021' },
      { label: 'BVP Nasdaq Emerging Cloud Index — current context', url: 'https://cloudindex.bvp.com/' },
    ],
    lastUpdated: '2026-11-08',
    nextReviewDue: '2027-05-07',
    reviewCadence: 'semi-annual',
    notes: 'Historical framing: Bessemer’s State of the Cloud 2021 said public and private cloud companies were trading above 20x revenue. The current BVP Cloud Index displayed a 7.4x average revenue multiple when checked November 8, 2026. The current index snapshot is contextual only: its cohort and methodology differ from Market Tape’s approximate live Yahoo Finance SaaS basket, so it must not replace or backfill that live value. The 20x+ historical reference is stable; the semi-annual review confirms the comparison and source framing.',
  } satisfies Benchmark,

  // ─── Hyperscaler CapEx Trend ───────────────────────────────────────────────

  hyperscalerCapexTrend: {
    value: 'Expanding',
    source: 'Amazon Q3 2026 results; Microsoft FY2027 Q1 earnings; Alphabet Q3 2026 earnings; Meta Q3 2026 results; Oracle Q2 FY2027 results',
    sourceUrl: 'https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/',
    sourceLinks: [
      {
        label: 'Amazon — Q3 2026 results', url: 'https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/',
        earnings: { cik: '0001018724', accession: '0001018724-26-000038', filed: '2026-10-29' },
      },
      {
        label: 'Microsoft — FY2027 Q1 earnings', url: 'https://www.microsoft.com/en-us/investor/events/fy-2027/earnings-fy-2027-q1',
        earnings: { cik: '0000789019', accession: '0001193125-26-436122', filed: '2026-10-28' },
      },
      {
        label: 'Alphabet — Q3 2026 earnings call', url: 'https://abc.xyz/investor/events/event-details/2026/2026-Q3-Earnings-Call-2026-Ujou16CTw9/default.aspx',
        earnings: { cik: '0001652044', accession: '0001652044-26-000080', filed: '2026-10-28' },
      },
      {
        label: 'Meta — Q3 2026 results', url: 'https://investor.atmeta.com/investor-news/press-release-details/2026/Meta-Reports-Third-Quarter-2026-Results/default.aspx',
        earnings: { cik: '0001326801', accession: '0001628280-26-066700', filed: '2026-10-21' },
      },
      { label: 'AWS & NVIDIA — 2 million additional GPUs', url: 'https://nvidianews.nvidia.com/news/aws-and-nvidia-to-deliver-2-million-additional-gpus-and-next-generation-infrastructure-for-agentic-and-physical-ai' },
      {
        label: 'Oracle — Q2 FY2027 results', url: 'https://investor.oracle.com/investor-news/news-details/2026/Oracle-announces-Strong-Q2-Results-beating-revenue-guidance-by-nearly-1-billion/default.aspx',
        earnings: { cik: '0001341439', accession: '0001193125-26-495937', filed: '2026-12-14' },
      },
      { label: 'Google — Finland AI infrastructure', url: 'https://www.googlecloudpresscorner.com/2026-09-09-Google-Deepens-Commitment-to-Finland-with-Two-Year-EUR13-Billion-investment-in-AI-Infrastructure' },
    ],
    lastUpdated: '2026-11-08',
    nextReviewDue: '2027-02-06',
    reviewCadence: 'quarterly',
    notes: 'Latest 2026 guidance and disclosures support an Expanding classification. Amazon continues to expect approximately $220B of 2026 cash capital expenditures; AWS Q3 sales reached $46.0B (+39% YoY). Microsoft reported $45.2B of FY2027 Q1 capex, expects Q2 above $50B, and now expects approximately $170B for calendar 2026 because some third-party capacity deliveries shifted later. Alphabet reported $51.4B of Q3 capex, kept full-year guidance at $195–205B, and said third-party compute began coming online at the end of Q3 amid supply constraints. Meta expects $135–145B, narrowed on October 21 from $130–145B. On December 14, 2026, Oracle reported Q2 FY2027 cloud infrastructure (IaaS) revenue of $10.0B (+146% YoY) and $638B in remaining performance obligations (RPO). Oracle reaffirmed FY2027 capex guidance of $90–95B and expects net cash outlay for capex of approximately $70B after customer prepayments and financing adjustments. These figures are excluded from individual deal totals. Google Finland and the AWS/NVIDIA GPU plan remain capacity context, not signed customer-deal totals. Values: Expanding / Stable / Contracting.',
  } satisfies Benchmark,

  // ─── NVIDIA Data Center Revenue ───────────────────────────────────────────

  nvidiaDcRevenue: {
    value: '$107.6B Q3 FY2027 (+110% YoY, +21% QoQ) · Q4 guidance $130.0B ±3%',
    numeric: { q3_dc_revenue_b: 107.6, q3_total_revenue_b: 115.8, q4_guidance_b: 130 },
    source: 'NVIDIA Q3 FY2027 earnings (reported November 17, 2026)',
    sourceUrl: 'https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027/',
    earnings: { cik: '0001045810', accession: '0001045810-26-000088', filed: '2026-11-17' },
    lastUpdated: '2026-11-29',
    nextReviewDue: '2027-02-27',
    reviewCadence: 'quarterly',
    notes: 'NVIDIA Q3 FY2027 (quarter ended October 25, 2026). Total revenue was $115.8B (+103% YoY, +20% QoQ); Data Center revenue was $107.6B (+110% YoY, +21% QoQ). Q4 FY2027 total-revenue guidance is $130.0B ±3%; it is a forecast, includes an additional week and assumes no Data Center compute revenue from China.',
  } satisfies Benchmark,

} satisfies { [key: string]: Benchmark }

export function gpuBenchmarkCopy(gpu: Benchmark): string {
  const reviewed = new Date(gpu.lastUpdated).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric',
  })
  return `${gpu.value}. Thunder Compute comparison reviewed ${reviewed}. These rates do not establish a market-wide floor or a capacity quote.`
}

// ─── Prompt Context Builder ────────────────────────────────────────────────
// Generates the infrastructure context block injected into Lumen prompts.
// Live multiples (publicCloud, saas, aiInfra) are passed in from lib/liveMultiples.ts
// so they never come from hardcoded values or Claude's training knowledge.

export function buildInfraContextBlock(liveMultiples: {
  publicCloud: string
  saas: string
  aiInfra: string
  source?: 'live' | 'fallback'
  baskets?: Record<string, { source: 'live' | 'fallback'; dataAsOf?: string }>
}): string {
  const b = BENCHMARKS
  const sourceNote = (basket: string) => liveMultiples.baskets?.[basket]?.source === 'live'
    ? liveMultiples.baskets[basket].dataAsOf
      ? `Yahoo Finance basket median, fetched ${liveMultiples.baskets[basket].dataAsOf}`
      : 'Yahoo Finance basket median, live'
    : `UNAVAILABLE; archived fallback dated 2026-04-24 is suppressed, do not quote a multiple`

  return `CLOUD INFRASTRUCTURE CONTEXT (source-attributed — use only what is listed here; do not extrapolate or cite additional statistics):
- Public Cloud NTM P/S (est.): ${liveMultiples.publicCloud} [source: ${sourceNote('publicCloud')}]
- SaaS Average NTM P/S (est.): ${liveMultiples.saas} (historical peak ${b.saas2021PeakMultiple.value} in 2021; do not infer present compression when current multiple is unavailable) [source: ${sourceNote('saas')}]
- AI Infrastructure NTM P/S (est.): ${liveMultiples.aiInfra} [source: ${sourceNote('aiInfra')}]
- Hyperscaler CapEx Trend: ${b.hyperscalerCapexTrend.value} [source: ${b.hyperscalerCapexTrend.source}]
- GPU Supply Status: ${b.gpuSupplyStatus.value} [source: ${b.gpuSupplyStatus.source}, reviewed ${b.gpuSupplyStatus.lastUpdated}]
- Data Center Supply/Demand: ${b.dataCenterConstructionYoY.value}; capacity remains tight because vacancy held steady at 1.4% versus year-end 2025 and most construction is preleased [source: ${b.dataCenterConstructionYoY.source}, updated ${b.dataCenterConstructionYoY.lastUpdated}]
- NVIDIA Data Center Revenue: ${b.nvidiaDcRevenue.value} [source: ${b.nvidiaDcRevenue.source}]`
}

// ─── Server-side staleness check ──────────────────────────────────────────
// Call from app/page.tsx (server component, runs on ISR revalidation).
// Only warns when a benchmark is >6 months past its nextReviewDue date.
// Output goes to deployment logs, not to users.

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000

export function checkServerStaleness(): void {
  const now = Date.now()
  for (const [key, bm] of Object.entries(BENCHMARKS)) {
    const due = new Date(bm.nextReviewDue).getTime()
    if (now - due > SIX_MONTHS_MS) {
      console.warn(
        `[market-tape:benchmarks] ${key} is >6 months past review due date ` +
        `(${bm.nextReviewDue}). Value: "${bm.value}" | Source: ${bm.source}`
      )
    }
  }
}
