import { after } from 'next/server'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { DETAIL_IMAGE_SLOT, PHOTO_SLOTS } from '@/app/seller/productForm.js'
import { requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { isProductImageUrl, uploadProductImage } from '@/lib/catalog/productImages.js'
import { fetchRemoteImage } from '@/lib/catalog/remoteImage.js'
import { addSellerProduct } from '@/lib/catalog/sellerProducts.js'

// POST /api/products/import/item   엑셀 미리보기에서 고른 상품 하나를 저장합니다.
//   { body: {name, category, options, legal, details, harvest_note, seller_note},
//     images: [{ slot, url }], photos: [{ slot, url }], publish, farmerId }
//   images: 미리보기에서 붙인 사진. 이미 /api/products/images로 우리 버킷에 올린 주소입니다.
//   photos: 엑셀 사진 칸에 적힌 외부 주소. 같은 칸에 붙인 사진(images)이 있으면 그쪽을 씁니다.
//   1) 외부 사진 주소에서 사진을 받아 우리 버킷에 올립니다. (못 받은 사진은 빼고 이유를 돌려줍니다)
//   2) 상품 등록 폼과 같은 addSellerProduct로 저장합니다. 검사도 같습니다. (images도 우리 버킷 주소만 받습니다)
//   publish가 true여도 판매 조건(표시 항목·사진)이 안 되면 작성 중(draft)으로 저장합니다.
//   응답: { product: {id, name, slug, status}, photoErrors: [{slot, message}], draftReason }

const SLOTS = new Set([...PHOTO_SLOTS.map((p) => p.slot), DETAIL_IMAGE_SLOT])
const BODY_KEYS = ['name', 'category', 'options', 'legal', 'details', 'harvest_note', 'seller_note']

export const POST = handle(async (request) => {
  let input
  try {
    input = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const gate = await requireSellerAccount(input?.farmerId)
  if (gate.error) return gate.error

  const blocked = await takeQuota(request, 'import')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  // 엑셀에서 온 칸만 받습니다. (AI 문구·레시피 등은 엑셀로 올리지 않습니다)
  const body = Object.fromEntries(BODY_KEYS.map((k) => [k, input?.body?.[k]]))
  const pick = (list) =>
    (Array.isArray(list) ? list : [])
      .filter((p) => SLOTS.has(p?.slot) && typeof p?.url === 'string')
      .filter((p, i, all) => all.findIndex((q) => q.slot === p.slot) === i)
  const attached = pick(input?.images).filter((p) => isProductImageUrl(p.url))
  const photos = pick(input?.photos).filter((p) => !attached.some((a) => a.slot === p.slot))

  const photoErrors = []
  const downloaded = (
    await Promise.all(
      photos.map(async ({ slot, url }) => {
        const fetched = await fetchRemoteImage(url)
        if (fetched.error) return photoErrors.push({ slot, message: fetched.error }) && null
        const saved = await uploadProductImage(fetched.file, gate.account.farmer.sellerId)
        if (saved.error) return photoErrors.push({ slot, message: saved.error }) && null
        return { slot, url: saved.url }
      }),
    )
  ).filter(Boolean)
  const images = [...attached.map(({ slot, url }) => ({ slot, url })), ...downloaded]

  let draftReason = null
  let result = await addSellerProduct({ ...body, images, publish: input?.publish === true }, gate.account)
  if (result.error && input?.publish === true) {
    // 판매 시작 조건이 안 되면 작성 중으로라도 저장합니다. 그 이유는 화면에 알려 줍니다.
    draftReason = result.error
    result = await addSellerProduct({ ...body, images, publish: false }, gate.account)
  }
  if (result.error) return Response.json({ error: result.error, photoErrors }, { status: 400 })

  const { id, name, slug, status } = result.product
  // 판매 중으로 올라간 상품만 상추봇 색인에 반영합니다. 여러 개를 연달아 올리므로 force 없이 불러
  // 1분에 한 번만 다시 색인합니다. (작성 중 상품은 손님·상추봇에게 안 보입니다)
  if (status !== 'draft') after(() => refreshKnowledge())
  return Response.json({ product: { id, name, slug, status }, photoErrors, draftReason }, { status: 201 })
})
