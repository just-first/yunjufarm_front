import { connection } from 'next/server'
import { db, must } from '@/lib/db/supabase.js'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { listSellerProducts } from '@/lib/catalog/sellerProducts.js'
import SellerStudio from './SellerStudio.jsx'
import '../market.css'

export const metadata = {
  title: '생산자 센터',
  description: '천안 생산자가 직접 상품을 올리고 품절을 관리하는 화면입니다.',
}

export default async function SellerPage() {
  // 서버에 저장된 상품은 요청 때마다 다시 읽어야 하므로 미리 만들어 두지 않습니다.
  await connection()

  // src/app/seller/layout.jsx가 로그인·seller 권한을 이미 확인한 뒤에만 이 화면을
  // 렌더링합니다. 여기서는 "그 로그인한 사용자 본인의 농가"를 DB에서 직접 찾습니다 —
  // 예전처럼 목업 farmers[0](다른 판매자일 수도 있는 고정 농가)을 대신 보여주지 않습니다.
  const user = await getSellerUser()
  const farmerRows = user
    ? must(await db().from('farmers').select('id, name, region, image_url, quote').eq('seller_id', user.id).limit(1))
    : []
  const farmerRow = farmerRows[0]

  if (!user || !farmerRow) {
    // 정상 승인된 판매자라면 0012의 승인 트리거가 농가를 자동으로 만들어 두므로
    // 여기 오지 않습니다. 혹시 데이터가 어긋나 있어도 다른 판매자의 농가를 대신
    // 보여주지 않고, 상품 화면을 열지 않은 채 안전하게 멈춥니다.
    return (
      <div className="mk-wrap">
        <p>판매자 계정에 연결된 농가 정보를 찾을 수 없습니다. 관리자에게 문의해 주세요.</p>
      </div>
    )
  }

  const farmer = {
    id: farmerRow.id,
    name: farmerRow.name,
    region: farmerRow.region,
    image: farmerRow.image_url,
    quote: farmerRow.quote,
  }

  // DB를 못 읽어도 상품 올리기 화면은 열리게 합니다. (저장할 때 오류 문구가 나옵니다)
  const stored = await listSellerProducts({ sellerId: user.id }).catch((error) => {
    console.error('[seller] 저장된 상품을 읽지 못했습니다', error.message)
    return []
  })
  const uploaded = stored.map((p) => ({
    id: p.id,
    name: `${p.name} ${p.unit}`,
    price: p.price,
    image: '/images/pear.jpg',
    stock: p.stock,
    status: p.status,
    stored: true,
  }))

  return <SellerStudio farmer={farmer} initialItems={uploaded} />
}
