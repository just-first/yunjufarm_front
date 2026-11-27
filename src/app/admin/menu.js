// 관리자 메뉴 구성. 사이드바가 이 목록을 읽습니다.
// 각 메뉴 화면은 src/app/admin/(panel)/<slug>/page.jsx에 있고, 데이터는 src/lib/admin/repo.js가 DB에서 읽습니다.
// 화면 폴더가 없는 메뉴는 [section] 경로의 "준비 중" 화면으로 열립니다.
// phase: 1 = 1차 오픈, 2 = 2차 오픈
export const ADMIN_MENU = [
  {
    slug: 'sellers',
    label: '판매자 관리',
    phase: 1,
    features: ['입점 승인·반려', '판매자 정지', '판매자별 실적'],
  },
  {
    slug: 'products',
    label: '상품 관리',
    phase: 1,
    features: ['전체 상품 조회', '상품 숨김·강제 수정', '신고된 상품·구매 후기 처리'],
  },
  {
    slug: 'orders',
    label: '주문 관리',
    phase: 1,
    features: ['전체 주문 조회', '판매자 대리 처리', '분쟁 환불 처리'],
  },
  {
    slug: 'late-orders',
    label: '발송 지연',
    phase: 1,
    features: ['오늘 마감·기한 지난 주문', '지연 주문 취소·환불', '자동 취소 (AUTO_CANCEL_LATE_DAYS)'],
  },
  {
    slug: 'payments',
    label: '결제·수익 관리',
    phase: 1,
    features: ['토스 결제 내역·영수증', '월별 매출·환불·수수료 수익', '토스 결제 상태 다시 확인'],
  },
  {
    slug: 'settlements',
    label: '정산 관리',
    phase: 1,
    features: ['판매자별 정산 내역 확인', '지급 완료 처리', '지급대행 연동 (2차)'],
  },
  {
    slug: 'vat',
    label: '부가세 신고 자료',
    phase: 1,
    features: ['판매자별 과세·면세 매출', '카드·현금영수증 구분', '엑셀 내려받기'],
  },
  {
    slug: 'inquiries',
    label: '문의 관리',
    phase: 1,
    features: ['사이트 전반 1:1 문의 답변', '판매자 미답변 문의 확인'],
  },
  {
    slug: 'chatbot',
    label: '챗봇 관리',
    phase: 1,
    features: [
      '대화 로그 (실패·"도움 안 됨" 필터)',
      '캐시 답변 수정·삭제',
      '공통 지식 편집',
      '빠른 버튼 편집',
    ],
  },
  {
    slug: 'content',
    label: '콘텐츠 관리',
    phase: 1,
    features: ['메인 배너·섹션', '공지', 'FAQ', '정책 페이지', '설문 질문·선택지'],
  },
  {
    slug: 'banned-words',
    label: '금지어 사전',
    phase: 1,
    features: ['효능 표현 등 금지어 추가·삭제'],
  },
  {
    slug: 'members',
    label: '회원 관리',
    phase: 1,
    features: ['구매자 조회', '구매자별 주문·문의 내역'],
  },
  {
    slug: 'settings',
    label: '설정',
    phase: 1,
    features: [
      '배송비 기준',
      '자동 구매확정·알림 기준일 (N일)',
      '판매 수수료율',
      '사업자 정보 (푸터)',
      '알림 수신자',
    ],
  },
  {
    slug: 'usage',
    label: '사용량',
    phase: 1,
    features: ['일·월 AI 호출 수', '실제 비용·월말 예상'],
  },
]

export const findMenu = (slug) => ADMIN_MENU.find((m) => m.slug === slug)

// 사이드바 묶음. 메뉴가 많아 비슷한 일끼리 묶고, 묶음 제목을 누르면 펼쳐집니다. (AdminNav.jsx)
// 메뉴가 하나뿐인 묶음은 제목 없이 바로 링크로 보입니다. 주소(/admin/<slug>)는 묶음과 관계없이 그대로입니다.
export const ADMIN_GROUPS = [
  { label: '주문·돈', slugs: ['orders', 'late-orders', 'payments', 'settlements', 'vat'] },
  { label: '판매자·상품', slugs: ['sellers', 'products', 'banned-words'] },
  { label: '손님', slugs: ['members', 'inquiries', 'chatbot'] },
  { label: '홈페이지', slugs: ['content'] },
  { label: '설정·사용량', slugs: ['settings', 'usage'] },
]
