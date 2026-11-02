import { connection } from 'next/server'
import { farmers } from '@/data/farmers.js'
import { getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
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

  // 생산자 로그인이 붙기 전까지 첫 번째 농가로 로그인한 것처럼 보여줍니다.
  const farmer = farmers[0]
  // DB를 못 읽어도 상품 올리기 화면은 열리게 합니다. (저장할 때 오류 문구가 나옵니다)
  const stored = await listSellerProducts({ farmerId: farmer.id }).catch((error) => {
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
  const mine = farmer.crops
    .map(getProduct)
    .filter(Boolean)
    .map((p) => ({ id: p.id, name: `${p.name} ${p.unit}`, price: p.price, image: p.image, stock: getProductDetail(p.id).stock }))

  return <SellerStudio farmer={farmer} initialItems={[...uploaded, ...mine]} />
}
