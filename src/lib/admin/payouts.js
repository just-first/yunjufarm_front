import 'server-only'
import { createHash } from 'node:crypto'
import { db, must } from '@/lib/db/supabase.js'
import { settlementAction } from '@/lib/admin/orders.js'
import { PAYOUT_ACTIVE, PAYOUT_STATUS, SELLER_PAYABLE, SELLER_PAYOUT_STATUS } from '@/lib/payments/payoutLabels.js'
import {
  buildPayoutItem,
  buildSellerBody,
  cancelPayout,
  getBalance,
  getSeller,
  refSellerIdOf,
  registerSeller,
  requestPayouts,
  TossPayoutError,
  verifyWebhookSignature,
} from '@/lib/payments/tossPayout.js'

// 관리자: 토스 지급대행 (셀러 등록 · 송금 요청 · 취소 · 웹훅 반영). 토스 API는 src/lib/payments/tossPayout.js
// DB 칸은 마이그레이션 0033: seller_profiles.toss_seller_id·payout_status·payout_registered_at,
//                          settlements.payout_id·payout_status·payout_requested_at·payout_error
//
// 흐름: 판매자 관리에서 '토스 셀러 등록' → 정산 관리에서 정산을 골라 '토스로 송금 요청'
//      → 토스가 payout.changed 웹훅으로 COMPLETED를 보내면 정산을 '지급 완료'로 바꿉니다(settlementAction 'pay').
// 이 파일의 함수는 지급대행이 켜져 있을 때(payoutEnabled)만 라우트에서 부릅니다.

const fail = (error, status = 400) => ({ error, status })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY = 86_400_000
/** 이체 내역에 보일 적요 (최대 7자) */
const DESCRIPTION = '윤주농장정산'

const kst = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : null)
const kstDay = (date) => new Date(date).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const sha = (v) => createHash('sha256').update(v).digest('hex')
const tossMessage = (err) => `${err.message} (${err.code}${err.traceId ? ` · traceId ${err.traceId}` : ''})`

/** 토스 Payout 상태 → DB 칸에 넣을 수 있는 값 (REJECTED는 토스도 FAILED로 알립니다) */
const toPayoutStatus = (s) => (s === 'REJECTED' ? 'FAILED' : s === 'DELETED' ? 'CANCELED' : PAYOUT_STATUS[s] ? s : null)
const toSellerStatus = (s) => (SELLER_PAYOUT_STATUS[s] ? s : null)
const errorText = (e) => (e ? [e.message, e.code && `(${e.code})`].filter(Boolean).join(' ') || JSON.stringify(e) : null)

/** 정산 화면에 덮어쓸 송금 칸 */
const payoutView = (s) => ({
  id: s.id,
  status: s.status,
  paidAt: s.paid_at ? kst(s.paid_at) : null,
  payoutId: s.payout_id ?? null,
  payoutStatus: s.payout_status ?? null,
  payoutRequestedAt: kst(s.payout_requested_at),
  payoutError: s.payout_error ?? null,
})
const VIEW_COLUMNS = 'id, status, paid_at, payout_id, payout_status, payout_requested_at, payout_error'

async function views(ids) {
  return must(await db().from('settlements').select(VIEW_COLUMNS).in('id', ids)).map(payoutView)
}

// ---------------------------------------------------------------------------
// 셀러
// ---------------------------------------------------------------------------

const SELLER_COLUMNS =
  'user_id, shop_name, ceo, biz_number, contact_email, contact_phone, settlement_bank, settlement_account, settlement_holder, status, toss_seller_id, payout_status, payout_registered_at'

const sellerView = (row) => ({
  tossSellerId: row.toss_seller_id ?? null,
  payoutStatus: row.payout_status ?? null,
  payoutRegisteredAt: row.payout_registered_at ? kst(row.payout_registered_at) : null,
})

/** 등록 화면에 미리 보여 줄 값 (계좌번호는 끝 4자리만) */
export async function tossSellerDraft(sellerId) {
  if (!UUID.test(String(sellerId))) return fail('판매자를 찾을 수 없습니다.', 404)
  const row = must(await db().from('seller_profiles').select(SELLER_COLUMNS).eq('user_id', sellerId).maybeSingle())
  if (!row) return fail('판매자를 찾을 수 없습니다.', 404)
  const acct = String(row.settlement_account ?? '').replace(/\D/g, '')
  return {
    item: {
      ...sellerView(row),
      refSellerId: refSellerIdOf(row.user_id),
      shopName: row.shop_name,
      ceo: row.ceo,
      bizNumber: row.biz_number,
      email: row.contact_email,
      phone: row.contact_phone,
      bank: row.settlement_bank,
      holder: row.settlement_holder,
      accountTail: acct ? acct.slice(-4) : null,
    },
  }
}

/**
 * 판매자를 토스 지급대행 셀러로 등록합니다. 상호·대표자·사업자번호·연락처·계좌는 입점 정보(seller_profiles)를 씁니다.
 * @param {{ businessType: 'INDIVIDUAL_BUSINESS'|'CORPORATE'|'INDIVIDUAL', bankCode: string }} input 관리자가 고른 값
 */
export async function registerTossSeller(sellerId, input) {
  if (!UUID.test(String(sellerId))) return fail('판매자를 찾을 수 없습니다.', 404)
  const row = must(await db().from('seller_profiles').select(SELLER_COLUMNS).eq('user_id', sellerId).maybeSingle())
  if (!row) return fail('판매자를 찾을 수 없습니다.', 404)
  if (row.status !== 'active') return fail('운영 중인 판매자만 등록할 수 있습니다.')
  if (row.toss_seller_id) return fail('이미 토스 셀러로 등록된 판매자입니다.', 409)
  if (!row.settlement_account) return fail('판매자가 정산 계좌를 아직 등록하지 않았습니다. (판매자 센터 → 정산 내역)')

  const built = buildSellerBody({
    refSellerId: refSellerIdOf(row.user_id),
    businessType: input?.businessType,
    name: row.shop_name,
    representativeName: row.ceo,
    businessRegistrationNumber: row.biz_number,
    email: row.contact_email,
    phone: row.contact_phone,
    bankCode: input?.bankCode,
    accountNumber: row.settlement_account,
    holderName: row.settlement_holder,
  })
  if (built.error) return fail(built.error)

  let seller
  try {
    // 같은 내용을 두 번 눌러도 한 번만 등록되게, 본문으로 멱등키를 만듭니다. (내용을 고쳐 다시 보내면 새 키)
    seller = await registerSeller(built.body, { idempotencyKey: `seller-${sha(JSON.stringify(built.body)).slice(0, 40)}` })
  } catch (err) {
    if (err instanceof TossPayoutError) return fail(`토스 셀러 등록 실패: ${tossMessage(err)}`, err.uncertain ? 502 : 400)
    throw err
  }
  if (!seller?.id) return fail('토스 응답에 셀러 id가 없습니다. 토스 상점관리자에서 확인하세요.', 502)

  const { data: saved, error } = await db()
    .from('seller_profiles')
    .update({ toss_seller_id: seller.id, payout_status: toSellerStatus(seller.status), payout_registered_at: new Date().toISOString() })
    .eq('user_id', sellerId)
    .select(SELLER_COLUMNS)
    .maybeSingle()
  if (error || !saved) {
    // 토스에는 등록됐는데 DB에 못 남긴 경우. id를 로그에 남겨 손으로 채울 수 있게 합니다.
    console.error('[payout] 토스 셀러 등록 후 저장 실패', { sellerId, tossSellerId: seller.id, error: error?.message })
    return fail(`토스에는 등록됐지만 저장하지 못했습니다. 토스 셀러 id ${seller.id}를 개발자에게 알려 주세요.`, 500)
  }
  return { item: sellerView(saved) }
}

/** 토스에서 셀러 상태를 다시 읽어 옵니다. (등록 직후 APPROVAL_REQUIRED는 웹훅이 안 오고, 웹훅이 빠질 때도 있어서) */
export async function refreshTossSeller(sellerId) {
  if (!UUID.test(String(sellerId))) return fail('판매자를 찾을 수 없습니다.', 404)
  const row = must(await db().from('seller_profiles').select('user_id, toss_seller_id').eq('user_id', sellerId).maybeSingle())
  if (!row?.toss_seller_id) return fail('토스 셀러로 등록되지 않은 판매자입니다.', 404)
  let seller
  try {
    seller = await getSeller(row.toss_seller_id)
  } catch (err) {
    if (err instanceof TossPayoutError) return fail(`토스 셀러 조회 실패: ${tossMessage(err)}`, 502)
    throw err
  }
  const saved = must(
    await db()
      .from('seller_profiles')
      .update({ payout_status: toSellerStatus(seller?.status) })
      .eq('user_id', sellerId)
      .select(SELLER_COLUMNS)
      .maybeSingle(),
  )
  return { item: sellerView(saved) }
}

// ---------------------------------------------------------------------------
// 송금 요청 · 취소
// ---------------------------------------------------------------------------

/** 정산 화면 위쪽에 보여 줄 잔액. 못 읽으면 { error } */
export async function payoutBalance() {
  try {
    const b = await getBalance()
    return { balance: { available: b.availableAmount?.value ?? null, pending: b.pendingAmount?.value ?? null } }
  } catch (err) {
    if (err instanceof TossPayoutError) return fail(`잔액을 읽지 못했습니다: ${tossMessage(err)}`, 502)
    throw err
  }
}

/** 지급 방식·날짜 확인 (공휴일은 알 수 없어 토스 오류로 걸러집니다) */
function checkSchedule(scheduleType, payoutDate, now = new Date()) {
  const kstNow = new Date(now.getTime() + 9 * 3_600_000)
  if (scheduleType === 'EXPRESS') {
    const day = kstNow.getUTCDay()
    const hour = kstNow.getUTCHours()
    if (day === 0 || day === 6 || hour < 8 || hour >= 15) return '바로 지급은 영업일 08:00~15:00에만 요청할 수 있습니다. 예약 지급을 쓰세요.'
    return null
  }
  if (scheduleType !== 'SCHEDULED') return '지급 방식을 고르세요.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payoutDate ?? ''))) return '예약 지급일을 고르세요.'
  const today = kstDay(now)
  const limit = kstDay(new Date(now.getTime() + 365 * DAY))
  if (payoutDate <= today) return '예약 지급일은 내일 이후로 고르세요.'
  if (payoutDate > limit) return '예약 지급일은 1년 안으로 고르세요.'
  const wd = new Date(`${payoutDate}T00:00:00Z`).getUTCDay()
  if (wd === 0 || wd === 6) return '예약 지급일은 영업일(평일)로 고르세요.'
  return null
}

/**
 * 고른 정산들을 토스로 송금 요청합니다. 토스처럼 전부 되거나 전부 안 됩니다.
 * @param {string[]} ids settlements.id (최대 100)
 * @param {{ scheduleType: 'EXPRESS'|'SCHEDULED', payoutDate?: string }} opts
 * @returns {Promise<{ items: object[] } | { error: string, status: number, items?: object[] }>}
 */
export async function requestTossPayouts(ids, { scheduleType, payoutDate } = {}) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => UUID.test(String(id))))]
  if (!list.length) return fail('정산을 선택하세요.')
  if (list.length > 100) return fail('토스 송금은 한 번에 100건까지 요청할 수 있습니다.')
  const scheduleError = checkSchedule(scheduleType, payoutDate)
  if (scheduleError) return fail(scheduleError)

  const rows = must(
    await db()
      .from('settlements')
      .select('id, status, payout_amount, payout_status, payout_requested_at, payout_error, seller_profiles(shop_name, toss_seller_id, payout_status)')
      .in('id', list),
  )
  if (rows.length !== list.length) return fail('없는 정산이 섞여 있습니다. 새로고침해 주세요.', 404)

  const problems = []
  for (const s of rows) {
    const p = s.seller_profiles ?? {}
    const name = p.shop_name ?? '판매자'
    if (s.status !== 'scheduled') problems.push(`${name}: 지급 예정 상태가 아닙니다`)
    else if (PAYOUT_ACTIVE.includes(s.payout_status) || s.payout_status === 'COMPLETED') problems.push(`${name}: 이미 송금을 요청했습니다`)
    else if (!p.toss_seller_id) problems.push(`${name}: 토스 셀러 등록이 필요합니다`)
    else if (!SELLER_PAYABLE.includes(p.payout_status)) problems.push(`${name}: 토스 셀러 상태가 '${SELLER_PAYOUT_STATUS[p.payout_status]?.[0] ?? '확인 필요'}'입니다`)
    else if (!(s.payout_amount > 0)) problems.push(`${name}: 지급액이 0원 이하입니다`)
  }
  if (problems.length) return fail(`송금을 요청할 수 없습니다. ${problems.join(' · ')}`)

  // refPayoutId는 다시 쓸 수 없어서, 실패 후 다시 요청할 때를 위해 시각을 붙입니다. (32 + 최대 9자 ≤ 50)
  const stamp = Date.now().toString(36)
  const items = []
  for (const s of rows) {
    const built = buildPayoutItem({
      refPayoutId: `${s.id.replace(/-/g, '')}${stamp}`,
      destination: s.seller_profiles.toss_seller_id,
      amount: s.payout_amount,
      scheduleType,
      payoutDate,
      description: DESCRIPTION,
      metadata: { settlementId: s.id },
    })
    if (built.error) return fail(`${s.seller_profiles.shop_name}: ${built.error}`)
    items.push(built.item)
  }

  // 먼저 '요청됨'으로 잡아 둡니다. 두 관리자가 동시에 눌러도 한쪽만 잡히고, 잡힌 쪽만 토스를 부릅니다.
  const nowIso = new Date().toISOString()
  const claimed = must(
    await db()
      .from('settlements')
      .update({ payout_status: 'REQUESTED', payout_requested_at: nowIso, payout_error: null })
      .in('id', list)
      .eq('status', 'scheduled')
      .or('payout_status.is.null,payout_status.in.(FAILED,CANCELED)')
      .select('id'),
  ).map((r) => r.id)
  if (claimed.length !== list.length) {
    for (const s of rows.filter((r) => claimed.includes(r.id))) {
      await db()
        .from('settlements')
        .update({ payout_status: s.payout_status, payout_requested_at: s.payout_requested_at, payout_error: s.payout_error })
        .eq('id', s.id)
    }
    return fail('다른 관리자가 먼저 처리한 정산이 있습니다. 새로고침해 주세요.', 409)
  }

  let payouts
  try {
    payouts = await requestPayouts(items, { idempotencyKey: `payout-${sha(items.map((i) => i.refPayoutId).sort().join(','))}` })
  } catch (err) {
    if (!(err instanceof TossPayoutError)) throw err
    if (err.uncertain) {
      // 토스가 처리했는지 모릅니다. 다시 요청하면 두 번 송금될 수 있어 '요청됨'으로 둡니다.
      const note = `토스 응답을 확인하지 못했습니다. 토스 상점관리자에서 지급대행 내역(요청 번호 …${stamp})을 확인하세요. ${tossMessage(err)}`
      must(await db().from('settlements').update({ payout_error: note.slice(0, 500) }).in('id', list))
      return { ...fail(note, 502), items: await views(list) }
    }
    must(await db().from('settlements').update({ payout_status: 'FAILED', payout_error: tossMessage(err).slice(0, 500) }).in('id', list))
    return { ...fail(`토스 송금 요청 실패(전체 취소됨): ${tossMessage(err)}`, 400), items: await views(list) }
  }

  const byRef = new Map(items.map((it) => [it.refPayoutId, it.metadata.settlementId]))
  for (const p of payouts) {
    const settlementId = byRef.get(p.refPayoutId) ?? p.metadata?.settlementId
    if (!settlementId) continue
    must(
      await db()
        .from('settlements')
        .update({ payout_id: p.id, payout_status: toPayoutStatus(p.status) ?? 'REQUESTED', payout_error: errorText(p.error) })
        .eq('id', settlementId),
    )
    if (p.status === 'COMPLETED') await settlementAction([settlementId], 'pay')
  }
  return { items: await views(list) }
}

/** 예약 지급(REQUESTED)만 취소됩니다. */
export async function cancelTossPayout(settlementId) {
  if (!UUID.test(String(settlementId))) return fail('정산을 찾을 수 없습니다.', 404)
  const row = must(await db().from('settlements').select(VIEW_COLUMNS).eq('id', settlementId).maybeSingle())
  if (!row) return fail('정산을 찾을 수 없습니다.', 404)
  if (row.payout_status !== 'REQUESTED' || !row.payout_id) return fail('취소할 수 있는 송금 요청이 없습니다. (요청됨 상태만 취소됩니다)')
  let payout
  try {
    payout = await cancelPayout(row.payout_id)
  } catch (err) {
    if (err instanceof TossPayoutError) return fail(`토스 송금 취소 실패: ${tossMessage(err)}`, err.uncertain ? 502 : 400)
    throw err
  }
  must(
    await db()
      .from('settlements')
      .update({ payout_status: toPayoutStatus(payout?.status) ?? 'CANCELED', payout_error: null })
      .eq('id', settlementId),
  )
  return { items: await views([settlementId]) }
}

/**
 * 응답을 못 받아 '요청됨'에 멈춘 정산(토스 id 없음)을 풀어 줍니다.
 * 토스 상점관리자에서 송금이 되지 않은 것을 확인한 뒤에만 쓰세요.
 */
export async function resetTossPayout(settlementId) {
  if (!UUID.test(String(settlementId))) return fail('정산을 찾을 수 없습니다.', 404)
  const changed = must(
    await db()
      .from('settlements')
      .update({ payout_status: 'FAILED', payout_error: '응답을 못 받은 요청을 관리자가 실패로 정리했습니다.' })
      .eq('id', settlementId)
      .eq('payout_status', 'REQUESTED')
      .is('payout_id', null)
      .select('id'),
  )
  if (!changed.length) return fail('정리할 요청이 없습니다. 새로고침해 주세요.', 409)
  return { items: await views([settlementId]) }
}

// ---------------------------------------------------------------------------
// 웹훅 (payout.changed · seller.changed)
// ---------------------------------------------------------------------------

/**
 * @param {string} rawBody 받은 본문 그대로
 * @param {Headers} headers
 * @returns {Promise<{ status: number, body: object }>}
 */
export async function handlePayoutWebhook(rawBody, headers) {
  const ok = verifyWebhookSignature(
    rawBody,
    headers.get('tosspayments-webhook-transmission-time'),
    headers.get('tosspayments-webhook-signature'),
  )
  if (!ok) return { status: 401, body: { error: '서명이 맞지 않습니다.' } }

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return { status: 400, body: { error: '본문을 읽지 못했습니다.' } }
  }
  const e = event?.entityBody ?? {}

  if (event?.eventType === 'payout.changed') {
    const status = toPayoutStatus(e.status)
    let row = e.id ? must(await db().from('settlements').select('id, payout_status').eq('payout_id', e.id).maybeSingle()) : null
    // 요청 응답을 저장하기 전에 웹훅이 먼저 온 경우: 요청 때 넣은 metadata로 찾습니다.
    const metaId = e.metadata?.settlementId
    if (!row && UUID.test(String(metaId ?? ''))) {
      row = must(await db().from('settlements').select('id, payout_status').eq('id', metaId).maybeSingle())
    }
    if (!row || !status) {
      console.warn('[payout] 모르는 지급대행 웹훅', { payoutId: e.id, status: e.status, eventId: event.eventId })
      return { status: 200, body: { ok: true, ignored: true } }
    }
    // 완료된 송금은 되돌리지 않습니다. (같은 웹훅이 다시 와도 결과가 같습니다)
    if (row.payout_status !== 'COMPLETED') {
      must(
        await db()
          .from('settlements')
          .update({ payout_id: e.id, payout_status: status, payout_error: status === 'FAILED' ? errorText(e.error) ?? '토스 송금 실패' : null })
          .eq('id', row.id),
      )
    }
    if (status === 'COMPLETED') {
      const result = await settlementAction([row.id], 'pay')
      // 409 = 이미 지급 완료(웹훅 재전송) 또는 보류 중. 보류 중이면 관리자가 화면의 '토스 송금 완료' 배지를 보고 정리합니다.
      if (result.error && result.status !== 409) console.error('[payout] 지급 완료 처리 실패', { settlementId: row.id, error: result.error })
    }
    return { status: 200, body: { ok: true } }
  }

  if (event?.eventType === 'seller.changed') {
    const status = toSellerStatus(e.status)
    if (e.id && status) must(await db().from('seller_profiles').update({ payout_status: status }).eq('toss_seller_id', e.id))
    return { status: 200, body: { ok: true } }
  }

  // 다른 이벤트는 받기만 합니다. (200이 아니면 토스가 최대 7번 다시 보냅니다)
  return { status: 200, body: { ok: true, ignored: true } }
}
