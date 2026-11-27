// 당도 성적서: 값 확인(brixCertificate.js), AI 결과 정리, API(로그인·소유권·표 준비 전), 상품 상세 읽기
// DB·AI는 가짜입니다. 표가 아직 없을 때(마이그레이션 0040 적용 전) 기존 화면이 그대로인지도 봅니다.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { fakeDb, has } from './helpers/fakeDb.mjs'
import { nextRequest } from './helpers/request.mjs'
import { normalizeOcr, parseBrix, parseMeasuredOn, toBrixView, validateCertificate } from '../src/lib/catalog/brixCertificate.js'
import { decodeDocument, getProductBrix } from '../src/lib/catalog/brix.js'
import { DELETE, GET, POST } from '../src/app/api/products/brix/route.js'

const TODAY = '2026-11-27'
const SELLER = { id: '11111111-1111-4111-8111-111111111111' }
const PRODUCT = '22222222-2222-4222-8222-222222222222'
const OTHERS = '33333333-3333-4333-8333-333333333333'
const JPG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]).toString('base64')}`
const MISSING = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.product_brix_certificates'" } }

test('parseBrix: 여러 모양을 소수 한 자리로', () => {
  assert.equal(parseBrix('13.2'), 13.2)
  assert.equal(parseBrix('13,2'), 13.2)
  assert.equal(parseBrix('13.2 °Bx'), 13.2)
  assert.equal(parseBrix('12.85 Brix'), 12.9)
  assert.equal(parseBrix(14), 14)
  assert.equal(parseBrix('0'), 0)
  assert.equal(parseBrix('40'), 40)
})

test('parseBrix: 범위 밖·숫자 아님은 null', () => {
  for (const v of ['40.1', '-1', '', null, undefined, 'abc', '13.2.1', '1e2', '13 14', { a: 1 }]) assert.equal(parseBrix(v), null, String(v))
})

test('parseMeasuredOn: 여러 날짜 모양 → YYYY-MM-DD', () => {
  assert.equal(parseMeasuredOn('2026-11-20', TODAY), '2026-11-20')
  assert.equal(parseMeasuredOn('2026.11.20', TODAY), '2026-11-20')
  assert.equal(parseMeasuredOn('2026. 11. 20.', TODAY), '2026-11-20')
  assert.equal(parseMeasuredOn('2026년 11월 20일', TODAY), '2026-11-20')
  assert.equal(parseMeasuredOn('2026/1/5', TODAY), '2026-01-05')
  assert.equal(parseMeasuredOn(TODAY, TODAY), TODAY)
})

test('parseMeasuredOn: 없는 날짜·미래·2000년 전은 null', () => {
  for (const v of ['2026-02-30', '2026-13-01', '2026-11-28', '2030-01-01', '1999-12-31', '20261120', '', null, 'abc']) {
    assert.equal(parseMeasuredOn(v, TODAY), null, String(v))
  }
})

test('validateCertificate: 맞는 값은 DB 모양으로, 틀린 값은 한국어 오류', () => {
  assert.deepEqual(validateCertificate({ brix: '13.2', measuredOn: '2026.11.20', agency: ' 나주시농업기술센터 ', sampleNote: '' }, TODAY), {
    value: { brix: 13.2, measured_on: '2026-11-20', agency: '나주시농업기술센터', sample_note: null },
  })
  assert.ok(validateCertificate({ brix: '50', measuredOn: '2026-11-20', agency: 'A' }, TODAY).error)
  assert.ok(validateCertificate({ brix: '13', measuredOn: '2026-12-01', agency: 'A' }, TODAY).error)
  assert.ok(validateCertificate({ brix: '13', measuredOn: '2026-11-20', agency: '  ' }, TODAY).error)
  assert.ok(validateCertificate({ brix: '13', measuredOn: '2026-11-20', agency: 'A'.repeat(61) }, TODAY).error)
  assert.ok(validateCertificate({ brix: '13', measuredOn: '2026-11-20', agency: 'A', sampleNote: 'x'.repeat(121) }, TODAY).error)
  assert.ok(validateCertificate(null, TODAY).error)
})

test('normalizeOcr: AI 값 정리 — 말이 안 되는 칸은 비움, 시료 여러 개면 목록', () => {
  const r = normalizeOcr(
    {
      brix: '',
      measured_on: '2026.11.20',
      agency: '나주시농업기술센터',
      sample_note: '신고배',
      samples: [{ name: '1번', brix: '13.2' }, { name: '2번', brix: '12.8°Bx' }, { name: '이상', brix: '99' }],
      not_certificate: false,
    },
    TODAY,
  )
  assert.deepEqual(r.fields, { brix: '13.2', measuredOn: '2026-11-20', agency: '나주시농업기술센터', sampleNote: '신고배' })
  assert.deepEqual(r.samples, [{ name: '1번', brix: 13.2 }, { name: '2번', brix: 12.8 }])
  assert.equal(r.notCertificate, false)

  const bad = normalizeOcr({ brix: '85', measured_on: '2027-01-01', agency: '', sample_note: '', samples: [], not_certificate: true }, TODAY)
  assert.deepEqual(bad.fields, { brix: '', measuredOn: '', agency: '', sampleNote: '' })
  assert.equal(bad.notCertificate, true)
  assert.deepEqual(normalizeOcr(null, TODAY).fields, { brix: '', measuredOn: '', agency: '', sampleNote: '' })
})

test('toBrixView: DB 행 → 화면 값 (빠진 값이면 null)', () => {
  assert.deepEqual(toBrixView({ brix: '13.0', measured_on: '2026-11-20', agency: 'A', sample_note: null }), {
    brix: '13.0',
    measuredOn: '2026-11-20',
    agency: 'A',
    sampleNote: '',
  })
  assert.equal(toBrixView(null), null)
  assert.equal(toBrixView({ brix: 13, measured_on: null, agency: 'A' }), null)
})

test('decodeDocument: JPG·PNG 내용만, 사진인 척한 파일·webp는 거절', () => {
  assert.equal(decodeDocument(JPG).ext, 'jpg')
  const html = `data:image/jpeg;base64,${Buffer.from('<html><script>1</script>').toString('base64')}`
  assert.ok(decodeDocument(html).error)
  assert.ok(decodeDocument('data:image/webp;base64,UklGRgAAAABXRUJQ').error)
  assert.ok(decodeDocument('data:text/html;base64,PGh0bWw+').error)
  assert.ok(decodeDocument(123).error)
})

// ── DB를 거치는 부분 (가짜 DB) ──

let db
let brixTable // product_brix_certificates 표가 돌려줄 값
let owner
beforeEach(() => {
  brixTable = () => ({ data: null, error: null })
  owner = SELLER.id
  db = fakeDb((s) => {
    if (s.table === 'user_roles') return { data: [{ role: 'seller' }], error: null }
    if (s.table === 'seller_profiles') return { data: [{ status: 'active' }], error: null }
    if (s.table === 'products') return { data: [{ id: PRODUCT, seller_id: owner }], error: null }
    if (s.table === 'product_brix_certificates') return brixTable(s)
    if (s.rpc === 'take_api_quota') return { data: true, error: null }
    if (s.bucket) return { data: {}, error: null }
    return { data: [], error: null }
  })
  globalThis.__db = db.client
  globalThis.__serverUser = SELLER
})

const post = (body) => POST(nextRequest('/api/products/brix', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }))
const saveBody = (over = {}) => ({ action: 'save', productId: PRODUCT, brix: '13.2', measuredOn: '2026-11-20', agency: '나주시농업기술센터', image: JPG, ...over })

test('상품 상세: 표가 아직 없으면(0040 적용 전) null — 상세 화면은 그대로', async () => {
  brixTable = () => MISSING
  assert.equal(await getProductBrix(PRODUCT), null)
})

test('상품 상세: 어떤 DB 오류여도 null (페이지가 깨지지 않음)', async () => {
  brixTable = () => ({ data: null, error: { code: '57014', message: 'timeout' } })
  assert.equal(await getProductBrix(PRODUCT), null)
  globalThis.__db = null
  assert.equal(await getProductBrix(PRODUCT), null)
})

test('상품 상세: 성적서가 있으면 화면 값', async () => {
  brixTable = () => ({ data: { brix: 13.2, measured_on: '2026-11-20', agency: '나주시농업기술센터', sample_note: '신고배' }, error: null })
  assert.deepEqual(await getProductBrix(PRODUCT), { brix: '13.2', measuredOn: '2026-11-20', agency: '나주시농업기술센터', sampleNote: '신고배' })
})

test('API: 로그인 안 하면 GET·POST·DELETE 모두 401', async () => {
  globalThis.__serverUser = null
  assert.equal((await GET(nextRequest(`/api/products/brix?productId=${PRODUCT}`))).status, 401)
  assert.equal((await post(saveBody())).status, 401)
  assert.equal((await post({ action: 'read', image: JPG })).status, 401)
  assert.equal((await DELETE(nextRequest(`/api/products/brix?productId=${PRODUCT}`, { method: 'DELETE' }))).status, 401)
})

test('API: 남의 상품은 저장·지우기·보기 403, DB에 쓰지 않음', async () => {
  owner = OTHERS
  assert.equal((await post(saveBody())).status, 403)
  assert.equal((await DELETE(nextRequest(`/api/products/brix?productId=${PRODUCT}`, { method: 'DELETE' }))).status, 403)
  assert.equal((await GET(nextRequest(`/api/products/brix?productId=${PRODUCT}`))).status, 403)
  assert.ok(!db.log.some((s) => s.table === 'product_brix_certificates' || s.bucket))
})

test('API: 이상한 값은 400 (당도 범위·미래 날짜·사진 아님·action 없음)', async () => {
  for (const body of [
    saveBody({ brix: '45' }),
    saveBody({ measuredOn: '2099-01-01' }),
    saveBody({ agency: '' }),
    saveBody({ image: `data:image/jpeg;base64,${Buffer.from('<svg/>').toString('base64')}` }),
    saveBody({ image: { evil: true } }),
    { action: 'read', image: 'data:text/html;base64,PGh0bWw+' },
    { action: 'read' },
    { action: 'approve' },
  ]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body).slice(0, 80))
  }
  assert.ok(!db.log.some((s) => s.table === 'product_brix_certificates' && (has(s, 'upsert') || has(s, 'delete'))))
})

test('API: 표가 아직 없으면 저장·지우기는 503 안내, 보기는 ready:false (500 아님)', async () => {
  brixTable = () => MISSING
  const saved = await post(saveBody())
  assert.equal(saved.status, 503)
  assert.match((await saved.json()).error, /준비/)
  assert.equal((await DELETE(nextRequest(`/api/products/brix?productId=${PRODUCT}`, { method: 'DELETE' }))).status, 503)
  const got = await GET(nextRequest(`/api/products/brix?productId=${PRODUCT}`))
  assert.equal(got.status, 200)
  assert.deepEqual(await got.json(), { ready: false, certificate: null, hasDocument: false })
  // 표가 없으면 사진도 올리지 않음
  assert.ok(!db.log.some((s) => s.bucket && has(s, 'upload')))
})

test('API: 저장 — 사진을 본인 폴더에 올리고 확인한 값만 upsert', async () => {
  brixTable = (s) =>
    has(s, 'upsert')
      ? { data: { brix: 13.2, measured_on: '2026-11-20', agency: '나주시농업기술센터', sample_note: null }, error: null }
      : { data: null, error: null }
  const res = await post(saveBody({ brix: '13,2 °Bx', measuredOn: '2026.11.20', seller_id: OTHERS }))
  assert.equal(res.status, 200)
  assert.deepEqual((await res.json()).certificate, { brix: '13.2', measuredOn: '2026-11-20', agency: '나주시농업기술센터', sampleNote: '' })

  const upload = db.log.find((s) => s.bucket === 'seller-documents' && has(s, 'upload'))
  assert.ok(upload)
  assert.match(upload.calls.find(([m]) => m === 'upload')[1][0], new RegExp(`^${SELLER.id}/brix/${PRODUCT}/\\d+\\.jpg$`))
  const row = db.log.find((s) => s.table === 'product_brix_certificates' && has(s, 'upsert')).calls.find(([m]) => m === 'upsert')[1][0]
  assert.equal(row.seller_id, SELLER.id) // 요청이 보낸 seller_id는 무시
  assert.equal(row.brix, 13.2)
  assert.equal(row.measured_on, '2026-11-20')
})

test('API: 처음 저장인데 사진이 없으면 400', async () => {
  const res = await post(saveBody({ image: undefined }))
  assert.equal(res.status, 400)
})

test('API: 읽기 — 한도에 걸리면 429, AI를 부르지 않음', async () => {
  db = fakeDb((s) => {
    if (s.table === 'user_roles') return { data: [{ role: 'seller' }], error: null }
    if (s.table === 'seller_profiles') return { data: [{ status: 'active' }], error: null }
    if (s.rpc === 'take_api_quota') return { data: false, error: null }
    return { data: [], error: null }
  })
  globalThis.__db = db.client
  assert.equal((await post({ action: 'read', image: JPG })).status, 429)
})
