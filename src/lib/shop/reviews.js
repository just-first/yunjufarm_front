import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { DETAIL_IMAGE_SLOT } from '@/app/seller/productForm.js'
import { maskName, profileNames } from './names.js'
import { cleanReviewImages } from '@/lib/storage/userImages.js'
import { averageRating } from '@/lib/catalog/rating.js'
import { awardReviewPoints } from '@/lib/shop/points.js'

// 구매 후기(reviews). 받은 주문(배송 완료·구매 확정)의 상품 한 줄(order_items)마다 구매 후기 하나를 씁니다.
// 서버 키로 읽고 쓰므로 RLS("구매자 후기 작성")와 같은 조건을 여기서 확인합니다.

export const REVIEWABLE_STATUSES = ['delivered', 'confirmed']
export const MAX_REVIEW_LENGTH = 1000

const REVIEW_COLUMNS = 'id, product_id, buyer_id, order_item_id, rating, body, images, status, created_at, seller_reply, seller_replied_at'

/** 상품 상세에 보일 구매 후기 (공개된 것만, 최근 순). 작성자 이름은 가립니다. */
export async function listProductReviews(productId, { limit = 50 } = {}) {
  const rows = must(
    await db()
      .from('reviews')
      .select(`${REVIEW_COLUMNS}, item:order_items(option_label)`)
      .eq('product_id', productId)
      .eq('status', 'visible')
      .order('created_at', { ascending: false })
      .limit(limit),
  )
  const names = await profileNames(rows.map((r) => r.buyer_id))
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    body: r.body,
    images: r.images ?? [],
    created_at: r.created_at,
    option: r.item?.option_label ?? null,
    author: maskName(names.get(r.buyer_id)),
    seller_reply: r.seller_reply,
    seller_replied_at: r.seller_replied_at,
  }))
}

/**
 * 상품의 공개 후기 전체 수와 평균 별점. 상세 화면은 최근 후기만 보여 주므로 숫자는 따로 셉니다.
 * 평균은 상품 카드(storefront.productStats)와 같은 반올림을 씁니다.
 * @returns {Promise<{count: number, rating: number}>}
 */
export async function productReviewStats(productId) {
  const PAGE = 1000
  let count = 0
  let sum = 0
  for (let from = 0; ; from += PAGE) {
    const rows = must(
      await db()
        .from('reviews')
        .select('rating')
        .eq('product_id', productId)
        .eq('status', 'visible')
        .order('id')
        .range(from, from + PAGE - 1),
    )
    for (const r of rows) {
      count += 1
      sum += r.rating
    }
    if (rows.length < PAGE) return { count, rating: averageRating(sum, count) }
  }
}

/** 내가 받은 주문 상품 줄 (구매자 본인, 배송 완료·구매 확정) */
async function myReceivedItems(userId) {
  const groups = must(await db().from('order_groups').select('id').eq('buyer_id', userId))
  if (!groups.length) return []
  const orders = must(
    await db()
      .from('orders')
      .select('id, status, created_at')
      .in('group_id', groups.map((g) => g.id))
      .in('status', REVIEWABLE_STATUSES),
  )
  if (!orders.length) return []
  const items = must(
    await db()
      .from('order_items')
      .select('id, order_id, product_id, product_name, option_label, qty, product:products(slug, images:product_images(url, slot, sort_order))')
      .in('order_id', orders.map((o) => o.id)),
  )
  const orderedAt = new Map(orders.map((o) => [o.id, o.created_at]))
  return items.map((it) => ({ ...it, ordered_at: orderedAt.get(it.order_id) }))
}

// 상품 대표 사진 (상세 설명용 긴 이미지는 빼고 순서가 가장 앞인 것)
const firstImage = (images) =>
  [...(images ?? [])].filter((i) => i.slot !== DETAIL_IMAGE_SLOT).sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? null

/**
 * 마이페이지 구매 후기 탭: 쓸 수 있는 상품 줄과 내가 쓴 구매 후기.
 * @returns {Promise<{writable: object[], written: object[]}>}
 */
export async function listMyReviews(userId) {
  const [items, reviews] = await Promise.all([
    myReceivedItems(userId),
    db()
      .from('reviews')
      .select(`${REVIEW_COLUMNS}, product:products(slug, name), item:order_items(product_name, option_label)`)
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false })
      .then(must),
  ])
  const reviewed = new Set(reviews.map((r) => r.order_item_id))
  return {
    writable: items
      .filter((it) => !reviewed.has(it.id) && it.product_id)
      .map((it) => ({
        orderItemId: it.id,
        productId: it.product?.slug ?? null,
        name: it.product_name,
        option: it.option_label,
        qty: it.qty,
        image: firstImage(it.product?.images),
        orderedAt: it.ordered_at,
      })),
    written: reviews.map((r) => ({
      id: r.id,
      productId: r.product?.slug ?? null,
      name: r.item?.product_name ?? r.product?.name ?? '상품',
      option: r.item?.option_label ?? null,
      rating: r.rating,
      body: r.body,
      images: r.images ?? [],
      hidden: r.status === 'hidden',
      createdAt: r.created_at,
      sellerReply: r.seller_reply,
      sellerRepliedAt: r.seller_replied_at,
    })),
  }
}

const cleanRating = (v) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}
const cleanBody = (v) => String(v ?? '').trim().slice(0, MAX_REVIEW_LENGTH)

/** 구매 후기 쓰기. images는 /api/uploads/images(kind=review)로 올린 사진 주소 (최대 3장, 선택) */
export async function createReview(userId, { orderItemId, rating, body, images }) {
  const stars = cleanRating(rating)
  if (!stars) return { error: '별점을 1~5점 중에서 골라 주세요.', status: 400 }
  const text = cleanBody(body)
  if (text.length < 5) return { error: '구매 후기를 5자 이상 적어 주세요.', status: 400 }
  const photos = cleanReviewImages(images, userId)
  if (photos.error) return { error: photos.error, status: 400 }

  const item = (await myReceivedItems(userId)).find((it) => it.id === orderItemId)
  if (!item) return { error: '받은 주문의 상품에만 구매 후기를 쓸 수 있어요.', status: 403 }
  if (!item.product_id) return { error: '판매가 끝난 상품이라 구매 후기를 쓸 수 없어요.', status: 400 }

  const { data, error } = await db()
    .from('reviews')
    .insert({ product_id: item.product_id, buyer_id: userId, order_item_id: item.id, rating: stars, body: text, images: photos.images })
    .select('id')
    .single()
  if (error?.code === '23505') return { error: '이미 구매 후기를 쓴 상품이에요.', status: 409 }
  must({ data, error })
  const points = await awardReviewPoints(userId, { reviewId: data.id, orderItemId: item.id, hasPhoto: photos.images.length > 0 })
  return { id: data.id, points }
}

/** 내 구매 후기 고치기 (별점·내용·사진). images를 보내지 않으면 사진은 그대로 둡니다. */
export async function updateReview(userId, id, { rating, body, images }) {
  const stars = cleanRating(rating)
  if (!stars) return { error: '별점을 1~5점 중에서 골라 주세요.', status: 400 }
  const text = cleanBody(body)
  if (text.length < 5) return { error: '구매 후기를 5자 이상 적어 주세요.', status: 400 }
  const photos = images === undefined ? null : cleanReviewImages(images, userId)
  if (photos?.error) return { error: photos.error, status: 400 }

  const rows = must(
    await db()
      .from('reviews')
      .update({ rating: stars, body: text, ...(photos && { images: photos.images }) })
      .eq('id', id)
      .eq('buyer_id', userId)
      .select('id'),
  )
  if (!rows.length) return { error: '구매 후기를 찾을 수 없어요.', status: 404 }
  // 글 후기에 나중에 사진을 붙이면 사진 후기 적립과의 차액을 더 줍니다.
  const points = photos?.images.length ? await awardReviewPoints(userId, { reviewId: id, hasPhoto: true }) : 0
  return { id, points }
}


// ---- 판매자 ----

/** 판매자 센터 구매 후기함: 내 상품에 달린 구매 후기 (답글 안 단 것이 앞, 그 안에서는 최근 순) */
export async function listSellerReviews(sellerId) {
  const products = must(await db().from('products').select('id, slug, name').eq('seller_id', sellerId))
  if (!products.length) return []
  const byId = new Map(products.map((p) => [p.id, { id: p.slug, name: p.name }]))
  const rows = must(
    await db()
      .from('reviews')
      .select(`${REVIEW_COLUMNS}, item:order_items(option_label)`)
      .in('product_id', products.map((p) => p.id))
      .order('created_at', { ascending: false })
      .limit(200),
  )
  const names = await profileNames(rows.map((r) => r.buyer_id))
  const unrepliedFirst = (a, b) => Number(!b.sellerReply) - Number(!a.sellerReply)
  return rows
    .map((r) => ({
      id: r.id,
      product: byId.get(r.product_id) ?? null,
      option: r.item?.option_label ?? null,
      rating: r.rating,
      body: r.body,
      images: r.images ?? [],
      hidden: r.status === 'hidden',
      createdAt: r.created_at,
      author: maskName(names.get(r.buyer_id)),
      sellerReply: r.seller_reply,
      sellerRepliedAt: r.seller_replied_at,
    }))
    .sort(unrepliedFirst)
}

/** 판매자 답글 쓰기·고치기 (빈 값이면 답글 지우기). 내 상품의 구매 후기에만 답합니다. */
export async function replyReview(sellerId, id, reply) {
  const text = String(reply ?? '').trim().slice(0, MAX_REVIEW_LENGTH)
  const review = must(
    await db().from('reviews').select('id, buyer_id, seller_reply, product:products(seller_id, name)').eq('id', String(id ?? '')).maybeSingle(),
  )
  if (!review || review.product?.seller_id !== sellerId) return { error: '구매 후기를 찾을 수 없어요.', status: 404 }
  // 서버 키로 쓰면 트리거(reviews_before_update)가 답글 시각을 채우지 않아 여기서 넣습니다.
  must(
    await db()
      .from('reviews')
      .update({ seller_reply: text || null, seller_replied_at: text ? new Date().toISOString() : null })
      .eq('id', review.id),
  )
  // 처음 단 답글이면 후기를 쓴 손님에게 사이트 알림을 남깁니다. (고친 답글은 다시 알리지 않습니다)
  if (text && !review.seller_reply && review.buyer_id) {
    const { error } = await db()
      .from('notifications')
      .insert({
        user_id: review.buyer_id,
        kind: 'review_reply',
        title: '농부님이 후기에 답글을 달았어요',
        body: `${review.product?.name ?? '상품'} · ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`,
        link: '/mypage?tab=reviews',
      })
    if (error) console.error('[reviews] 답글 알림을 남기지 못했습니다', error.message)
  }
  return { id: review.id }
}
