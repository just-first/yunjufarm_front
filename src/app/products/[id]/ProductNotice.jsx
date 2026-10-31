import { company } from '@/data/company.js'
import { Tbd } from '@/components/Placeholder.jsx'

// 전자상거래 상품정보제공 고시 — 농수산물 항목
export default function ProductNotice({ product, detail, farmer }) {
  const rows = [
    { label: '품목 또는 명칭', value: product.name },
    { label: '포장 단위별 내용물의 용량(중량), 수량, 크기', value: product.options.join(' / ') },
    { label: '생산자', value: farmer ? `${farmer.name} (판매 중개 ${company.name})` : (product.maker ? company.name : <Tbd>생산자</Tbd>) },
    { label: '원산지', value: `국내산 (${product.origin})` },
    { label: '제조연월일(포장일 또는 생산연도)', value: `${detail.harvest} · 포장일은 발송일과 같습니다` },
    { label: '소비기한 또는 품질유지기한', value: `수령 후 ${detail.storageType} ${detail.shelfLifeDays}일 이내 섭취 권장` },
    { label: '관련 법상 표시사항', value: detail.certification ?? <Tbd>인증·표시사항 (GAP, 친환경 인증번호 등)</Tbd> },
    { label: '등급', value: detail.grade ?? <Tbd>등급</Tbd> },
    { label: '수입 농산물 여부', value: '해당 없음 (국내산)' },
    { label: '상품 구성', value: `${product.name} · ${detail.packaging}` },
    { label: '보관 방법 또는 취급 방법', value: product.storage },
    { label: '소비자 상담 전화번호', value: `${company.name} ${company.phone}` },
  ]

  return (
    <table className="notice">
      <caption className="sr-only">{product.name} 상품정보제공 고시</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td>{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
