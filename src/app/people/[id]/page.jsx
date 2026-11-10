import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getFarmerStore } from '@/lib/catalog/storefront.js'
import FarmerStore from './FarmerStore.jsx'
import '../../market.css'

// 농가 상점 (/people/1). 농가 소개와 상품은 DB 값입니다. (src/lib/catalog/storefront.js)

async function load(id) {
  await connection()
  return getFarmerStore(id).catch(() => null)
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const store = await load(id)
  if (!store) return { title: '생산자를 찾을 수 없습니다' }
  const { farmer } = store
  return { title: farmer.name, description: [farmer.region, farmer.quote].filter(Boolean).join(' · ') }
}

export default async function FarmerStorePage({ params }) {
  const { id } = await params
  const store = await load(id)
  if (!store) notFound()

  const items = store.products.map((product) => ({ product, soldOut: product.soldOut }))
  return <FarmerStore farmer={store.farmer} items={items} />
}
