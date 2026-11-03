import { requireUser } from '@/lib/auth/serverSession.js'
import AccountView from './AccountView.jsx'
import '../../market.css'

export const metadata = { title: '계정 관리', robots: { index: false } }

export default async function AccountPage() {
  await requireUser('/mypage/account')
  return <AccountView />
}
