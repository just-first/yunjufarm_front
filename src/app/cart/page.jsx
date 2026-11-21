import CartView from './CartView.jsx'
import '../market.css'

export const metadata = { title: '장바구니', robots: { index: false } }

export default function CartPage() {
  return <CartView />
}
