import { company } from '@/data/company.js'

// 반드시 같은 내용으로 안내해야 하는 문의는 AI에 맡기지 않고 정해진 글로 바로 답합니다.
// AI는 매번 표현이 달라지고 연락처를 빠뜨릴 수 있지만, 여기 글은 늘 그대로 나갑니다.
// AI를 부르지 않으니 OpenRouter 키가 없어도 답하고 비용도 들지 않습니다.
//
// /api/ai 라우트가 관리자 답변(chatbot_cache)보다 먼저 봅니다.
// 글 속 /support는 채팅창이 "1:1 문의 남기기" 버튼으로 바꿔 보여 줍니다.

const { phone, hours } = company

// 교환·환불은 사진 확인이 필요하고 상추봇이 처리를 약속할 수 없어서(prompt.js 원칙 5),
// 게시판과 고객센터를 함께 알려 사람이 바로 이어받게 합니다.
const REFUND = /교환|환불|반품/

export const REFUND_ANSWER = `교환·환불은 상품을 받으신 뒤 24시간 이내에 상품 사진과 함께 문의해 주시면 확인 후 도와드려요.

- 1:1 문의 게시판(/support)에 사진과 함께 남겨 주세요.
- 고객센터 ${phone} (${hours.weekday}, ${hours.lunch}, ${hours.closed})`

/**
 * 정해진 답이 있는 질문이면 그 답을 돌려줍니다.
 *
 * @param {string} question 고객의 마지막 질문
 * @returns {string | null}
 */
export function fixedAnswer(question) {
  if (REFUND.test(question)) return REFUND_ANSWER
  return null
}
