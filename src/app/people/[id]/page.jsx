import { notFound } from 'next/navigation'
import { farmers } from '@/data/farmers.js'
import { getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import FarmerStore from './FarmerStore.jsx'
import '../../market.css'

const getFarmer = (id) => farmers.find((f) => String(f.id) === id)

export function generateStaticParams() {
  return farmers.map((f) => ({ id: String(f.id) }))
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const farmer = getFarmer(id)
  if (!farmer) return { title: '생산자를 찾을 수 없습니다' }
  return { title: farmer.name, description: `${farmer.region} · ${farmer.quote}` }
}

export default async function FarmerStorePage({ params }) {
  const { id } = await params
  const farmer = getFarmer(id)
  if (!farmer) notFound()

  const items = farmer.crops
    .map(getProduct)
    .filter(Boolean)
    .map((product) => ({ product, soldOut: getProductDetail(product.id).stock === 0 }))

  return <FarmerStore farmer={farmer} items={items} />
}
