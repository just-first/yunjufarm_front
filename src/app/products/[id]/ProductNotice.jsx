import { company } from '@/data/company.js'

// 전자상거래 상품정보제공 고시 — 농수산물(농산물·선물세트) / 가공식품
// 저장된 값으로만 채웁니다. 고시 항목은 빠뜨리면 안 되므로, 값이 없으면 '해당 없음'처럼 사실대로 적습니다.

export default function ProductNotice({ product, detail, farmer, seller }) {
  const producer = detail.producer ?? farmer?.name ?? product.maker ?? company.name
  const storage = [detail.storageType, detail.storageTemp].filter(Boolean).join(' · ') || product.storage
  const shelf = detail.consumeBy ?? (detail.shelfLifeDays ? `수령 후 ${detail.shelfLifeDays}일 이내 섭취 권장` : null)
  const base = product.category === 'base'

  const rows = [
    { label: base ? '제품명' : '품목 또는 명칭', value: product.name },
    ...(base
      ? [
          { label: '식품의 유형', value: detail.foodType },
          { label: '품목보고번호', value: detail.itemReportNo },
        ]
      : []),
    {
      label: '포장 단위별 내용물의 용량(중량), 수량, 크기',
      value: [detail.netWeight ?? product.options.join(' / '), detail.quantity].filter(Boolean).join(' · '),
    },
    { label: base ? '생산자 및 소재지' : '생산자', value: base ? [producer, detail.producerAddress].filter(Boolean).join(' · ') : producer },
    { label: '원산지', value: product.origin ? `${detail.isImported ? '' : '국내산 '}(${product.origin})` : null },
    { label: '제조연월일(포장일 또는 생산연도)', value: detail.productionYear ?? (base ? null : '발송일에 포장') },
    { label: '소비기한 또는 품질유지기한', value: shelf },
    ...(base
      ? [
          { label: '원재료명 및 함량', value: detail.ingredients },
          { label: '알레르기 유발물질·주의사항', value: detail.safetyNotice ?? '해당 없음' },
        ]
      : [
          { label: '관련 법상 표시사항', value: detail.certification ?? '해당 없음' },
          { label: '등급', value: detail.grade ?? '해당 없음' },
          { label: '수입 농산물 여부', value: detail.isImported ? '수입' : '해당 없음 (국내산)' },
        ]),
    { label: '상품 구성', value: detail.composition ?? [product.name, product.unit, detail.packaging].filter(Boolean).join(' · ') },
    { label: '보관 방법 또는 취급 방법', value: storage },
    { label: '소비자 상담 전화번호', value: detail.consumerPhone ?? seller?.contactPhone ?? company.phone },
  ].filter((r) => r.value)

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
