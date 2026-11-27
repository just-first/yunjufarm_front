import 'server-only'
import {
  DEFAULT_EMBEDDING_MODEL,
  EMBEDDING_MODELS,
  FEATURE_MODELS,
  MODELS,
} from '@/lib/ai/models.js'
import { getKeyUsage } from '@/lib/ai/openrouter.js'
import { getModelPrices } from '@/lib/ai/pricing.js'
import { db, must } from '@/lib/db/supabase.js'

// 관리자 → 사용량. AI 비용과 호출 수를 모읍니다.
//
//   비용   OpenRouter 키 사용 금액(실제 청구, 달러) → 원으로 환산. 월·일은 OpenRouter 기준(UTC)입니다.
//   호출   상추봇 상담은 chat_messages(source: ai = AI가 답함, cache·knowledge = 저장된 답으로 무료),
//          상품 소개 문구·표시사항 읽기·레시피·말로 채우기·사진 정리는 하루 호출 통계(ai_usage_daily, 0026)에서 셉니다.
//          (호출 한도 칸 api_quota는 2일 뒤 지워져 달 단위로 셀 수 없습니다)
//
// 예산·환율은 .env.local에서 바꿀 수 있습니다.
//   AI_MONTHLY_BUDGET_KRW (기본 150000) · AI_USD_KRW (기본 1400) · AI_BUDGET_WARN_AT (기본 0.8)

const envNumber = (name, fallback) => {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export const FEATURES = [
  { key: 'chatAi', label: '상추봇 상담 (AI 답변)' },
  { key: 'chatSaved', label: '상추봇 상담 (저장된 답변 · 무료)', free: true },
  { key: 'copy', label: '상품 소개 문구' },
  { key: 'label', label: '표시사항 사진 읽기' },
  { key: 'brix', label: '당도 성적서 읽기' },
  { key: 'recipe', label: '레시피 쓰기' },
  { key: 'voice', label: '말로 상품 채우기' },
  { key: 'photoLayout', label: '사진 정리·배치' },
]
const QUOTA_FEATURES = ['copy', 'label', 'brix', 'recipe', 'voice', 'photoLayout']

// 기능별 모델·요금표. 가격은 OpenRouter 실시간 값, 못 받으면 models.js에 적어 둔 값을 씁니다.
const PRICED_FEATURES = [
  { key: 'chat', label: '상추봇 상담', alias: FEATURE_MODELS.chat },
  { key: 'search', label: '상추봇 검색 (문장 → 벡터)', alias: DEFAULT_EMBEDDING_MODEL, embedding: true },
  { key: 'copy', label: '상품 소개 문구', alias: FEATURE_MODELS.copy },
  { key: 'label', label: '표시사항 사진 읽기', alias: FEATURE_MODELS.label },
  { key: 'brix', label: '당도 성적서 읽기', alias: FEATURE_MODELS.brix },
  { key: 'recipe', label: '레시피 쓰기', alias: FEATURE_MODELS.recipe },
  { key: 'voice', label: '말로 상품 채우기', alias: FEATURE_MODELS.voice },
  { key: 'photoLayout', label: '사진 정리·배치', alias: FEATURE_MODELS.photoLayout },
  { key: 'claimCheck', label: '효능·과장 표현 검사 (말로 채우기 안)', alias: FEATURE_MODELS.claimCheck },
]

// models.js의 price 글자('$2.00 / $10.00 per M', '$0.15 per M', '무료')를 숫자로 바꿉니다.
function presetPrice(price = '') {
  if (price === '무료') return { inputUsd: 0, outputUsd: 0 }
  const [input, output] = [...price.matchAll(/\$([\d.]+)/g)].map((m) => Number(m[1]))
  return { inputUsd: input ?? null, outputUsd: output ?? null }
}

async function modelPricing() {
  const rows = PRICED_FEATURES.map((f) => {
    const preset = (f.embedding ? EMBEDDING_MODELS : MODELS)[f.alias]
    return {
      ...f,
      aliasLabel: preset?.label ?? f.alias,
      modelId: preset?.id ?? f.alias,
      fallbacks: preset?.fallbacks ?? [],
      preset: presetPrice(preset?.price),
    }
  })
  let live = null
  let priceError = null
  try {
    live = await getModelPrices(rows.flatMap((r) => [r.modelId, ...r.fallbacks]))
  } catch (error) {
    console.error('[admin] OpenRouter 모델 가격을 읽지 못했습니다', error.message)
    priceError = error.message
  }
  const priceOf = (id, fallback) => {
    const p = live?.[id]
    return p ? { inputUsd: p.inputUsd, outputUsd: p.outputUsd, live: true } : { ...fallback, live: false }
  }
  return {
    priceError,
    pricing: rows.map((r) => ({
      key: r.key,
      label: r.label,
      aliasLabel: r.aliasLabel,
      modelId: r.modelId,
      modelName: live?.[r.modelId]?.name ?? r.modelId,
      embedding: Boolean(r.embedding),
      ...priceOf(r.modelId, r.preset),
      fallbacks: r.fallbacks.map((id) => ({
        modelId: id,
        modelName: live?.[id]?.name ?? id,
        ...priceOf(id, { inputUsd: null, outputUsd: null }),
      })),
    })),
  }
}

const KST_OFFSET_MS = 9 * 3600_000
const koreaDay = (iso) => new Date(new Date(iso).getTime() + KST_OFFSET_MS).toISOString().slice(0, 10)
const emptyCounts = () => Object.fromEntries(FEATURES.map((f) => [f.key, 0]))
const paidCalls = (c) => FEATURES.filter((f) => !f.free).reduce((sum, f) => sum + c[f.key], 0)

/** 한국 날짜 기준 이번 달 1일, 지난달 1일, 14일 전 (UTC ISO) */
function ranges(now) {
  const k = new Date(now.getTime() + KST_OFFSET_MS)
  const y = k.getUTCFullYear()
  const m = k.getUTCMonth()
  const startOf = (yy, mm) => new Date(Date.UTC(yy, mm, 1) - KST_OFFSET_MS)
  const today = new Date(Date.UTC(y, m, k.getUTCDate()) - KST_OFFSET_MS)
  return {
    monthStart: startOf(y, m),
    lastMonthStart: startOf(y, m - 1),
    daysStart: new Date(today.getTime() - 13 * 86_400_000),
    todayKey: koreaDay(now),
    dayOfMonth: k.getUTCDate() - 1 + (k.getUTCHours() * 60 + k.getUTCMinutes()) / 1440,
    daysInMonth: new Date(Date.UTC(y, m + 1, 0)).getUTCDate(),
    monthLabel: `${m + 1}월 1일 ~ ${k.getUTCDate()}일`,
  }
}

async function readCounts(since) {
  const [chats, quotas] = await Promise.all([
    db().from('chat_messages').select('source, created_at').gte('created_at', since.toISOString()).then(must),
    db()
      .from('ai_usage_daily')
      .select('day, feature, calls')
      .in('feature', QUOTA_FEATURES)
      .gte('day', koreaDay(since))
      .then(must),
  ])
  const events = [
    ...chats.map((c) => ({ at: c.created_at, key: c.source === 'ai' ? 'chatAi' : 'chatSaved', n: 1 })),
    // day는 한국 날짜라 그날 0시(한국)로 바꿉니다.
    ...quotas.map((q) => ({ at: `${q.day}T00:00:00+09:00`, key: q.feature, n: q.calls })),
  ]
  return events
}

export async function getAiUsageReport(now = new Date()) {
  const r = ranges(now)
  const monthlyBudget = envNumber('AI_MONTHLY_BUDGET_KRW', 150_000)
  const usdKrw = envNumber('AI_USD_KRW', 1400)
  const warnAt = Math.min(envNumber('AI_BUDGET_WARN_AT', 0.8), 1)

  const [events, key, { pricing, priceError }] = await Promise.all([
    readCounts(r.lastMonthStart < r.daysStart ? r.lastMonthStart : r.daysStart),
    getKeyUsage().catch((error) => {
      console.error('[admin] OpenRouter 사용량을 읽지 못했습니다', error.message)
      return { error: error.message }
    }),
    modelPricing(),
  ])

  const month = emptyCounts()
  const lastMonth = emptyCounts()
  const days = new Map()
  for (let i = 0; i < 14; i += 1) days.set(koreaDay(new Date(r.daysStart.getTime() + i * 86_400_000)), emptyCounts())
  for (const e of events) {
    const t = new Date(e.at).getTime()
    if (t >= r.monthStart.getTime()) month[e.key] += e.n
    else if (t >= r.lastMonthStart.getTime()) lastMonth[e.key] += e.n
    const day = days.get(koreaDay(e.at))
    if (day) day[e.key] += e.n
  }

  const cost = key.error
    ? null
    : {
        monthKrw: Math.round(key.monthlyUsd * usdKrw),
        todayKrw: Math.round(key.dailyUsd * usdKrw),
        monthUsd: key.monthlyUsd,
        totalUsd: key.totalUsd,
        limitUsd: key.limitUsd,
        remainingUsd: key.remainingUsd,
      }
  const projectedCost = cost ? Math.round((cost.monthKrw / Math.max(r.dayOfMonth, 1)) * r.daysInMonth) : null

  return {
    monthlyBudget,
    warnAt,
    usdKrw,
    monthLabel: r.monthLabel,
    todayKey: r.todayKey.slice(5),
    cost,
    costError: key.error ?? null,
    projectedCost,
    month,
    lastMonth,
    monthCalls: paidCalls(month),
    lastMonthCalls: paidCalls(lastMonth),
    projectedCalls: Math.round((paidCalls(month) / Math.max(r.dayOfMonth, 1)) * r.daysInMonth),
    daily: [...days].map(([date, c]) => ({ date: date.slice(5), calls: paidCalls(c), saved: c.chatSaved })),
    features: FEATURES,
    // 이번 달 실제 비용 ÷ 이번 달 AI 호출 수 (상추봇 검색 비용도 포함된 평균)
    costPerCall: cost && paidCalls(month) > 0 ? Math.round(cost.monthKrw / paidCalls(month)) : null,
    pricing,
    priceError,
  }
}
