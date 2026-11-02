import { company } from '@/data/company.js'
import { sellerProfile } from '@/data/sellerProfile.js'

// 판매자 신원정보.
//
// 전자상거래법 제20조 제2항은 통신판매중개자(윤주)가 입점 판매자의 신원정보를
// 확인해 '청약 전까지' 소비자에게 제공하도록 하고 있습니다. 그래서 주문 버튼이 있는
// 상품 페이지에 들어가야 하고, 푸터의 윤주 정보만으로는 대신할 수 없습니다.
//
// 같은 법 제20조 제1항은 중개자가 '거래 당사자가 아니라는 사실'을 미리 알리도록 합니다.
// 고지하지 않으면 제20조의2에 따라 판매자와 연대배상 책임을 질 수 있습니다.
//
// seller: DB 상품은 그 상품 판매자의 seller_profiles 값. 없으면(src/data 예시 상품) 예시 판매자 정보를 씁니다.

export default function SellerIdentity({ farmer, seller }) {
  const s = seller ?? sellerProfile
  const rows = [
    { label: '상호', value: s.shopName || farmer?.name },
    { label: '대표자', value: s.ceo },
    { label: '사업자등록번호', value: s.bizNumber },
    { label: '통신판매업 신고번호', value: s.mailOrderNumber },
    { label: '사업장 소재지', value: s.address },
    { label: '연락처', value: s.contactPhone },
    { label: '이메일', value: s.contactEmail },
  ].filter((r) => r.value)

  return (
    <>
      <table className="notice">
        <caption className="sr-only">판매자 신원정보</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="detail-sec__muted">
        {company.name}은(는) 통신판매중개자로서 거래 당사자가 아니며, 상품의 주문·배송·환불
        책임은 위 판매자에게 있습니다.
      </p>
    </>
  )
}
