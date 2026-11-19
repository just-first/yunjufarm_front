import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { MISSING_COLUMN } from '@/lib/content/home.js'

// 관리자 콘텐츠 관리(메인 배너·팝업·메인 섹션·공지·FAQ·설문)를 읽고 씁니다.
// 화면에서 쓰는 이름(order·visible·image 등)과 DB 칸 이름이 달라 여기서 바꿔 줍니다.
// 쓰기 함수는 { item } 또는 { error, status }를 돌려줍니다.

export const SECTION_LABELS = { season: '제철 상품', processed: '가공식품', farmers: '농가 소개', join: '입점 안내' }
export const SURVEY_TYPES = ['single', 'multiple']
export const MAX_OPTIONS = 8

const koreaDate = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : '')
const DATE = /^\d{4}-\d{2}-\d{2}$/
const LINK = /^(\/|https?:\/\/)\S*$/

const fail = (error, status = 400) => ({ error, status })

// 글자 칸 하나를 다듬어 확인합니다. 통과하면 다듬은 값, 아니면 { error }
function text(value, label, { max, required = true } = {}) {
  const v = typeof value === 'string' ? value.trim() : ''
  if (required && !v) return { error: `${label}을(를) 입력해 주세요.` }
  if (v.length > max) return { error: `${label}은(는) ${max.toLocaleString('ko-KR')}자까지 넣을 수 있어요.` }
  return { value: v }
}

// 여러 칸을 한꺼번에 확인합니다. specs: { 칸: [값, 이름, 옵션] }
function texts(specs) {
  const out = {}
  for (const [key, args] of Object.entries(specs)) {
    const r = text(...args)
    if (r.error) return { error: r.error }
    out[key] = r.value
  }
  return { values: out }
}

const nextOrder = async (table) => {
  const rows = must(await db().from(table).select('sort_order').order('sort_order', { ascending: false }).limit(1))
  return (rows[0]?.sort_order ?? 0) + 1
}

// ---- 메인 배너 ----

const BANNER_COLUMNS = 'id, title, subtitle, image_url, video_url, link, sort_order, active, starts_at, ends_at'
// 0031(배너 영상)을 아직 적용하지 않은 DB에서 읽을 때 쓰는 칸 (video_url 없음)
const BANNER_COLUMNS_BEFORE_VIDEO = BANNER_COLUMNS.replace(' video_url,', '')

const toBanner = (b) => ({
  id: b.id,
  title: b.title ?? '',
  subtitle: b.subtitle ?? '',
  image: b.image_url,
  video: b.video_url ?? '',
  link: b.link ?? '',
  order: b.sort_order,
  active: b.active,
  startsAt: koreaDate(b.starts_at),
  endsAt: koreaDate(b.ends_at),
})

function bannerRow(body) {
  const { error, values } = texts({
    title: [body.title, '제목', { max: 60 }],
    subtitle: [body.subtitle, '부제목', { max: 120, required: false }],
    image_url: [body.image, '대표 사진', { max: 500 }],
    video_url: [body.video, '영상', { max: 500, required: false }],
    link: [body.link, '링크', { max: 500 }],
  })
  if (error) return { error }
  if (![values.image_url, values.link, values.video_url || '/'].every((v) => LINK.test(v))) {
    return { error: '사진·영상·링크는 /로 시작하는 주소나 http(s) 주소로 넣어 주세요.' }
  }
  const period = periodRow(body)
  if (period.error) return period
  return { row: { ...values, subtitle: values.subtitle || null, video_url: values.video_url || null, ...period.row } }
}

// ---- 메인 팝업 (0030) ----

const POPUP_COLUMNS = 'id, title, body, image_url, link, link_label, sort_order, active, starts_at, ends_at'

const toPopup = (p) => ({
  id: p.id,
  title: p.title,
  body: p.body ?? '',
  image: p.image_url ?? '',
  link: p.link ?? '',
  linkLabel: p.link_label ?? '',
  order: p.sort_order,
  active: p.active,
  startsAt: koreaDate(p.starts_at),
  endsAt: koreaDate(p.ends_at),
})

// 제목만 꼭 넣습니다. 사진·본문·링크는 고르는 대로(사진만 있는 팝업, 글만 있는 팝업 모두 됩니다).
function popupRow(body) {
  const { error, values } = texts({
    title: [body.title, '제목', { max: 60 }],
    body: [body.body, '본문', { max: 500, required: false }],
    image_url: [body.image, '이미지', { max: 500, required: false }],
    link: [body.link, '링크', { max: 500, required: false }],
    link_label: [body.linkLabel, '링크 버튼 글자', { max: 20, required: false }],
  })
  if (error) return { error }
  if (!values.body && !values.image_url) return { error: '본문이나 사진 중 하나는 넣어 주세요.' }
  if ((values.image_url && !LINK.test(values.image_url)) || (values.link && !LINK.test(values.link))) {
    return { error: '이미지·링크는 /로 시작하는 주소나 http(s) 주소로 넣어 주세요.' }
  }
  if (values.link_label && !values.link) return { error: '링크 버튼 글자를 쓰려면 링크도 넣어 주세요.' }
  const period = periodRow(body)
  if (period.error) return period
  return {
    row: {
      title: values.title,
      body: values.body || null,
      image_url: values.image_url || null,
      link: values.link || null,
      link_label: values.link_label || null,
      ...period.row,
    },
  }
}

// 노출 기간(배너·팝업 공용). 한국 날짜 기준으로 시작일 0시부터 종료일 끝까지 보입니다.
function periodRow(body) {
  const startsAt = body.startsAt || ''
  const endsAt = body.endsAt || ''
  if ((startsAt && !DATE.test(startsAt)) || (endsAt && !DATE.test(endsAt))) return { error: '노출 기간 형식이 잘못됐어요.' }
  if (startsAt && endsAt && startsAt > endsAt) return { error: '노출 시작일이 종료일보다 늦어요.' }
  return {
    row: {
      starts_at: startsAt ? `${startsAt}T00:00:00+09:00` : null,
      ends_at: endsAt ? `${endsAt}T23:59:59.999+09:00` : null,
    },
  }
}

// ---- 메인 섹션 ----

const SECTION_COLUMNS = 'id, kind, title, sort_order, active'

const toSection = (s) => ({
  id: s.id,
  kind: s.kind,
  title: s.title ?? SECTION_LABELS[s.kind] ?? s.kind,
  type: SECTION_LABELS[s.kind] ?? s.kind,
  order: s.sort_order,
  visible: s.active,
})

// ---- 공지 ----

const NOTICE_COLUMNS = 'id, title, body, pinned, published_at, created_at'

// published_at이 있으면 손님에게 보이는 공지입니다.
const toNotice = (n) => ({
  id: n.id,
  title: n.title,
  body: n.body ?? '',
  pinned: n.pinned,
  visible: Boolean(n.published_at),
  createdAt: koreaDate(n.created_at),
})

function noticeRow(body) {
  const { error, values } = texts({
    title: [body.title, '제목', { max: 100 }],
    body: [body.body, '본문', { max: 20_000 }],
  })
  if (error) return { error }
  return { row: { ...values, pinned: Boolean(body.pinned) } }
}

// ---- FAQ ----

const FAQ_COLUMNS = 'id, category, question, answer, sort_order'

const toFaq = (f) => ({ id: f.id, category: f.category ?? '기타', question: f.question, answer: f.answer, order: f.sort_order })

function faqRow(body) {
  const { error, values } = texts({
    category: [body.category, '분류', { max: 20 }],
    question: [body.question, '질문', { max: 200 }],
    answer: [body.answer, '답변', { max: 5_000 }],
  })
  return error ? { error } : { row: values }
}

// ---- 설문 ----

export async function listSurveys() {
  const [surveys, options, responses] = await Promise.all([
    db().from('surveys').select('id, question, type, active').then(must),
    db().from('survey_options').select('id, survey_id, label, sort_order').order('sort_order').then(must),
    db().from('survey_responses').select('option_id').then(must),
  ])
  const counts = new Map()
  for (const r of responses) counts.set(r.option_id, (counts.get(r.option_id) ?? 0) + 1)
  return surveys.map((s) => ({
    id: s.id,
    question: s.question,
    type: s.type,
    active: s.active,
    options: options
      .filter((o) => o.survey_id === s.id)
      .map((o) => ({ id: o.id, label: o.label, count: counts.get(o.id) ?? 0 })),
  }))
}

const getSurvey = async (id) => (await listSurveys()).find((s) => s.id === id) ?? null

// options: [{ id?, label }] — id가 있으면 기존 선택지(응답 수 유지), 없으면 새 선택지
function surveyInput(body) {
  const q = text(body.question, '질문', { max: 200 })
  if (q.error) return { error: q.error }
  if (!SURVEY_TYPES.includes(body.type)) return { error: '응답 방식을 골라 주세요.' }
  const options = Array.isArray(body.options) ? body.options : []
  if (options.length < 2 || options.length > MAX_OPTIONS) return { error: `선택지는 2~${MAX_OPTIONS}개여야 해요.` }
  const cleaned = []
  for (const o of options) {
    const label = text(o?.label, '선택지', { max: 50 })
    if (label.error) return { error: label.error }
    cleaned.push({ id: typeof o.id === 'string' ? o.id : null, label: label.value })
  }
  if (new Set(cleaned.map((o) => o.label)).size !== cleaned.length) return { error: '같은 이름의 선택지가 있어요.' }
  return { survey: { question: q.value, type: body.type }, options: cleaned }
}

// 선택지를 화면에서 보낸 목록과 똑같이 맞춥니다. 빠진 선택지는 응답과 함께 지워집니다.
async function syncOptions(surveyId, options) {
  const current = must(await db().from('survey_options').select('id').eq('survey_id', surveyId))
  const keep = new Set(options.filter((o) => o.id).map((o) => o.id))
  const known = new Set(current.map((o) => o.id))
  if ([...keep].some((id) => !known.has(id))) return fail('선택지가 바뀌었어요. 새로고침 후 다시 저장해 주세요.', 409)

  const removed = current.filter((o) => !keep.has(o.id)).map((o) => o.id)
  if (removed.length) must(await db().from('survey_options').delete().in('id', removed))
  await Promise.all(
    options.map((o, i) =>
      o.id
        ? db().from('survey_options').update({ label: o.label, sort_order: i + 1 }).eq('id', o.id).then(must)
        : db().from('survey_options').insert({ survey_id: surveyId, label: o.label, sort_order: i + 1 }).then(must),
    ),
  )
  return null
}

// ---- 종류별 설정 ----

const KINDS = {
  banners: { table: 'banners', columns: BANNER_COLUMNS, toView: toBanner, toRow: bannerRow, toggle: (on) => ({ active: on }), ordered: true },
  popups: { table: 'popups', columns: POPUP_COLUMNS, toView: toPopup, toRow: popupRow, toggle: (on) => ({ active: on }), ordered: true },
  sections: { table: 'home_sections', columns: SECTION_COLUMNS, toView: toSection, toggle: (on) => ({ active: on }), ordered: true },
  notices: {
    table: 'notices',
    columns: NOTICE_COLUMNS,
    toView: toNotice,
    toRow: noticeRow,
    toggle: (on) => ({ published_at: on ? new Date().toISOString() : null }),
  },
  faqs: { table: 'faqs', columns: FAQ_COLUMNS, toView: toFaq, toRow: faqRow, ordered: true },
  surveys: { table: 'surveys', toggle: (on) => ({ active: on }) },
}

export const isContentKind = (kind) => Object.hasOwn(KINDS, kind)

async function listKind(kind) {
  const k = KINDS[kind]
  const read = (columns) => {
    const query = db().from(k.table).select(columns)
    return k.ordered ? query.order('sort_order') : query.order('created_at', { ascending: false })
  }
  let result = await read(k.columns)
  // 배너 영상 칸(0031)이 아직 없는 DB에서도 콘텐츠 관리는 열리게 합니다. 영상을 저장하려면 0031을 적용해야 합니다.
  if (kind === 'banners' && result.error?.code === MISSING_COLUMN) result = await read(BANNER_COLUMNS_BEFORE_VIDEO)
  return must(result).map(k.toView)
}

/** 관리자 화면에 필요한 콘텐츠를 한 번에 읽습니다. */
export async function listContent() {
  const [banners, homeSections, notices, faqs, surveys] = await Promise.all([
    listKind('banners'),
    listKind('sections'),
    listKind('notices'),
    listKind('faqs'),
    listSurveys(),
  ])
  // 팝업은 따로 읽습니다. 팝업 표(0030)를 아직 DB에 적용하지 않았어도 나머지 콘텐츠 관리는 열리게 합니다.
  let popups = []
  let popupsError = null
  try {
    popups = await listKind('popups')
  } catch (error) {
    console.error('[admin] 팝업을 읽지 못했습니다', error.message)
    popupsError = error.message.replace(/^Supabase: /, '')
  }
  return { banners, popups, popupsError, homeSections, notices, faqs, surveys }
}

/** 새 항목. 배너·팝업·설문은 확인 전에 노출되지 않게 꺼진 상태로, 공지는 바로 게시합니다. */
export async function createContent(kind, body = {}) {
  if (kind === 'surveys') {
    const input = surveyInput(body)
    if (input.error) return fail(input.error)
    const created = must(await db().from('surveys').insert({ ...input.survey, active: false }).select('id').single())
    const failed = await syncOptions(created.id, input.options)
    return failed ?? { item: await getSurvey(created.id) }
  }

  const k = KINDS[kind]
  if (!k.toRow) return fail('이 항목은 새로 만들 수 없어요.', 405)
  const { error, row } = k.toRow(body)
  if (error) return fail(error)
  if (k.ordered) row.sort_order = await nextOrder(k.table)
  if (kind === 'banners' || kind === 'popups') row.active = false
  if (kind === 'notices') row.published_at = new Date().toISOString()
  return needsVideoMigration(async () => ({ item: k.toView(must(await db().from(k.table).insert(row).select(k.columns).single())) }))
}

// 배너 영상 칸(0031)이 없는 DB에 배너를 쓰면 영어 DB 오류 대신 무엇을 해야 하는지 알려 줍니다.
async function needsVideoMigration(write) {
  try {
    return await write()
  } catch (error) {
    if (error.code !== MISSING_COLUMN) throw error
    return fail('DB에 배너 영상 칸이 아직 없어요. supabase/migrations/0031_banner_video.sql을 먼저 적용해 주세요.', 503)
  }
}

/** 내용 수정 */
export async function editContent(kind, id, body = {}) {
  if (kind === 'surveys') {
    const input = surveyInput(body)
    if (input.error) return fail(input.error)
    const updated = must(await db().from('surveys').update(input.survey).eq('id', id).select('id'))
    if (!updated.length) return fail('없는 설문입니다.', 404)
    const failed = await syncOptions(id, input.options)
    return failed ?? { item: await getSurvey(id) }
  }

  const k = KINDS[kind]
  if (!k.toRow) return fail('이 항목은 내용을 고칠 수 없어요.', 405)
  const { error, row } = k.toRow(body)
  if (error) return fail(error)
  return updateOne(kind, id, row)
}

/** 노출 켜기·끄기 (설문은 진행·중지) */
export async function toggleContent(kind, id, on) {
  const k = KINDS[kind]
  if (!k.toggle) return fail('이 항목은 노출을 바꿀 수 없어요.', 405)
  if (typeof on !== 'boolean') return fail('잘못된 요청입니다.')
  if (kind === 'surveys') {
    const updated = must(await db().from('surveys').update(k.toggle(on)).eq('id', id).select('id'))
    return updated.length ? { item: await getSurvey(id) } : fail('없는 설문입니다.', 404)
  }
  return updateOne(kind, id, k.toggle(on))
}

async function updateOne(kind, id, row) {
  const k = KINDS[kind]
  return needsVideoMigration(async () => {
    const rows = must(await db().from(k.table).update(row).eq('id', id).select(k.columns))
    return rows.length ? { item: k.toView(rows[0]) } : fail('없는 항목입니다. 새로고침해 주세요.', 404)
  })
}

/** 삭제. 설문은 선택지·응답도 함께 지워집니다. (FK cascade) */
export async function deleteContent(kind, id) {
  const k = KINDS[kind]
  if (kind === 'sections') return fail('메인 섹션은 지우지 않고 숨겨 주세요.', 405)
  const rows = must(await db().from(k.table).delete().eq('id', id).select('id'))
  return rows.length ? { item: { id } } : fail('없는 항목입니다. 새로고침해 주세요.', 404)
}

/** 순서 바꾸기. ids: 화면에 보이는 순서 그대로의 전체 id 목록 */
export async function reorderContent(kind, ids) {
  const k = KINDS[kind]
  if (!k.ordered) return fail('이 항목은 순서를 바꿀 수 없어요.', 405)
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return fail('잘못된 요청입니다.')
  const current = must(await db().from(k.table).select('id'))
  const known = new Set(current.map((r) => r.id))
  // 다른 관리자가 그사이 더하거나 지웠으면 덮어쓰지 않습니다.
  if (ids.length !== known.size || ids.some((id) => !known.has(id))) return fail('목록이 바뀌었어요. 새로고침해 주세요.', 409)
  await Promise.all(ids.map((id, i) => db().from(k.table).update({ sort_order: i + 1 }).eq('id', id).then(must)))
  return { items: await listKind(kind) }
}
