import 'server-only'
import { farmerNo, farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { toProduct } from './productPage.js'
import { listSellerProducts } from './sellerProducts.js'

// 손님 화면(메인·상품 목록·검색·농가 상점)이 쓰는 상품·농가 목록입니다. 모두 DB 값만 씁니다.
//   상품: 판매 중·품절(active·soldout) / 농가: 승인된(active) 판매자의 농가
//
// 서버 키(service role)로 읽어 RLS를 거치지 않으므로, 정지된 판매자의 상품·농가는 여기서 직접 뺍니다.
// (RLS 정책 "게시 상품 공개"와 같은 기준)

const FARMER_COLUMNS = 'id, seller_id, name, region, years, image_url, quote, story, created_at'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const toFarmer = (row) => ({
  // 화면 주소(/people/1)용 숫자. 고정 uuid가 아닌 새 농가는 uuid 그대로 씁니다.
  id: farmerNo(row.id) ?? row.id,
  uuid: row.id,
  name: row.name,
  region: row.region,
  years: row.years,
  image: row.image_url,
  quote: row.quote,
  story: row.story ?? [],
})

/** 승인된 판매자의 농가. 먼저 등록한 농가가 앞입니다. */
export async function listFarmers() {
  const rows = must(await db().from('farmers').select(FARMER_COLUMNS).order('created_at', { ascending: true }))
  if (!rows.length) return []
  const active = must(
    await db()
      .from('seller_profiles')
      .select('user_id')
      .eq('status', 'active')
      .in('user_id', [...new Set(rows.map((r) => r.seller_id))]),
  )
  const ok = new Set(active.map((a) => a.user_id))
  return rows.filter((r) => ok.has(r.seller_id)).map(toFarmer)
}

/**
 * 손님에게 보이는 상품 카드 목록. 최근에 올린 것이 앞입니다.
 * 카드 모양은 상품 상세와 같은 toProduct()에 품절 여부·생산자(farmer: {id, name})를 붙인 것입니다.
 * @param {{ids?: string[], slugs?: string[]}} [filter] 지정하면 그 상품만 (찜 목록·장바구니)
 */
export async function listStoreProducts({ ids, slugs } = {}) {
  const [rows, farmers] = await Promise.all([listSellerProducts({ status: 'public', ids, slugs }), listFarmers()])
  const byUuid = new Map(farmers.map((f) => [f.uuid, f]))
  return rows
    .filter((r) => byUuid.has(r.farmer_id))
    .map((r) => {
      const farmer = byUuid.get(r.farmer_id)
      return { ...toProduct(r), soldOut: r.status === 'soldout', farmer: { id: farmer.id, name: farmer.name } }
    })
}

/**
 * 손님에게 소개할 농가: 판매 중·품절 상품이 하나라도 있는 농가만. (상품 없는 개발용 농가·입점 준비 중인 농가는 빼기)
 * @param {Awaited<ReturnType<typeof listStoreProducts>>} [products] 이미 읽은 상품 목록이 있으면 넘겨 DB를 한 번 덜 읽습니다
 */
export async function listShowcaseFarmers(products) {
  const [farmers, list] = await Promise.all([listFarmers(), products ?? listStoreProducts()])
  const selling = new Set(list.map((p) => p.farmer.id))
  return farmers.filter((f) => selling.has(f.id))
}

/** 농가 상점(/people/[id]) — 농가와 그 농가의 상품. 없거나 승인되지 않은 농가면 null */
export async function getFarmerStore(id) {
  const uuid = UUID.test(String(id)) ? String(id) : /^\d+$/.test(String(id)) ? farmerUuid(id) : null
  if (!uuid) return null
  const farmer = (await listFarmers()).find((f) => f.uuid === uuid)
  if (!farmer) return null
  const products = (await listStoreProducts()).filter((p) => p.farmer.id === farmer.id)
  return { farmer, products }
}

/** 메인 '오늘의 추천 레시피'용: 완성 사진이 있는 게시 레시피 */
export async function listRecipesWithPhoto() {
  return must(
    await db()
      .from('recipes')
      .select('produce_item, title, image_url')
      .eq('published', true)
      .not('image_url', 'is', null)
      .limit(50),
  )
}
