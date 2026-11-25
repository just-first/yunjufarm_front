import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getProductPage } from '@/lib/catalog/productPage.js'
import { OPEN_GRAPH } from '@/lib/site.js'
import ProductDetailView from './ProductDetailView.jsx'
import '../../market.css' // 상품 카드(MarketCard) 모양
import '../../home.css' // 홈과 같은 카드 모양(.hm-cards)

// 상품 상세 (/products/{slug}). 생산자가 저장한 DB 값만 보여 줍니다. 비운 칸은 화면에서 빠집니다.
// 재고·가격이 바뀌므로 요청 때마다 읽고, 제목(generateMetadata)과 본문은 cache()로 DB를 한 번만 읽습니다.

async function load(id) {
  await connection()
  return getProductPage(id)
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const page = await load(id)
  if (!page) return { title: '상품을 찾을 수 없습니다', robots: { index: false } }
  const { product } = page
  // 검색 결과에 보일 설명: 생산자가 확인한 검색용 문구가 있으면 그것을, 없으면 산지·한 줄 소개
  // ('확인 중'은 생산자가 아직 확인하지 못한 값이라 검색 설명에서는 뺍니다)
  const description =
    product.seoDescription ?? [product.origin, product.summary].filter((v) => v && v !== '확인 중').join(' · ')
  // uuid 주소로 들어와도 대표 주소는 /products/{slug} 하나로 알립니다.
  const path = `/products/${encodeURIComponent(product.id)}`
  return {
    title: product.name,
    description,
    alternates: { canonical: path },
    // 공유 미리보기는 대표 사진으로. 사진이 없으면 사이트 기본 이미지(layout.jsx)를 씁니다.
    openGraph: {
      ...OPEN_GRAPH,
      title: product.name,
      description,
      url: path,
      ...(product.image && { images: [{ url: product.image, alt: product.name }] }),
    },
  }
}

export default async function ProductDetailPage({ params }) {
  const { id } = await params
  const page = await load(id)
  if (!page) notFound()

  // 상품이 바뀌면 옵션·수량을 초기화하기 위해 key로 다시 마운트합니다.
  return <ProductDetailView key={page.product.id} {...page} />
}
