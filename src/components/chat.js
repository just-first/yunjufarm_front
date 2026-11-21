export const OPEN_CHAT_EVENT = 'yunju:open-chat'

// 다른 화면(예: 상품 상세의 "AI 상담으로 문의하기")에서 플로팅 상추봇 창을 엽니다.
// start: 'recommend'면 열자마자 맞춤 상품 추천 질문을 시작합니다. (상단 메뉴 '맞춤 추천')
export const openChat = (start) =>
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: typeof start === 'string' ? { start } : {} }))

// 판매자 센터(와 개발용 시안) 화면인지. 이 화면에는 손님용 상담 버튼을 띄우지 않고, 모바일 상단바를 줄입니다.
export const isSellerPath = (pathname = '') => pathname.startsWith('/seller/') || pathname === '/seller' || pathname.startsWith('/demo/seller')
