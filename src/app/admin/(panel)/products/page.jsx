import { getProductAdmin } from '@/lib/admin/repo.js'
import ProductsManager from './ProductsManager.jsx'

export const metadata = { title: '상품 관리' }

export default async function AdminProductsPage({ searchParams }) {
  const [{ tab }, { products, reports, dbError }] = await Promise.all([searchParams, getProductAdmin()])

  return (
    <ProductsManager
      initialProducts={products}
      initialReports={reports}
      initialView={typeof tab === 'string' ? tab : 'products'}
      dbError={dbError}
    />
  )
}
