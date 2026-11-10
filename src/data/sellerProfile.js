// 판매자(생산자) 기본 정보. 상품마다 바뀌지 않는 항목을 여기 한 번만 적습니다.
//
// 상품 등록 폼은 이 값을 끌어다 채우고, 상품별로 다르면 그 상품에서만 덮어씁니다.
// DB에서는 seller_profiles / farmers 가 이 자리입니다. (docs/db-schema.md)
// 로그인이 붙기 전까지 화면 구성을 위한 예시 값입니다.

export const sellerProfile = {
  shopName: '성환 배 농가',
  ceo: '배윤주',
  bizNumber: '235-87-03341',
  mailOrderNumber: '2025-충남천안-2000',
  address: '충남 천안시 서북구 동서대로 163, 충남타워 1002호',
  contactPhone: '041-544-2566',
  contactEmail: 'olive7083@naver.com',
}

// 상품 등록 폼에서 '판매자 설정에서 가져오는' 항목의 정의.
// key는 product_facts 컬럼 이름이고, from은 그 값을 어디서 끌어오는지입니다.
export const INHERITED_FIELDS = [
  {
    key: 'producer',
    label: '생산자 · 제조원',
    from: '판매자 설정 · 상호',
    value: (profile, farmer) => farmer?.name ?? profile.shopName,
  },
  {
    key: 'origin',
    label: '원산지',
    from: '농가 정보 · 지역',
    value: (profile, farmer) => farmer?.region ?? null,
  },
  {
    key: 'producer_address',
    label: '소재지',
    from: '판매자 설정 · 사업장 주소',
    value: (profile) => profile.address,
  },
  {
    key: 'consumer_phone',
    label: '소비자상담 전화',
    from: '판매자 설정 · 연락처',
    value: (profile) => profile.contactPhone,
  },
]

// 상속 항목의 실제 값을 { 컬럼명: 값 } 으로 돌려줍니다.
export const inheritedValues = (profile, farmer) =>
  Object.fromEntries(INHERITED_FIELDS.map((f) => [f.key, f.value(profile, farmer)]))
