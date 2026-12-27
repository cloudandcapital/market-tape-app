import assert from 'node:assert/strict'
import test from 'node:test'
import { earningsSources, newResultsFilings } from '../scripts/earnings'

// Public 8-K index fields for Oracle Q2, Investor Day, and Q1 respectively.
function oracleSubmissions() {
  return {
    cik: 1341439,
    filings: { recent: {
      form: ['8-K', '8-K', '8-K'],
      filingDate: ['2026-12-14', '2026-10-28', '2026-09-10'],
      acceptanceDateTime: ['2026-12-14T21:15:02Z', '2026-10-28T18:24:44Z', '2026-09-10T20:16:50Z'],
      accessionNumber: ['0001193125-26-495937', '0001193125-26-435853', '0001193125-26-387905'],
      items: ['2.02,8.01,9.01', '7.01,9.01', '2.02,8.01,9.01'],
    } },
  }
}

const q1 = { cik: '0001341439', filed: '2026-09-10', accession: '0001193125-26-387905' }
const q2 = { cik: '0001341439', filed: '2026-12-14', accession: '0001193125-26-495937' }

test('Oracle Q2 triggers review before the next quarterly deadline and clears only for the reviewed filing', () => {
  const data = oracleSubmissions()
  assert.deepEqual(newResultsFilings(q1, data), [{ filed: q2.filed, accession: q2.accession, kind: '8-K' }])
  assert.deepEqual(newResultsFilings(q2, data), [])
  assert.equal(earningsSources.find(source => source.cik === q2.cik)?.accession, q2.accession)
})

test('a separate same-day Item 2.02 amendment triggers review, unrelated forms and items do not', () => {
  const data = oracleSubmissions()
  const recent = data.filings.recent
  recent.form.push('8-K/A', '10-Q', '8-K')
  recent.filingDate.push(q2.filed, '2026-12-15', '2026-12-16')
  recent.accessionNumber.push('0000000000-26-000001', '0000000000-26-000002', '0000000000-26-000003')
  recent.items.push('8.01, 2.02', '', '2.01,9.01')
  assert.throws(() => newResultsFilings(q2, data), /Missing same-day acceptance times/)
  recent.acceptanceDateTime.push('2026-12-14T21:37:00Z', '2026-12-15T20:00:00Z', '2026-12-16T20:00:00Z')
  assert.deepEqual(newResultsFilings(q2, data), [{ filed: q2.filed, accession: '0000000000-26-000001', kind: '8-K/A' }])
  assert.deepEqual(newResultsFilings({ ...q2, accession: '0000000000-26-000001' }, data), [])
})

test('missing evidence, wrong issuers and malformed SEC rows cannot pass as current', () => {
  const data = oracleSubmissions()
  assert.throws(() => newResultsFilings(q2, { ...data, cik: 789019 }), /unexpected issuer/)
  assert.throws(() => newResultsFilings({ ...q2, filed: '2026-12-15' }, data), /missing or date mismatch/)
  const recent = data.filings.recent
  recent.items[0] = ''
  assert.throws(() => newResultsFilings(q1, data), /Missing 8-K items/)
  recent.filingDate[0] = '2026-11-31'
  assert.throws(() => newResultsFilings(q1, data), /Invalid SEC filing date/)
  recent.form.pop()
  assert.throws(() => newResultsFilings(q1, data), /Incomplete SEC filing columns/)
})
