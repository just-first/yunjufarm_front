export const OPEN_CHAT_EVENT = 'yunju:open-chat'

// 다른 화면(예: 상품 상세의 "AI 상담으로 문의하기")에서 플로팅 상추봇 창을 엽니다.
export const openChat = () => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))
