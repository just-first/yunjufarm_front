import { company } from '@/data/company.js'

// 전자상거래 상품정보제공 고시 — 농수산물(농산물·선물세트) / 가공식품
// 저장된 값으로만 채웁니다. 고시 항목은 빠뜨리면 안 되므로, 값이 없으면 '해당 없음'처럼 사실대로 적습니다.
// '확인 중'처럼 생산자가 저장한 값도 고시에서는 그대로 보여 줍니다.

// 원산지가 이미 '국산(…)'·'국내산'·'확인 중'처럼 적혀 있으면 그대로, 지역만 있으면 '국내산(지역)'
function originText(origin, isImported) {
  if (!origin) return null
  if (isImported || /^(국산|국내산|확인 중)/.test(origin)) return origin
  return `국내산(${origin})`
}

// product_facts.nutrition {basis, total, kcal, items:[{name, amount}]} → 고시 칸. 보여 줄 값이 없으면 null
function nutritionCell(value) {
  const items = value?.items?.filter((i) => i.name && i.amount) ?? []
  const head = [
    value?.total && `총 내용량 ${value.total}`,
    value?.kcal != null && `${value.basis ? `${value.basis}당 ` : ''}${value.kcal}kcal`,
  ].filter(Boolean)
  if (!head.length && !items.length) return null
  return (
    <>
      {head.length > 0 && <p className="notice__head">{head.join(' · ')}</p>}
      {items.length > 0 && (
        <ul className="notice__nutrition">
          {items.map((i) => (
            <li key={i.name}>
              {i.name} <strong>{i.amount}</strong>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function ProductNotice({ product, detail, farmer, seller }) {
  const producer = detail.producer ?? farmer?.name ?? product.maker ?? company.name
  const storage = [detail.storageType, detail.storageTemp].filter(Boolean).join(' · ') || product.storage
  const shelf = detail.consumeBy ?? (detail.shelfLifeDays ? `수령 후 ${detail.shelfLifeDays}일 이내 섭취 권장` : null)
  const weight = [detail.netWeight ?? product.options.join(' / '), detail.quantity].filter(Boolean).join(' · ')
  const origin = originText(product.origin, detail.isImported)
  const phone = detail.consumerPhone ?? seller?.contactPhone ?? company.phone

  // 가공식품 고시 순서: 제품명 → 유형 → 생산자 → 제조일·소비기한 → 용량 → 원재료 → 영양성분 → GMO → 주의사항 → 수입 → 상담전화
  const rows =
    product.category === 'base'
      ? [
          { label: '제품명', value: product.name },
          { label: '식품의 유형', value: detail.foodType ?? '해당 없음' },
          { label: '품목보고번호', value: detail.itemReportNo },
          // 둘 다 '확인 중'이면 한 번만
          { label: '생산자 및 소재지', value: [...new Set([producer, detail.producerAddress].filter(Boolean))].join(' · ') },
          { label: '제조연월일', value: detail.manufacturedOn ?? detail.productionYear },
          { label: '소비기한 또는 품질유지기한', value: shelf },
          { label: '포장 단위별 내용물의 용량(중량), 수량', value: weight },
          { label: '원재료명 및 함량', value: detail.ingredients },
          { label: '원산지', value: origin },
          // 영양성분은 저장된 표가 있을 때만 (없는데 '해당 없음'이라 적으면 사실과 다를 수 있음)
          { label: '영양성분', value: nutritionCell(detail.nutrition) },
          { label: '유전자변형식품 표시', value: detail.gmo ?? '해당 없음' },
          { label: '소비자 안전을 위한 주의사항', value: detail.safetyNotice ?? '해당 없음' },
          { label: '수입식품 여부', value: detail.isImported ? '수입식품' : '해당 없음' },
          { label: '상품 구성', value: detail.composition },
          { label: '포장 재질', value: detail.packaging },
          { label: '보관 방법', value: storage },
          { label: '소비자 상담 전화번호', value: phone },
        ]
      : [
          { label: '품목 또는 명칭', value: product.name },
          { label: '포장 단위별 내용물의 용량(중량), 수량, 크기', value: weight },
          { label: '생산자', value: producer },
          { label: '원산지', value: origin },
          { label: '제조연월일(포장일 또는 생산연도)', value: detail.productionYear ? `${detail.productionYear}년산` : '발송일에 포장' },
          // 쌀은 도정연월일을 함께 표시합니다(양곡관리법). 곡류에서 받은 값이 있을 때만
          ...(detail.milledOn ? [{ label: '도정연월일', value: detail.milledOn }] : []),
          ...(detail.variety ? [{ label: '품종', value: detail.variety }] : []),
          // 상단 요약에서 뺀 당도는 여기서 보여 줍니다. (생산자가 잰 값)
          ...(detail.brix ? [{ label: '당도', value: `${detail.brix}°Bx (생산자 측정)` }] : []),
          { label: '소비기한 또는 품질유지기한', value: shelf },
          { label: '관련 법상 표시사항', value: detail.certification ?? '해당 없음' },
          { label: '등급', value: detail.grade ?? '해당 없음' },
          { label: '수입 농산물 여부', value: detail.isImported ? '수입' : '해당 없음 (국내산)' },
          { label: '상품 구성', value: detail.composition ?? [product.name, product.unit, detail.packaging].filter(Boolean).join(' · ') },
          { label: '보관 방법 또는 취급 방법', value: storage },
          { label: '소비자 상담 전화번호', value: phone },
        ]

  return (
    <table className="notice">
      <caption className="sr-only">{product.name} 상품정보제공 고시</caption>
      <tbody>
        {rows
          .filter((r) => r.value)
          .map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.value}</td>
            </tr>
          ))}
      </tbody>
    </table>
  )
}
