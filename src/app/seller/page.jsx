import { farmers } from '@/data/farmers.js'
import { getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import SellerStudio from './SellerStudio.jsx'
import '../market.css'

export const metadata = {
  title: '생산자 센터',
  description: '천안 생산자가 직접 상품을 올리고 품절을 관리하는 화면입니다.',
}

export default function SellerPage() {
  // 생산자 로그인이 붙기 전까지 첫 번째 농가로 로그인한 것처럼 보여줍니다.
  const farmer = farmers[0]
  const mine = farmer.crops
    .map(getProduct)
    .filter(Boolean)
    .map((p) => ({ id: p.id, name: `${p.name} ${p.unit}`, price: p.price, image: p.image, stock: getProductDetail(p.id).stock }))

  return <SellerStudio farmer={farmer} initialItems={mine} />
}
