import 'server-only'
import { after } from 'next/server'
import { db, must } from '@/lib/db/supabase.js'
import { fetchAll } from '@/lib/db/fetchAll.js'
import { emailEnabled, sendEmail, simpleHtml, siteUrl } from '@/lib/notify/email.js'
import { alimtalkLater } from '@/lib/notify/alimtalk.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import {
  classifyShipping,
  dayLabel,
  inquiryLink,
  itemsLabel,
  newInquiryText,
  newOrderText,
  orderLink,
  shipAlertText,
  shipByDay,
  shipDigestText,
} from './shipDeadline.js'

// 판매자 알림: 새 주문 · 발송 기한(오늘 마감 / 지남) · 새 문의.
// 사이트 알림(notifications 표, 판매자 센터 위쪽)은 항상 남기고, 메일은 판매자가 '알림 메일 받기'를 켜 두었고
// 메일 설정(RESEND_API_KEY·MAIL_FROM)이 있을 때만 보냅니다. 받는 주소는 판매자 정보의 이메일(없으면 계정 이메일).
// 카카오 알림톡은 솔라피 키·템플릿이 있을 때만 판매자 정보의 연락처로 보냅니다. (src/lib/notify/alimtalk.js)
//
// - 새 주문: 결제 완료로 바뀐 주문마다 (src/lib/shop/orders.js applyTossPayment → notifyPaidOrdersLater)
// - 새 문의: 손님이 상품 문의를 남기면 (src/lib/shop/inquiries.js createProductInquiry → notifyNewInquiryLater)
// - 발송 기한: 예약 작업 /api/cron/orders가 하루 한 번 (src/lib/shop/orderJobs.js → remindShipping)
// 같은 주문·문의는 알림 종류마다 한 번만 남깁니다(notifications.link에 주문·문의 id가 들어 있어 그걸로 확인).
// 알림이 실패해도 결제·문의 저장은 그대로 되도록, 호출하는 쪽에서는 *Later 함수만 씁니다(오류는 로그만).

const DAY = 864e5
const SHIP_KINDS = ['ship_due', 'ship_late']
const isUuid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
const looksLikeEmail = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

/** 응답을 보낸 뒤에 돌리고(요청 안이 아니면 바로 돌림), 실패해도 로그만 남깁니다. */
function runLater(label, task) {
  const run = () => task().catch((error) => console.error(`[seller-alerts] ${label} 실패`, error?.message ?? error))
  try {
    after(run)
  } catch {
    run()
  }
}

// ---------------------------------------------------------------------------
// 판매자 정보 · 보내기
// ---------------------------------------------------------------------------

const CONTACT_COLUMNS = 'user_id, shop_name, contact_email, contact_phone, ship_weekdays, ship_cutoff_hour'

/** 판매자 id → 연락처·발송 규칙. notify_orders 칸(0033 마이그레이션)이 아직 없으면 메일은 켜진 것으로 봅니다. */
async function sellerContacts(ids) {
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return new Map()
  let res = await db().from('seller_profiles').select(`${CONTACT_COLUMNS}, notify_orders`).in('user_id', unique)
  if (res.error && /notify_orders/.test(res.error.message ?? '')) {
    res = await db().from('seller_profiles').select(CONTACT_COLUMNS).in('user_id', unique)
  }
  return new Map(must(res).map((r) => [r.user_id, r]))
}

/** 판매자 → 발송 규칙 (판매자가 정하지 않은 칸은 사이트 기본값) */
function rulesFor(contact, defaults) {
  return {
    shipWeekdays: contact?.ship_weekdays?.length ? contact.ship_weekdays : defaults.shipWeekdays,
    cutoffHour: contact?.ship_cutoff_hour ?? defaults.cutoffHour,
  }
}

/** 메일 받을 주소: 판매자 정보의 이메일 → 없으면 계정 이메일 (탈퇴한 계정은 빼고) */
async function mailTo(contact) {
  if (looksLikeEmail(contact?.contact_email)) return contact.contact_email.trim()
  const { data } = await db().auth.admin.getUserById(contact.user_id)
  const email = data?.user?.email
  return email && !email.endsWith('.invalid') ? email : null
}

const wantsMail = (contact) => Boolean(contact) && contact.notify_orders !== false && emailEnabled()

/** 메일을 보내고, 보냈으면 그 알림들에 보낸 시각을 남깁니다. */
async function mailSeller(contact, notificationIds, { subject, title, lines, button, link }) {
  if (!wantsMail(contact)) return false
  const to = await mailTo(contact)
  if (!to) return false
  const result = await sendEmail({ to, subject, html: simpleHtml({ title, lines, link: { href: `${siteUrl()}${link}`, label: button } }) })
  if (!result.sent) return false
  if (notificationIds.length) {
    must(await db().from('notifications').update({ emailed_at: new Date().toISOString() }).in('id', notificationIds))
  }
  return true
}

/** 이미 남긴 알림 '종류 link' 모음 (같은 건을 같은 종류로 두 번 알리지 않게) */
async function sentKeys(kinds, links) {
  const sent = new Set()
  const unique = [...new Set(links)]
  for (let i = 0; i < unique.length; i += 200) {
    const rows = must(await db().from('notifications').select('kind, link').in('kind', kinds).in('link', unique.slice(i, i + 200)))
    rows.forEach((r) => sent.add(`${r.kind} ${r.link}`))
  }
  return sent
}

/** 메일 실패는 로그만 남기고 다음 판매자로 넘어갑니다. */
const tryMail = (...args) =>
  mailSeller(...args).catch((error) => {
    console.error('[seller-alerts] 메일 실패', error.message)
    return false
  })

// ---------------------------------------------------------------------------
// 1) 새 주문 (결제 완료)
// ---------------------------------------------------------------------------

/** 결제 완료로 바뀐 판매자 주문들을 그 판매자에게 알립니다. */
export async function notifyPaidOrders(orderIds) {
  const ids = (orderIds ?? []).filter(isUuid)
  if (!ids.length) return { notified: 0, emailed: 0 }
  const orders = must(
    await db().from('orders').select('id, seller_id, amount, shipping_fee, order_items(product_name, qty)').in('id', ids).eq('status', 'paid'),
  )
  const sent = await sentKeys(['order_paid'], orders.map((o) => orderLink(o.id)))
  const fresh = orders.filter((o) => !sent.has(`order_paid ${orderLink(o.id)}`))
  if (!fresh.length) return { notified: 0, emailed: 0 }

  const [contacts, defaults] = await Promise.all([sellerContacts(fresh.map((o) => o.seller_id)), getShippingDefaults()])
  const now = new Date()
  let notified = 0
  let emailed = 0
  for (const o of fresh) {
    const contact = contacts.get(o.seller_id)
    const rules = rulesFor(contact, defaults)
    const text = newOrderText({ items: o.order_items, total: o.amount + o.shipping_fee, shipBy: shipByDay(now, rules), cutoffHour: rules.cutoffHour })
    const link = orderLink(o.id)
    const row = must(
      await db().from('notifications').insert({ user_id: o.seller_id, kind: 'order_paid', title: text.title, body: text.body, link }).select('id').single(),
    )
    notified++
    if (await tryMail(contact, [row.id], { ...text, link: '/seller/orders' })) emailed++
    // 알림톡 (키·템플릿이 있을 때만, 판매자 정보의 연락처로). 메일 설정과는 따로 관리자 → 설정 → 알림톡에서 끕니다.
    alimtalkLater('sellerNewOrder', async () => ({
      to: contact?.contact_phone,
      vars: {
        상품: itemsLabel(o.order_items),
        금액: (o.amount + o.shipping_fee).toLocaleString('ko-KR'),
        발송기한: dayLabel(shipByDay(now, rules)),
        링크: `${siteUrl()}${link}`,
      },
    }))
  }
  return { notified, emailed }
}

/** 결제 승인 코드에서 부릅니다. 응답을 늦추지 않고, 실패해도 결제에는 영향이 없습니다. */
export function notifyPaidOrdersLater(orderIds) {
  if (!orderIds?.length) return
  runLater('새 주문 알림', () => notifyPaidOrders(orderIds))
}

// ---------------------------------------------------------------------------
// 2) 발송 기한 (예약 작업, 하루 한 번)
// ---------------------------------------------------------------------------

/** 결제 완료 시각 (결제 기록이 없으면 주문 시각) */
const paidAtOf = (o) =>
  (o.order_groups?.payments ?? [])
    .filter((p) => ['paid', 'partial_cancelled'].includes(p.status) && p.paid_at)
    .map((p) => p.paid_at)
    .sort()
    .at(-1) ?? o.created_at

/**
 * 아직 안 보낸 주문(결제 완료·상품 준비 중) 가운데 오늘이 발송 기한이거나 기한이 지난 주문을 판매자에게 알립니다.
 * 주문마다 '오늘 마감' 한 번, '기한 지남' 한 번만 남기고, 메일은 판매자마다 한 통으로 묶습니다.
 */
export async function remindShipping(now = new Date()) {
  // 관리자 '미발송' 집계(countUnshipped)와 같은 상태. 너무 오래된 주문까지 매번 보지 않게 30일 안에서만 봅니다.
  const rows = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, seller_id, created_at, order_items(product_name, qty), order_groups!inner(payments(status, paid_at))')
      .in('status', ['paid', 'preparing'])
      .gt('created_at', new Date(now.getTime() - 30 * DAY).toISOString())
      .order('id'),
  )
  if (!rows.length) return { due: 0, late: 0, emailed: 0 }

  const [contacts, defaults] = await Promise.all([sellerContacts(rows.map((o) => o.seller_id)), getShippingDefaults()])
  const byId = new Map(rows.map((o) => [o.id, o]))
  const alerts = classifyShipping(
    rows.map((o) => ({ id: o.id, sellerId: o.seller_id, paidAt: paidAtOf(o) })),
    (sellerId) => rulesFor(contacts.get(sellerId), defaults),
    now,
  )
  // 같은 종류로 이미 알린 주문은 뺍니다. (오늘 마감 알림을 받은 주문도, 기한이 지나면 한 번 더 알립니다)
  const sent = await sentKeys(SHIP_KINDS, alerts.map((a) => orderLink(a.id)))
  const fresh = alerts.filter((a) => !sent.has(`${a.kind} ${orderLink(a.id)}`)).map((a) => ({ ...a, items: byId.get(a.id).order_items }))

  const bySeller = Map.groupBy(fresh, (a) => a.sellerId)
  let emailed = 0
  for (const [sellerId, list] of bySeller) {
    const contact = contacts.get(sellerId)
    const { cutoffHour } = rulesFor(contact, defaults)
    const inserted = must(
      await db()
        .from('notifications')
        .insert(list.map((a) => ({ user_id: sellerId, kind: a.kind, link: orderLink(a.id), ...shipAlertText({ ...a, cutoffHour }) })))
        .select('id'),
    )
    const digest = shipDigestText(list, cutoffHour)
    if (await tryMail(contact, inserted.map((r) => r.id), { ...digest, link: '/seller/orders' })) emailed++
    alimtalkLater('sellerShipLate', async () => ({ to: contact?.contact_phone, vars: { 제목: digest.title, 링크: `${siteUrl()}/seller/orders` } }))
  }
  return {
    due: fresh.filter((a) => a.kind === 'ship_due').length,
    late: fresh.filter((a) => a.kind === 'ship_late').length,
    emailed,
  }
}

// ---------------------------------------------------------------------------
// 3) 새 문의
// ---------------------------------------------------------------------------

export async function notifyNewInquiry(inquiryId) {
  if (!isUuid(inquiryId)) return { notified: 0 }
  const inquiry = must(
    await db().from('inquiries').select('id, scope, seller_id, product_id, body').eq('id', inquiryId).maybeSingle(),
  )
  if (!inquiry || inquiry.scope !== 'seller' || !inquiry.seller_id) return { notified: 0 }
  const product = inquiry.product_id
    ? must(await db().from('products').select('name').eq('id', inquiry.product_id).maybeSingle())
    : null
  const link = inquiryLink(inquiry.id)
  if ((await sentKeys(['inquiry_received'], [link])).size) return { notified: 0 }

  const text = newInquiryText({ productName: product?.name, body: inquiry.body })
  const row = must(
    await db()
      .from('notifications')
      .insert({ user_id: inquiry.seller_id, kind: 'inquiry_received', title: text.title, body: text.body, link })
      .select('id')
      .single(),
  )
  const contact = (await sellerContacts([inquiry.seller_id])).get(inquiry.seller_id)
  const emailed = await tryMail(contact, [row.id], { ...text, link: '/seller/inbox' })
  return { notified: 1, emailed: emailed ? 1 : 0 }
}

/** 문의 저장 코드에서 부릅니다. 실패해도 문의 저장에는 영향이 없습니다. */
export function notifyNewInquiryLater(inquiryId) {
  if (!inquiryId) return
  runLater('새 문의 알림', () => notifyNewInquiry(inquiryId))
}

// ---------------------------------------------------------------------------
// 판매자 설정: 알림 메일 받기
// ---------------------------------------------------------------------------

const NOT_READY = '알림 메일 설정이 아직 준비되지 않았어요. 관리자에게 알려 주세요.'

/** @returns {Promise<{ notifyOrders: boolean, email: string | null, ready: boolean }>} ready: 설정 칸(0033)이 DB에 있는지 */
export async function getSellerAlertSettings(userId) {
  const contact = (await sellerContacts([userId])).get(userId)
  if (!contact) return { notifyOrders: true, email: null, ready: false }
  return {
    notifyOrders: contact.notify_orders !== false,
    email: await mailTo(contact).catch(() => null),
    ready: 'notify_orders' in contact,
  }
}

export async function setSellerNotifyOrders(userId, on) {
  if (typeof on !== 'boolean') return { error: '켜기·끄기 값이 잘못됐어요.', status: 400 }
  const { data, error } = await db().from('seller_profiles').update({ notify_orders: on }).eq('user_id', userId).select('notify_orders').maybeSingle()
  if (error) {
    console.error('[seller-alerts] 알림 메일 설정 저장 실패', error.message)
    return { error: NOT_READY, status: 503 }
  }
  if (!data) return { error: '판매자 정보를 찾을 수 없어요.', status: 404 }
  return { notifyOrders: data.notify_orders }
}
