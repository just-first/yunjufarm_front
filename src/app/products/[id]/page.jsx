import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { allProducts, getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import { farmers } from '@/data/farmers.js'
import { getProductPage } from '@/lib/catalog/productPage.js'
import ProductDetailView from './ProductDetailView.jsx'

// 상품 상세는 두 갈래입니다.
//   1) 생산자 센터에서 올린 상품 (/products/{slug}, DB) — 저장된 값만 보여 줍니다. 비운 칸은 화면에서 빠집니다.
//   2) src/data의 예시 상품 (/products/pear 등) — 상품 목록·메인이 아직 코드 데이터를 쓰는 동안만 남겨 둡니다.
//      목록이 DB로 옮겨지면 이 갈래와 src/data/products.js·productDetails.js를 지우세요.

export function generateStaticParams() {
  return allProducts.map((p) => ({ id: p.id }))
}

async function load(id) {
  const sample = getProduct(id)
  if (sample) {
    return { product: sample, detail: getProductDetail(sample.id), farmer: farmers.find((f) => f.crops.includes(sample.id)) ?? null }
  }
  // DB 상품은 재고·가격이 바뀌므로 요청 때마다 읽습니다.
  await connection()
  return getProductPage(id)
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const page = await load(id)
  if (!page) return { title: '상품을 찾을 수 없습니다' }
  const { product } = page
  return {
    title: product.name,
    description: [product.origin, product.summary].filter(Boolean).join(' · '),
  }
}

export default async function ProductDetailPage({ params }) {
  const { id } = await params
  const page = await load(id)
  if (!page) notFound()

  // 상품이 바뀌면 옵션·수량을 초기화하기 위해 key로 다시 마운트합니다.
  return <ProductDetailView key={page.product.id} {...page} />
}
