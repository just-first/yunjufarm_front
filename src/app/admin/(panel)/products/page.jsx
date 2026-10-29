import { requireAdmin } from '@/lib/admin/dal.js'
import { getProducts, getReports } from '@/lib/admin/repo.js'
import ProductsManager from './ProductsManager.jsx'

export const metadata = { title: '상품 관리' }

export default async function AdminProductsPage({ searchParams }) {
  await requireAdmin()
  const [{ tab }, products, reports] = await Promise.all([searchParams, getProducts(), getReports()])

  return (
    <ProductsManager
      initialProducts={products}
      initialReports={reports}
      initialView={typeof tab === 'string' ? tab : 'products'}
    />
  )
}
