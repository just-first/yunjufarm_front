import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { findSellerProduct } from '@/lib/catalog/sellerProducts.js'
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, SITE_CATEGORIES } from './inquiryOptions.js'
import { maskName, profileNames, sellerNames } from './names.js'
import { cleanInquiryImages, signInquiryImages } from '@/lib/storage/userImages.js'

// 문의(inquiries)와 답변(inquiry_messages).
// - 상품 문의(scope 'seller'): 상품 상세 Q&A. 그 상품의 판매자가 답합니다. 비밀글은 쓴 사람만 봅니다.
// - 1:1 문의(scope 'site'): 고객센터. 관리자가 답합니다.
// 질문은 inquiries.body에, 답변은 inquiry_messages에 쌓입니다(답변이 달리면 트리거가 상태를 'answered'로).
// 서버 키로 읽고 쓰므로 RLS("문의 작성"·"문의 메시지 작성")와 같은 조건을 여기서 확인합니다.


const COLUMNS = 'id, scope, buyer_id, seller_id, category, title, body, status, created_at, product_id, order_id, is_secret, images'
const ROLE_LABEL = { seller: '판매자', admin: '윤주농장', buyer: '작성자' }

const clean = (v, max) => String(v ?? '').trim().slice(0, max)

/** 문의 id → 답변 목록 (오래된 것이 앞) */
async function messagesOf(ids) {
  if (!ids.length) return new Map()
  const rows = must(
    await db()
      .from('inquiry_messages')
      .select('inquiry_id, author_role, body, created_at')
      .in('inquiry_id', ids)
      .order('created_at', { ascending: true }),
  )
  const map = new Map()
  for (const m of rows) {
    if (!map.has(m.inquiry_id)) map.set(m.inquiry_id, [])
    map.get(m.inquiry_id).push({ role: m.author_role, by: ROLE_LABEL[m.author_role], body: m.body, createdAt: m.created_at })
  }
  return map
}

/** 문의 행들의 상품 → { id: slug, name } */
async function productsOf(rows) {
  const ids = [...new Set(rows.map((r) => r.product_id).filter(Boolean))]
  if (!ids.length) return new Map()
  const products = must(await db().from('products').select('id, slug, name').in('id', ids))
  return new Map(products.map((p) => [p.id, { id: p.slug, name: p.name }]))
}

const answersOnly = (list) => (list ?? []).filter((m) => m.role !== 'buyer')

/** 1:1 문의 첨부 사진(비공개 버킷 경로) → 행 id별 잠깐 쓰는 주소 목록 */
async function photosOf(rows) {
  const urls = await signInquiryImages(rows.flatMap((r) => r.images ?? []))
  return (r) => (r.images ?? []).map((p) => urls.get(p)).filter(Boolean)
}

// ---- 손님 ----

/**
 * 상품 상세 Q&A. 비밀글은 쓴 사람에게만 내용·답변을 보여 주고, 다른 사람에게는 '비밀글'로만 보입니다.
 * @param {string} productId products.id (uuid)
 * @param {string|null} viewerId 지금 보는 회원
 */
export async function listProductInquiries(productId, viewerId, { limit = 50 } = {}) {
  const rows = must(
    await db()
      .from('inquiries')
      .select(COLUMNS)
      .eq('scope', 'seller')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(limit),
  )
  const [names, messages] = await Promise.all([profileNames(rows.map((r) => r.buyer_id)), messagesOf(rows.map((r) => r.id))])
  return rows.map((r) => {
    const mine = Boolean(viewerId) && r.buyer_id === viewerId
    const open = !r.is_secret || mine
    return {
      id: r.id,
      secret: r.is_secret,
      mine,
      status: r.status,
      createdAt: r.created_at,
      author: maskName(names.get(r.buyer_id)),
      body: open ? r.body : null,
      answers: open ? answersOnly(messages.get(r.id)) : [],
    }
  })
}

/** 상품 문의 쓰기. 손님에게 보이는 상품에만, 그 상품의 판매자에게 갑니다. */
export async function createProductInquiry(userId, { productId, body, secret }) {
  const text = clean(body, MAX_BODY_LENGTH)
  if (text.length < 5) return { error: '문의 내용을 5자 이상 적어 주세요.', status: 400 }
  const product = await findSellerProduct(String(productId ?? ''), { publicOnly: true })
  if (!product) return { error: '상품을 찾을 수 없어요.', status: 404 }

  const row = must(
    await db()
      .from('inquiries')
      .insert({
        scope: 'seller',
        buyer_id: userId,
        seller_id: product.seller_id,
        product_id: product.id,
        category: '상품',
        // 상품 문의는 제목 칸이 없어 내용 앞부분을 제목으로 둡니다(관리자·판매자 목록용).
        title: text.replace(/\s+/g, ' ').slice(0, 40),
        body: text,
        is_secret: Boolean(secret),
      })
      .select('id')
      .single(),
  )
  return { id: row.id }
}

/** 고객센터 1:1 문의 쓰기 (관리자가 답변). images: /api/uploads/images(kind=inquiry)로 올린 사진 경로 (최대 3장, 선택) */
export async function createSiteInquiry(userId, { category, title, body, images }) {
  const subject = clean(title, MAX_TITLE_LENGTH)
  const text = clean(body, MAX_BODY_LENGTH)
  if (!SITE_CATEGORIES.includes(category)) return { error: '문의 종류를 골라 주세요.', status: 400 }
  if (!subject) return { error: '제목을 적어 주세요.', status: 400 }
  if (text.length < 5) return { error: '문의 내용을 5자 이상 적어 주세요.', status: 400 }
  const photos = cleanInquiryImages(images, userId)
  if (photos.error) return { error: photos.error, status: 400 }

  const row = must(
    await db()
      .from('inquiries')
      .insert({ scope: 'site', buyer_id: userId, category, title: subject, body: text, images: photos.images })
      .select('id')
      .single(),
  )
  return { id: row.id }
}

/** 마이페이지·고객센터: 내가 쓴 문의 (상품 문의 + 1:1 문의, 최근 순) */
export async function listMyInquiries(userId) {
  const rows = must(
    await db().from('inquiries').select(COLUMNS).eq('buyer_id', userId).order('created_at', { ascending: false }).limit(100),
  )
  const [products, sellers, messages, photos] = await Promise.all([
    productsOf(rows),
    sellerNames(rows.map((r) => r.seller_id)),
    messagesOf(rows.map((r) => r.id)),
    photosOf(rows),
  ])
  return rows.map((r) => ({
    id: r.id,
    scope: r.scope,
    category: r.category,
    title: r.title,
    body: r.body,
    images: photos(r),
    secret: r.is_secret,
    status: r.status,
    createdAt: r.created_at,
    product: products.get(r.product_id) ?? null,
    to: r.scope === 'site' ? '윤주농장 고객센터' : (sellers.get(r.seller_id) ?? '판매자'),
    answers: answersOnly(messages.get(r.id)),
  }))
}

// ---- 판매자·관리자 답변 ----

/**
 * 답변 달기. 판매자는 자기에게 온 상품 문의에만 답합니다.
 * 관리자는 모든 문의에 답할 수 있습니다(판매자 대신 답변 포함).
 * @param {{inquiryId: string, authorId: string, role: 'seller'|'admin', body: string}} input
 */
export async function answerInquiry({ inquiryId, authorId, role, body }) {
  const text = clean(body, MAX_BODY_LENGTH)
  if (!text) return { error: '답변 내용을 적어 주세요.', status: 400 }
  const inquiry = must(
    await db().from('inquiries').select('id, scope, seller_id').eq('id', String(inquiryId ?? '')).maybeSingle(),
  )
  if (!inquiry) return { error: '문의를 찾을 수 없어요.', status: 404 }
  if (role === 'seller' && (inquiry.scope !== 'seller' || inquiry.seller_id !== authorId)) {
    return { error: '내 상품에 온 문의에만 답할 수 있어요.', status: 403 }
  }

  must(await db().from('inquiry_messages').insert({ inquiry_id: inquiry.id, author_id: authorId, author_role: role, body: text }))
  return { id: inquiry.id }
}

/** 생산자 센터 문의함: 내 상품에 온 문의 (답변 대기가 앞, 그 안에서는 최근 순) */
export async function listSellerInquiries(sellerId) {
  const rows = must(
    await db()
      .from('inquiries')
      .select(COLUMNS)
      .eq('scope', 'seller')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(200),
  )
  const [products, names, messages] = await Promise.all([
    productsOf(rows),
    profileNames(rows.map((r) => r.buyer_id)),
    messagesOf(rows.map((r) => r.id)),
  ])
  const waitingFirst = (a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting')
  return rows
    .map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      secret: r.is_secret,
      status: r.status,
      createdAt: r.created_at,
      product: products.get(r.product_id) ?? null,
      author: maskName(names.get(r.buyer_id)),
      answers: answersOnly(messages.get(r.id)),
    }))
    .sort(waitingFirst)
}

/** 관리자 문의 관리 화면 모양 (src/app/admin/(panel)/inquiries) */
export async function listAdminInquiries() {
  const rows = must(await db().from('inquiries').select(COLUMNS).order('created_at', { ascending: false }).limit(500))
  const [products, names, sellers, messages, photos] = await Promise.all([
    productsOf(rows),
    profileNames(rows.map((r) => r.buyer_id)),
    sellerNames(rows.map((r) => r.seller_id)),
    messagesOf(rows.map((r) => r.id)),
    photosOf(rows),
  ])
  return rows.map((r) => {
    const last = answersOnly(messages.get(r.id)).at(-1)
    const answeredBy = !last
      ? null
      : last.role === 'admin'
        ? r.scope === 'seller'
          ? '관리자 (판매자 대신)'
          : '관리자'
        : (sellers.get(r.seller_id) ?? '판매자')
    return {
      id: r.id,
      scope: r.scope,
      category: r.category ?? '기타',
      title: r.title,
      body: r.body,
      images: photos(r),
      secret: r.is_secret,
      status: r.status,
      createdAt: r.created_at,
      memberId: r.buyer_id,
      memberName: names.get(r.buyer_id) ?? '탈퇴 회원',
      sellerName: r.seller_id ? (sellers.get(r.seller_id) ?? '판매자') : null,
      product: products.get(r.product_id) ?? null,
      answer: last?.body ?? null,
      answeredAt: last?.createdAt ?? null,
      answeredBy,
    }
  })
}

/** 관리자가 답해야 하는 1:1 문의(사이트 문의) 중 아직 답변 대기인 수 (관리자 사이드바 '문의 관리' 숫자) */
export async function countWaitingSiteInquiries() {
  const { count, error } = await db()
    .from('inquiries')
    .select('id', { count: 'exact', head: true })
    .eq('scope', 'site')
    .eq('status', 'waiting')
  must({ data: null, error })
  return count ?? 0
}

/** 판매자가 답하지 않은 지 hours시간이 넘은 상품 문의 수 (대시보드 알림) */
export async function countLateSellerInquiries(hours) {
  const before = new Date(Date.now() - hours * 36e5).toISOString()
  const { count, error } = await db()
    .from('inquiries')
    .select('id', { count: 'exact', head: true })
    .eq('scope', 'seller')
    .eq('status', 'waiting')
    .lt('created_at', before)
  must({ data: null, error })
  return count ?? 0
}
