import { setTimeout as delay } from 'node:timers/promises'
import { BENCHMARKS, type Benchmark, type EarningsFiling } from '../lib/industryBenchmarks'

// SEC submissions are parallel columns. The report date can refer to an earlier
// event, so use the filing date and break same-day ties by acceptance time.
type Submissions = {
  cik: string | number
  filings: { recent: {
    form: string[]
    items: string[]
    filingDate: string[]
    accessionNumber: string[]
    acceptanceDateTime?: string[]
  } }
}

export const earningsSources = Object.values<Benchmark>(BENCHMARKS).flatMap(benchmark => {
  const sources = benchmark.sourceLinks ?? [{ label: benchmark.source, earnings: benchmark.earnings }]
  return sources.flatMap(({ label, earnings }) => earnings ? [{ label, ...earnings }] : [])
})

export function newResultsFilings(reviewed: EarningsFiling, data: Submissions) {
  const recent = data?.filings?.recent
  if (!recent || String(data.cik).padStart(10, '0') !== reviewed.cik) {
    throw new Error('Missing SEC submissions or unexpected issuer')
  }
  const { form, items, filingDate, accessionNumber, acceptanceDateTime } = recent
  if (!Array.isArray(form) || ![items, filingDate, accessionNumber].every(column =>
    Array.isArray(column) && column.length === form.length)) {
    throw new Error('Incomplete SEC filing columns')
  }

  const matches = []
  const reviewedIndex = accessionNumber.indexOf(reviewed.accession)
  let foundReviewed = false
  for (const [i, kind] of form.entries()) {
    if (typeof kind !== 'string' || !kind) throw new Error('Missing SEC form type')
    if (kind !== '8-K' && kind !== '8-K/A') continue
    const filed = filingDate[i]
    if (!/^\d{4}-\d{2}-\d{2}$/.test(filed) || !Number.isFinite(Date.parse(filed)) || new Date(filed).toISOString().slice(0, 10) !== filed) {
      throw new Error('Invalid SEC filing date')
    }
    if (filed < reviewed.filed) continue
    if (typeof items[i] !== 'string' || !items[i].trim()) throw new Error('Missing 8-K items')
    const codes = items[i].split(',').map(item => item.trim())
    if (codes.some(code => !/^\d+\.\d{2}$/.test(code))) throw new Error('Invalid 8-K item code')
    if (!codes.includes('2.02')) continue
    const accession = accessionNumber[i]
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accession)) throw new Error('Invalid SEC accession')
    if (i === reviewedIndex) {
      foundReviewed = filed === reviewed.filed
      continue
    }
    if (filed === reviewed.filed) {
      const elapsed = Date.parse(acceptanceDateTime?.[i] ?? '') - Date.parse(acceptanceDateTime?.[reviewedIndex] ?? '')
      if (!Number.isFinite(elapsed)) throw new Error('Missing same-day acceptance times')
      if (elapsed < 0) continue
    }
    matches.push({ filed, accession, kind })
  }
  if (!foundReviewed) throw new Error('Reviewed results filing missing or date mismatch')
  return matches
}

// Explicit maintenance command only. No app, build or scheduled requests.
export async function checkEarnings(): Promise<number> {
  let status = 0
  for (const [i, source] of earningsSources.entries()) {
    if (i) await delay(250)
    try {
      const response = await fetch(`https://data.sec.gov/submissions/CIK${source.cik}.json`, {
        headers: { 'User-Agent': 'Cloud and Capital Market Tape/1.0 (https://market-tape.cloudandcapital.com/sources)' },
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok) throw new Error(`SEC HTTP ${response.status}`)
      const results = newResultsFilings(source, await response.json())
      if (!results.length) console.log(`No new Item 2.02 filings · ${source.label} · ${source.filed}`)
      for (const { filed, accession, kind } of results) {
        const folder = accession.replaceAll('-', '')
        console.warn(`REVIEW · ${source.label} · ${filed} ${kind} https://www.sec.gov/Archives/edgar/data/${Number(source.cik)}/${folder}/${accession}-index.htm`)
        if (!status) status = 1
      }
    } catch (error) {
      console.warn(`UNVERIFIED · ${source.label} · ${error instanceof Error ? error.message : 'SEC check failed'}`)
      status = 2
    }
  }
  return status
}
