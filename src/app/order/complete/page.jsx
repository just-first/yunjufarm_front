import OrderComplete from './OrderComplete.jsx'
import '../../market.css'

export const metadata = { title: '주문 완료' }

export default async function OrderCompletePage({ searchParams }) {
  const { id } = await searchParams
  return <OrderComplete id={id ?? ''} />
}
