// 당도 성적서 값 확인·정리 (서버·화면·시험 공용, DB를 부르지 않습니다)
//
// AI가 결과지에서 읽은 값도, 판매자가 고쳐 보낸 값도 모두 여기를 거쳐야 저장됩니다.
// AI 값을 그대로 믿지 않고 판매자가 확인한 값만 저장한다는 원칙 — 여기서는 "말이 되는 값인지"만 봅니다.

export const BRIX_MIN = 0
export const BRIX_MAX = 40
export const AGENCY_MAX = 60
export const SAMPLE_NOTE_MAX = 120
// 상세 화면에 함께 보이는 문구. 그 날 그 시료를 잰 값이지 모든 상품의 보장값이 아니라는 뜻입니다.
export const BRIX_BASIS = '이 날 잰 이 시료 기준'

const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

/** '13.2', '13,2 °Bx', 13.2 → 13.2 (소수 한 자리). 범위 밖이거나 숫자가 아니면 null */
export function parseBrix(value) {
  if (value === null || value === undefined || value === '') return null
  const text = typeof value === 'number' ? String(value) : oneLine(value).replace(',', '.')
  const match = text.match(/^(\d{1,2}(?:\.\d+)?)\s*(?:°?\s*(?:brix|bx)|%|도)?$/i)
  if (!match) return null
  const n = Math.round(Number(match[1]) * 10) / 10
  return Number.isFinite(n) && n >= BRIX_MIN && n <= BRIX_MAX ? n : null
}

/** 한국 시각 오늘 'YYYY-MM-DD' */
export const todayKst = (now = new Date()) => new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10)

/**
 * '2026-11-20', '2026.11.20', '2026. 11. 20.', '2026년 11월 20일', '2026/11/20' → '2026-11-20'.
 * 없는 날짜(2월 30일)·미래 날짜·2000년 전은 null
 */
export function parseMeasuredOn(value, today = todayKst()) {
  const match = oneLine(value).match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/)
  if (!match) return null
  const [y, m, d] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  const iso = date.toISOString().slice(0, 10)
  return iso >= '2000-01-01' && iso <= today ? iso : null
}

/**
 * 저장하기 전에 확인합니다.
 * @param {{brix, measuredOn, agency, sampleNote}} input 판매자가 확인한 값
 * @returns {{ value: {brix:number, measured_on:string, agency:string, sample_note:string|null} } | { error: string }}
 */
export function validateCertificate(input, today = todayKst()) {
  const brix = parseBrix(input?.brix)
  if (brix === null) return { error: `당도는 ${BRIX_MIN}~${BRIX_MAX} 사이 숫자로 적어 주세요. (예: 13.2)` }
  const measuredOn = parseMeasuredOn(input?.measuredOn, today)
  if (!measuredOn) return { error: '측정한 날짜를 2026-11-20처럼 적어 주세요. 오늘 이후 날짜는 안 돼요.' }
  const agency = oneLine(input?.agency)
  if (!agency) return { error: '측정한 기관 이름을 적어 주세요. (예: ○○군농업기술센터)' }
  if (agency.length > AGENCY_MAX) return { error: `기관 이름은 ${AGENCY_MAX}자까지 적을 수 있어요.` }
  const sampleNote = oneLine(input?.sampleNote)
  if (sampleNote.length > SAMPLE_NOTE_MAX) return { error: `시료 설명은 ${SAMPLE_NOTE_MAX}자까지 적을 수 있어요.` }
  return { value: { brix, measured_on: measuredOn, agency, sample_note: sampleNote || null } }
}

/**
 * AI가 읽은 값(JSON)을 화면 칸 값으로 바꿉니다. 못 읽었거나 말이 안 되는 칸은 빈 문자열.
 * samples: 결과지에 시료가 여러 개면 [{ name, brix }] — 판매자가 고릅니다.
 */
export function normalizeOcr(raw, today = todayKst()) {
  const samples = (Array.isArray(raw?.samples) ? raw.samples : [])
    .map((s) => ({ name: oneLine(s?.name).slice(0, SAMPLE_NOTE_MAX), brix: parseBrix(s?.brix) }))
    .filter((s) => s.brix !== null)
    .slice(0, 10)
  const brix = parseBrix(raw?.brix) ?? samples[0]?.brix ?? null
  return {
    fields: {
      brix: brix === null ? '' : String(brix),
      measuredOn: parseMeasuredOn(raw?.measured_on, today) ?? '',
      agency: oneLine(raw?.agency).slice(0, AGENCY_MAX),
      sampleNote: oneLine(raw?.sample_note).slice(0, SAMPLE_NOTE_MAX),
    },
    samples: samples.length > 1 ? samples : [],
    notCertificate: raw?.not_certificate === true,
  }
}

/** DB 행 → 화면 값 { brix: '13.2', measuredOn, agency, sampleNote } (없으면 null) */
export function toBrixView(row) {
  if (!row) return null
  const brix = parseBrix(row.brix)
  if (brix === null || !row.measured_on || !row.agency) return null
  return {
    brix: brix.toFixed(1),
    measuredOn: String(row.measured_on).slice(0, 10),
    agency: row.agency,
    sampleNote: row.sample_note || '',
  }
}
