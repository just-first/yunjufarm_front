import VatReport from './VatReport.jsx'

export const metadata = { title: '부가세 신고 자료' }

// 데이터는 화면에서 /api/admin/vat로 기간을 골라 읽습니다. (src/lib/tax/vatReport.js)
export default function AdminVatPage() {
  return <VatReport />
}
