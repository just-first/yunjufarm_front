import { connection } from 'next/server'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { getSellerAccountFor } from '@/lib/catalog/sellerAccount.js'
import { MAX_IMPORT_PRODUCTS, TEMPLATE_DOWNLOAD_NAME, TEMPLATE_PATH } from '@/lib/catalog/productTemplate.js'
import SellerImport from './SellerImport.jsx'
import '../../market.css'
import './import.css'

export const metadata = {
  title: '엑셀로 상품 올리기',
  description: '엑셀에 적어 둔 상품을 한꺼번에 올리는 화면입니다.',
}

// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다. 여기서는 본인 농가만 찾습니다.
export default async function SellerImportPage() {
  await connection()
  const user = await getSellerUser()
  const account = user ? await getSellerAccountFor(user.id).catch(() => null) : null
  return (
    <SellerImport
      farmerId={account?.farmer.id ?? null}
      maxProducts={MAX_IMPORT_PRODUCTS}
      templateHref={TEMPLATE_PATH}
      templateName={TEMPLATE_DOWNLOAD_NAME}
    />
  )
}
