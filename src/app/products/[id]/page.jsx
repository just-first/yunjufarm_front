import { notFound } from 'next/navigation'
import { allProducts, getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import { farmers } from '@/data/farmers.js'
import ProductDetailView from './ProductDetailView.jsx'

export function generateStaticParams() {
  return allProducts.map((p) => ({ id: p.id }))
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const product = getProduct(id)
  if (!product) return { title: '상품을 찾을 수 없습니다' }
  return {
    title: product.name,
    description: `${product.origin} · ${product.summary}`,
  }
}

export default async function ProductDetailPage({ params }) {
  const { id } = await params
  const product = getProduct(id)
  if (!product) notFound()

  const detail = getProductDetail(product.id)
  const farmer = farmers.find((f) => f.crops.includes(product.id)) ?? null

  // 상품이 바뀌면 옵션·수량을 초기화하기 위해 key로 다시 마운트합니다.
  return <ProductDetailView key={product.id} product={product} detail={detail} farmer={farmer} />
}
