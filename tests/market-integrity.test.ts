import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { validateMarketData, snapshotIsOld, yieldChangeBasisPoints } from '../lib/marketIntegrity'
import { formatMarketSessionLabel } from '../lib/data'
import { assertBriefResponse } from '../lib/briefValidation'
import { removeUnsupportedVixPointClaims, validateRiskAlerts } from '../lib/intelligentGuardrails'
import { BENCHMARKS, buildInfraContextBlock } from '../lib/industryBenchmarks'
import CloudReview from '../components/CloudReview'
import MacroContext from '../components/MacroContext'
import TechConcentration from '../components/TechConcentration'
import AllInstruments from '../components/AllInstruments'
import AIComputeCommitments from '../components/AIComputeCommitments'
import { CountriesGlobal } from '../components/SectorLeaders'
import { equityBreadth } from '../lib/equityBreadth'
import { numberTone, signedNumber } from '../lib/numberFormat'
import { aiComputeData, getSignedDollarSummary, getStatusSafeAiComputeFallback } from '../lib/aiCompute'
import SourcesPage from '../app/sources/page'
import { buildContextData } from '../lib/marketContext'
import { CloudValuations, FinOpsSignals, HyperscalerCapex } from '../components/IntelligentSignals'
import MomentumLeaderboard from '../components/MomentumLeaderboard'
import { GET as getRetiredMorningBrief } from '../app/api/morning-brief/route'
import { IntelligentCtx } from '../components/IntelligentProvider'
import type { Meta, Snapshot, SnapshotRow } from '../lib/types'
import type { BriefResponse } from '../lib/intelligentTypes'
import { fetchLiveMultiples, type LiveMultiples } from '../lib/liveMultiples'

function fixture() {
  const row = (ticker: string, rs1m: number): SnapshotRow => ({ ticker, name: ticker, short_name: ticker, last: 100,
    price_date: '2026-10-22', price_source: 'test fixture', price_status: 'current', intra_pct: 1,
    d1_pct: 1, d5_pct: 1, d20_pct: 1, atr_pct: 1, dist50_atr: 1, rs1m,
    trend_grade: 'B', above_20d: true, above_50d: true, mini_rs_chart: '', tradingview_symbol: ticker, leveraged: { long: null, short: null } })
  const qqq = row('QQQ', -1)
  const snapshot: Snapshot = { generated_at_utc: '2026-10-23T00:15:00Z', benchmark: 'SPY', groups: [
    { name: 'Macro', rows: [row('SPY', 0), row('^VIX', 2), qqq] },
    { name: 'Tech', rows: [structuredClone(qqq)] },
  ] }
  const meta: Meta = { app: 'test', generated_at_utc: snapshot.generated_at_utc, benchmark: 'SPY', group_count: 2,
    instrument_count: 3, display_row_count: 4, leaders: { sectors: [], countries: [] },
    status: { exposure: { level: 33, guidance: 'Defensive' }, trend: { long_term: 'Sideways', intermediate_term: 'Sideways', short_term: 'Up' },
      risk: { volatility: 'Neutral', sentiment: 'Bullish', momentum: 'Neutral' }, breadth: { above_20d_pct: 100, above_50d_pct: 100, breadth_label: 'Strong' }, momentum_env: { score: 85, label: 'Momentum-Friendly' } },
    leaderboard: { leaders: [], laggards: [], universe_count: 3 } }
  return { meta, snapshot }
}

test('four displayed rows reconcile to three unique instruments and the price date survives a later publication date', () => {
  const { meta, snapshot } = fixture()
  assert.equal(validateMarketData(meta, snapshot).meta.instrument_count, 3)
  assert.equal(formatMarketSessionLabel(snapshot.groups[0].rows[0].price_date), 'Prices dated · Oct 22, 2026 · ET')
})

test('mismatched runs, conflicting duplicates, stale prices, invalid numbers, and inflated breadth fail closed', () => {
  const mutations: Array<(data: ReturnType<typeof fixture>) => void> = [
    d => { d.meta.generated_at_utc = '2026-10-23T01:00:00Z' },
    d => { d.snapshot.groups[1].rows[0].last = 101 },
    d => { d.snapshot.groups[0].rows[0].price_status = 'stale' },
    d => { d.snapshot.groups[0].rows[0].price_date = '2026-10-21' },
    d => { d.snapshot.groups[0].rows[0].d1_pct = NaN },
    d => { d.meta.status.breadth.above_50d_pct = 75 },
    d => { d.meta.instrument_count = 4 },
    d => { d.meta.status.exposure.guidance = 'Risk-On' },
  ]
  for (const mutate of mutations) { const data = fixture(); mutate(data); assert.throws(() => validateMarketData(data.meta, data.snapshot)) }
})

test('snapshot age backstop does not call a weekend snapshot stale after only two days', () => {
  const published = '2026-10-23T21:30:00Z'
  assert.equal(snapshotIsOld(published, Date.parse('2026-10-25T21:30:00Z')), false)
  assert.equal(snapshotIsOld(published, Date.parse('2026-10-28T21:30:00Z')), true)
})

test('yield movement uses basis points rather than confusing a relative percent with percentage points', () => {
  assert.ok(Math.abs(yieldChangeBasisPoints(4.95, -3.8)! - (-19.55)) < 0.02)
  assert.equal(yieldChangeBasisPoints(4, -100), null)
})

test('VIX percentage moves cannot be relabeled as points while Treasury basis points remain', () => {
  const generated = 'SPY fell 0.52%, with the VIX at 19.45, up 2.21 points. The 10-year Treasury yield rose about 4 basis points.'
  const guarded = removeUnsupportedVixPointClaims(generated)
  assert.equal(guarded, 'The 10-year Treasury yield rose about 4 basis points.')
})

test('macro flags use actual price changes, even when relative-strength scores point the other way', () => {
  const inputs = { market: { macroData: { tlt: { rs1m: -9, d20: 2, grade: 'A', d1: 1 }, dxy: { rs1m: -10, d20: 1, last: 100 }, hyg: null, gld: null, uso: null, iwm: null, qqq: null } }, multiples: { saas: '6×' }, benchmarks: BENCHMARKS }
  const alerts: BriefResponse['riskAlerts'] = ['Bond ETF Weakness', 'Dollar Weakening', 'SaaS Discount Window'].map(title => ({ type: 'warning', title, message: 'Test observation' }))
  assert.deepEqual(validateRiskAlerts(alerts, inputs), [])
  inputs.market.macroData.tlt.d20 = -3
  inputs.market.macroData.tlt.rs1m = 2
  assert.deepEqual(validateRiskAlerts(alerts, inputs).map(alert => alert.title), ['Bond ETF Weakness'])
})

test('cloud questions work without AI and never label Spot safe', () => {
  const html = renderToStaticMarkup(createElement(CloudReview))
  assert.match(html, /Can the job stop and restart/)
  assert.match(html, /unused capacity/)
  assert.doesNotMatch(html, /FAVORABLE|SAFE|RISKY|Lumen analysis is temporarily unavailable/)
})

test('a falling relative score does not become a falling ETF price or a widening credit spread', () => {
  const { snapshot } = fixture()
  snapshot.groups[0].rows = [
    { ...snapshot.groups[0].rows[0], ticker: 'TLT', d20_pct: 3, rs1m: -2 },
    { ...snapshot.groups[0].rows[0], ticker: 'HYG', d20_pct: 1, rs1m: -4, trend_grade: 'C' },
  ]
  const html = renderToStaticMarkup(createElement(MacroContext, { snapshot }))
  assert.match(html, /\+3\.00% · 20D/)
  assert.match(html, /-2\.00 score/)
  assert.doesNotMatch(html, /Widening|Tight|Falling/)
})

test('forward multiples need valid growth for at least half of each basket', async t => {
  const inputs = new Map<string, [unknown, unknown]>()
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const ticker = new URL(url).pathname.split('/').pop()!
    const [salesMultiple, growth] = inputs.get(ticker) ?? []
    return Response.json({ quoteSummary: { result: [{
      defaultKeyStatistics: { priceToSalesTrailing12Months: { raw: salesMultiple } },
      financialData: { revenueGrowth: { raw: growth } },
    }] } })
  })

  inputs.set('AMZN', [12, 0.2])
  inputs.set('MSFT', [12, 0.2])
  inputs.set('GOOGL', [12, undefined])
  inputs.set('ORCL', [12, null])
  const half = await fetchLiveMultiples()
  assert.equal(half.publicCloud, '~10.0×')
  assert.equal(half.baskets.publicCloud.source, 'live')
  assert.match(renderToStaticMarkup(createElement(CloudValuations, { multiples: half })), /~10\.0×/)

  inputs.set('MSFT', [12, 0])
  assert.equal((await fetchLiveMultiples()).publicCloud, '~11.0×')
  inputs.set('MSFT', [12, -0.25])
  assert.equal((await fetchLiveMultiples()).publicCloud, '~13.0×')

  for (const invalid of [[12, -0.4], [12, 2], [12, 3], [12, '0.2'], ['12', 0.2], [0, 0.2]] as const) {
    inputs.set('MSFT', [...invalid])
    const sparse = await fetchLiveMultiples()
    assert.equal(sparse.publicCloud, 'Unavailable')
    assert.equal(sparse.baskets.publicCloud.source, 'fallback')
    assert.equal(renderToStaticMarkup(createElement(CloudValuations, { multiples: sparse })), '')
  }
})

test('a cached model cannot replace a real valuation value', () => {
  const multiples: LiveMultiples = { publicCloud: '~9.1×', saas: 'Unavailable', aiInfra: 'Unavailable', asOf: '2026-10-22', source: 'fallback', baskets: {
    publicCloud: { source: 'live', dataAsOf: '2026-10-22' }, saas: { source: 'fallback', dataAsOf: '2026-04-24' }, aiInfra: { source: 'fallback', dataAsOf: '2026-04-24' },
  } }
  const fake = { cloudValuations: { publicCloud: '999×', saasAverage: '999×', aiInfrastructure: '999×' } } as BriefResponse
  const html = renderToStaticMarkup(createElement(IntelligentCtx.Provider, { value: { data: fake, loading: false, error: false, cachedAt: null, contextData: null, refresh() {} } }, createElement(CloudValuations, { multiples })))
  assert.match(html, /9\.1×/)
  assert.doesNotMatch(html, /999/)
})

test('incomplete prose and explicit score-as-percentage claims are rejected', () => {
  const brief = { morningBrief: { headline: 'Mixed signals', marketRead: 'TLT has a score of +1.08.', action: 'Compare the sector scores.', whatChanged: [], cloudFinanceImplications: [] }, finopsSignals: { cloudSpend: 'Check usage.', saasRenewals: 'Check notice dates.', infrastructure: 'Check provider terms.' }, riskAlerts: [], sectorInsights: 'XLP has the highest score.' }
  assert.doesNotThrow(() => assertBriefResponse(brief))
  for (const text of ['TLT has RS of +1.08%.', 'TLT +1.08% 1M RS', 'The relative strength score is -2.5%.']) {
    assert.throws(() => assertBriefResponse({ ...brief, sectorInsights: text }), /score and percentage/)
  }
  assert.throws(() => assertBriefResponse({ morningBrief: {} }), /Incomplete/)
  for (const text of ['54.17% of stocks above their 20-day average.', 'Stocks above the 50-day moving average are weakening.']) {
    assert.throws(() => assertBriefResponse({ ...brief, sectorInsights: text }), /breadth stocks/)
  }
})

test('retired morning brief stays unavailable and does not return a generated brief', async () => {
  const response = await getRetiredMorningBrief()
  assert.equal(response.status, 410)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await response.json(), {
    error: 'This endpoint has been retired. Open Market Tape for the current brief.',
  })
})

test('hyperscaler benchmark carries the completed Q3 earnings refresh', () => {
  const benchmark = BENCHMARKS.hyperscalerCapexTrend
  assert.equal(benchmark.lastUpdated, '2026-11-08')
  assert.equal(benchmark.nextReviewDue, '2027-02-06')
  assert.match(benchmark.notes, /Meta expects \$135–145B/)
  assert.match(benchmark.notes, /Microsoft reported \$45\.2B/)
  assert.ok(benchmark.sourceLinks?.some(link => link.label === 'Amazon — Q3 2026 results'))
  assert.ok(benchmark.sourceLinks?.some(link => link.label === 'Microsoft — FY2027 Q1 earnings'))
  assert.ok(benchmark.sourceLinks?.some(link => link.label === 'Alphabet — Q3 2026 earnings call'))
  assert.ok(benchmark.sourceLinks?.some(link => link.label === 'Meta — Q3 2026 results'))
})

test('Oracle Q2 FY2027 separates capex guidance from net cash outlay', () => {
  const { source, sourceLinks, notes } = BENCHMARKS.hyperscalerCapexTrend
  assert.match(source, /Oracle Q2 FY2027 results/)
  assert.equal(sourceLinks.find(link => link.label === 'Oracle — Q2 FY2027 results')?.url,
    'https://investor.oracle.com/investor-news/news-details/2026/Oracle-announces-Strong-Q2-Results-beating-revenue-guidance-by-nearly-1-billion/default.aspx')
  assert.match(notes, /Q2 FY2027 cloud infrastructure \(IaaS\) revenue of \$10\.0B \(\+146% YoY\)/)
  assert.match(notes, /\$638B in remaining performance obligations \(RPO\)/)
  assert.match(notes, /FY2027 capex guidance of \$90–95B/)
  assert.match(notes, /net cash outlay for capex of approximately \$70B/)
  const sources = renderToStaticMarkup(createElement(SourcesPage))
  assert.match(sources, /Oracle — Q2 FY2027 results<\/a><time [^>]*dateTime="2026-12-14">Filed Dec 14, 2026<\/time>/)
  assert.ok(sources.replace(/<[^>]*>/g, '').includes('Full review Nov 8, 2026 · Next review Feb 6, 2027'))
})

test('dashboard, cached Lumen display and prompt follow the GPU record across reviews', () => {
  const gpu = BENCHMARKS.gpuSupplyStatus
  const original = gpu.lastUpdated
  const cached = { finopsSignals: { infrastructure: 'Reviewed November 3, 2026' } } as BriefResponse
  try {
    for (const [iso, date] of [['2026-12-06', 'December 6, 2026'], ['2027-02-01', 'February 1, 2027']]) {
      gpu.lastUpdated = iso
      const dashboard = renderToStaticMarkup(createElement(HyperscalerCapex))
      const lumen = renderToStaticMarkup(createElement(IntelligentCtx.Provider, {
        value: { data: cached, loading: false, error: false, cachedAt: null, contextData: null, refresh() {} },
      }, createElement(FinOpsSignals)))
      for (const html of [dashboard, lumen]) {
        assert.ok(html.includes(`${gpu.value}. Thunder Compute comparison reviewed ${date}`))
        assert.doesNotMatch(html, /November 3|includes marketplace,/)
      }
      const prompt = buildInfraContextBlock({ publicCloud: '', saas: '', aiInfra: '' })
      assert.ok(prompt.includes(`reviewed ${iso}`))
    }
  } finally {
    gpu.lastUpdated = original
  }
})

test('momentum shows short or full names in rank order and keeps a missing-name ticker', () => {
  const { meta } = fixture()
  const entry = (ticker: string, short_name: string, name: string, rs1m: number) => ({
    ticker, short_name, name, rs1m, price: 100, price_date: '2026-12-11', price_source: 'fixture',
    price_status: 'current' as const, intra_pct: 0, trend_grade: 'B' as const, tradingview_symbol: ticker,
  })
  meta.leaderboard.leaders = [entry('MKTX', 'MarketAxess', 'MarketAxess Holdings Inc.', 23.074),
    entry('MSFT', ' msft ', 'Microsoft Corporation', 2)]
  meta.leaderboard.laggards = [entry('ORCL', ' ', 'Oracle Corporation', -5), entry('XYZ', '', ' ', -3)]
  const html = renderToStaticMarkup(createElement(MomentumLeaderboard, { meta }))
  assert.match(html, />MarketAxess<.*\+23\.07.*>Microsoft Corporation<.*\+2\.00/)
  assert.match(html, />Oracle Corporation<.*-5\.00.*>XYZ<\/p>.*-3\.00/)
})

test('December GPU refresh preserves pricing scope and the historical benchmark', () => {
  assert.equal(BENCHMARKS.gpuSupplyStatus.lastUpdated, '2026-12-06')
  assert.equal(BENCHMARKS.gpuSupplyStatus.nextReviewDue, '2027-01-06')
  assert.match(BENCHMARKS.gpuSupplyStatus.value, /H100 \$2\.99–\$12\.29\/GPU-hr/)
  assert.match(BENCHMARKS.gpuSupplyStatus.value, /H200 \$3\.99–\$10\.85\/GPU-hr/)
  assert.match(BENCHMARKS.gpuSupplyStatus.value, /B200 \$5\.99–\$16\.11\/GPU-hr/)
  assert.match(BENCHMARKS.gpuSupplyStatus.value, /excludes marketplace medians/)
  assert.match(BENCHMARKS.gpuSupplyStatus.value, /includes reservation-only\/equivalent endpoints/)
  assert.match(BENCHMARKS.gpuSupplyStatus.notes, /do not establish market-wide bounds, executable quotes/)
  assert.match(BENCHMARKS.gpuSupplyStatus.notes, /H200’s Google Cloud rate is reservation-only/)
  assert.match(BENCHMARKS.gpuSupplyStatus.notes, /B200’s is an on-demand-equivalent rate/)
  assert.equal(BENCHMARKS.saas2021PeakMultiple.lastUpdated, '2026-11-08')
  assert.equal(BENCHMARKS.saas2021PeakMultiple.nextReviewDue, '2027-05-07')
  assert.equal(BENCHMARKS.saas2021PeakMultiple.value, '20x+')
  assert.match(BENCHMARKS.saas2021PeakMultiple.notes, /must not replace or backfill/)
})

test('a stress move in VIX or bonds cannot improve equity ETF breadth; repeated funds count once', () => {
  const { snapshot } = fixture()
  const base = snapshot.groups[0].rows[0]
  snapshot.groups[0].rows.push({ ...base, ticker: 'IWM', rs1m: 1, above_50d: false })
  const before = equityBreadth(snapshot)
  assert.deepEqual({ count: before.count, positive: before.positiveCount, level: before.level, above50d: before.above50d, band: before.band }, { count: 2, positive: 1, level: 50, above50d: 50, band: 'Middle band' })
  snapshot.groups[0].rows.find(row => row.ticker === '^VIX')!.rs1m = 100
  snapshot.groups[0].rows.push({ ...base, ticker: 'TLT', rs1m: 100 }, { ...base, ticker: 'BIL', rs1m: 100 })
  assert.deepEqual(equityBreadth(snapshot), before)
})

test('small caps compare with SPY, while the XLK grade is labeled as its own trend', () => {
  const { snapshot } = fixture()
  const base = snapshot.groups[0].rows[0]
  snapshot.groups[0].rows.push({ ...base, ticker: 'IWM', rs1m: -0.336 }, { ...base, ticker: 'XLK', rs1m: -0.92, trend_grade: 'C' })
  const macro = renderToStaticMarkup(createElement(MacroContext, { snapshot }))
  assert.match(macro, /Small caps vs S&amp;P 500/)
  assert.match(macro, /IWM behind/)
  assert.match(macro, /-0.34 score gap/)
  const tech = renderToStaticMarkup(createElement(TechConcentration, { snapshot }))
  assert.match(tech, /XLK trend/)
  assert.match(tech, /XLK · RS1M vs SPY/)
})

test('rounded zero has no positive sign or gain color, including negative zero', () => {
  for (const value of [-0, -0.001, 0, 0.001]) {
    assert.equal(signedNumber(value), '0.00')
    assert.equal(numberTone(value), 'text-charcoal/65')
  }
  const { meta } = fixture()
  meta.leaders.countries = [{ ticker: 'INDA', name: 'India', rs1m: -0 }]
  const html = renderToStaticMarkup(createElement(CountriesGlobal, { meta }))
  assert.doesNotMatch(html, /\+0\.00|text-sage-dark/)
})

test('the full instrument table includes source instruments once and labels price changes separately', () => {
  const { snapshot } = fixture()
  const html = renderToStaticMarkup(createElement(AllInstruments, { snapshot }))
  assert.match(html, /All 3 tracked instruments/)
  assert.equal((html.match(/href="https:\/\/finance.yahoo.com\/quote\/QQQ\//g) ?? []).length, 1)
  assert.match(html, /20D/)
  assert.match(html, /RS1M score/)
  assert.match(html, /Macro/)
})

test('AI compute summary is fixed at every width and never claims a visitor budget horizon', () => {
  const html = renderToStaticMarkup(createElement(AIComputeCommitments))
  assert.match(html, /\$273\.6B\+ across 5 qualifying contracts/)
  assert.ok(html.includes(getStatusSafeAiComputeFallback()))
  assert.doesNotMatch(html, /forcing|next 6 months|Loading AI|Refresh analysis/)
})

test('Sources labels deal terms and keeps each disclosure qualifier once', () => {
  const html = renderToStaticMarkup(createElement(SourcesPage))
  assert.doesNotMatch(html, /undisclosed \(undisclosed\)|reported \(reported\)|Announced · [^<]+ · announced/i)
  assert.equal((html.match(/<dt>Term<\/dt>/g) ?? []).length, aiComputeData.length)
  assert.ok(html.includes('OpenAI allocation undisclosed'))
  assert.ok(html.includes('~$45B reported'))
  assert.ok(html.includes('$8.6B+ (company-disclosed)'))
  assert.ok(html.includes('300+ MW / 220,000+ GPUs; Colossus II allocation undisclosed (company-disclosed)'))
})

test('Cloudflare adds one disclosed lower bound, excluding provider capex and duplicate components', () => {
  const rows = aiComputeData.filter(row => row.provider === 'Cloudflare')
  assert.equal(rows.length, 1)
  const [deal] = rows
  assert.equal(deal.amountBillions, 8.6)
  assert.equal(deal.amountIsLowerBound, true)
  assert.equal(getSignedDollarSummary(rows).totalLabel, '$8.6B+')
  const withoutDeal = getSignedDollarSummary(aiComputeData.filter(row => row !== deal))
  assert.equal(withoutDeal.totalBillions, 265)
  assert.equal(withoutDeal.count, 4)

  const tracker = renderToStaticMarkup(createElement(AIComputeCommitments))
  const sources = renderToStaticMarkup(createElement(SourcesPage))
  assert.equal(sources.match(/Unidentified leading US AI company — Cloudflare/g)?.length, 1)
  for (const source of deal.sources) {
    const href = `href="${source.url}"`
    assert.equal(tracker.split(href).length - 1, 2) // Desktop table and mobile card
    assert.equal(sources.split(href).length - 1, 1)
  }
})

test('analysis context uses equity breadth and includes Treasury yields and infrastructure ETF price moves', () => {
  const { snapshot, meta } = fixture()
  const base = snapshot.groups[0].rows[0]
  snapshot.groups[0].rows.push({ ...base, ticker: '^TNX', last: 4.95, d1_pct: -3.8 })
  snapshot.groups.push({ name: 'AI & Infrastructure', rows: [{ ...base, ticker: 'SMH', d1_pct: -6 }] })
  const context = buildContextData(meta, snapshot)
  assert.equal(context.marketData.equityBasket?.count, 2)
  assert.equal(context.marketData.guidance, 'Lower band')
  assert.ok(context.macroData.tnx!.dailyBasisPoints! < -19)
  assert.equal(context.infrastructureData![0].d1, -6)
})

test('an entirely unavailable valuation section is suppressed rather than filled with archived cards', () => {
  const { baskets } = { baskets: Object.fromEntries(['publicCloud', 'saas', 'aiInfra'].map(key => [key, { source: 'fallback', dataAsOf: '2026-04-24' }])) }
  const html = renderToStaticMarkup(createElement(CloudValuations, { multiples: { publicCloud: 'Unavailable', saas: 'Unavailable', aiInfra: 'Unavailable', source: 'fallback', asOf: '2026-04-24', baskets } as LiveMultiples }))
  assert.equal(html, '')
})

test('supported data-center alerts describe the source, without internal trigger or invented record language', () => {
  const { meta, snapshot } = fixture()
  const inputs = { market: buildContextData(meta, snapshot), multiples: { saas: 'Unavailable' }, benchmarks: BENCHMARKS }
  const alerts = validateRiskAlerts([{ title: 'Data Center Capacity Tightness', type: 'warning', message: 'At or below the ≤2% threshold, a new record low.' }], inputs)
  assert.match(alerts[0].message, /unchanged from year-end 2025/)
  assert.doesNotMatch(alerts[0].message, /threshold|≤|record.low/)
})

test('a cancellable monthly compute agreement is sourced to the filing and never annualized into the headline', () => {
  const row = aiComputeData.find(row => row.buyer === 'Anthropic' && row.provider.startsWith('xAI / SpaceX'))!
  assert.match(row.term, /90 days/)
  assert.equal(row.amountBasis, 'undisclosed')
  assert.equal(row.amountBillions, undefined)
  assert.ok(row.sources.some(source => source.url.includes('sec.gov/Archives')))
  assert.equal(getSignedDollarSummary().totalBillions, getSignedDollarSummary(aiComputeData.filter(entry => entry !== row)).totalBillions)
})
