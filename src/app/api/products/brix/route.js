import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { readBrixCertificate } from '@/lib/ai/brixReader.js'
import { decodeDocument, deleteBrix, getOwnBrix, saveBrix } from '@/lib/catalog/brix.js'
import { validateCertificate } from '@/lib/catalog/brixCertificate.js'
import { requireProductOwner, requireSeller } from '@/lib/catalog/sellerAuth.js'

// 당도 성적서 (생산자 센터 전용 — 모든 요청이 판매자 로그인부터 확인합니다)
//
// GET    /api/products/brix?productId=<uuid>
//   → { ready, certificate: { brix, measuredOn, agency, sampleNote } | null, hasDocument }  (ready:false = 표 준비 전)
// POST   /api/products/brix  { action: 'read', image: 'data:image/jpeg;base64,...' }
//   → AI가 결과지를 읽은 값 { fields: { brix, measuredOn, agency, sampleNote }, samples, notCertificate }. 저장하지 않습니다.
// POST   /api/products/brix  { action: 'save', productId, brix, measuredOn, agency, sampleNote, image? }
//   → 판매자가 확인한 값을 저장. 처음 저장할 때는 결과지 사진(JPG·PNG)이 꼭 있어야 합니다.
// DELETE /api/products/brix?productId=<uuid>
//   → 성적서와 결과지 사진 지우기

// 화면이 1600px JPEG로 줄여 보내므로 보통 1MB 아래입니다. 넉넉히 6MB(base64)까지 받습니다.
const MAX_LENGTH = 6 * 1024 * 1024
const NOT_READY = () => Response.json({ error: '당도 성적서 기능을 준비하고 있어요. 조금 뒤에 다시 해 주세요.' }, { status: 503 })

export const GET = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error
  const owner = await requireProductOwner(new URL(request.url).searchParams.get('productId'))
  if (owner.error) return owner.error

  return Response.json(await getOwnBrix(new URL(request.url).searchParams.get('productId')))
})

export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const body = await request.json().catch(() => null)
  if (body?.action === 'read') return read(request, body)
  if (body?.action === 'save') return save(body)
  return Response.json({ error: '요청 형식이 잘못됐어요.' }, { status: 400 })
})

export const DELETE = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error
  const productId = new URL(request.url).searchParams.get('productId')
  const owner = await requireProductOwner(productId)
  if (owner.error) return owner.error

  const result = await deleteBrix(productId)
  return result.ready ? Response.json({ ok: true }) : NOT_READY()
})

async function read(request, body) {
  const image = body.image
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > MAX_LENGTH) {
    return Response.json({ error: 'JPG·PNG 사진을 보내 주세요.' }, { status: 400 })
  }
  // 형식이 맞는 요청만 셉니다. (src/lib/api/quota.js)
  const blocked = await takeQuota(request, 'brix')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  try {
    return Response.json(await readBrixCertificate(image))
  } catch (error) {
    console.error('[api/products/brix] 읽기 실패', error)
    return Response.json({ error: '결과지를 읽지 못했어요. 밝은 곳에서 다시 찍거나 직접 적어 주세요.' }, { status: 502 })
  }
}

async function save(body) {
  const owner = await requireProductOwner(body.productId)
  if (owner.error) return owner.error

  const checked = validateCertificate(body)
  if (checked.error) return Response.json({ error: checked.error }, { status: 400 })

  let document
  if (body.image != null && body.image !== '') {
    if (typeof body.image !== 'string' || body.image.length > MAX_LENGTH) {
      return Response.json({ error: '결과지 사진은 JPG·PNG로 올려 주세요.' }, { status: 400 })
    }
    document = decodeDocument(body.image)
    if (document.error) return Response.json({ error: document.error }, { status: 400 })
  } else {
    // 사진 없이 값만 고치는 건 이미 결과지 사진이 저장돼 있을 때만 됩니다.
    const current = await getOwnBrix(body.productId)
    if (!current.ready) return NOT_READY()
    if (!current.hasDocument) return Response.json({ error: '결과지 사진을 함께 올려 주세요.' }, { status: 400 })
  }

  const result = await saveBrix({ productId: body.productId, sellerId: owner.user.id, value: checked.value, document })
  return result.ready ? Response.json({ certificate: result.certificate }) : NOT_READY()
}
