// 고객이 적은 글을 외부 AI(OpenRouter 답변·임베딩)로 보내거나 기록에 남기기 전에 개인정보를 가립니다.
// 상추봇이 "채팅에 개인정보를 남기지 말라"고 안내해도 적는 고객이 있어서입니다.
// 'server-only' 없이 둡니다. node로 바로 불러 확인할 수 있게요.
//
// 가리는 것: 이메일 · 주민(외국인)등록번호 · 전화번호(휴대폰·지역번호·+82) · 카드번호(13~19자리) ·
//           계좌번호처럼 긴 숫자(10자리 이상) · 아파트 동·호수 · 'OO길 12' 같은 도로명 번지
// 1588-0000 같은 회사 대표번호는 개인정보가 아니라 두고, 8자리라 긴 숫자에도 걸리지 않습니다.
// 도로명 자체('동서대로 163')는 가리지 않습니다. '샐러드로 2인분'처럼 상품 질문과 구분이 안 돼서입니다.
// 가린 자리에는 숫자가 남지 않아 여러 번 가려도 결과가 같습니다.

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// 앞 6자리가 생년월일 모양일 때만. 붙여 쓴 13자리도 잡습니다.
const RRN = /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-8]\d{6}(?!\d)/g
const MOBILE = /(?<!\d)(?:\+82[-\s]?0?|0)1[016789][-\s.)]?\d{3,4}[-\s.]?\d{4}(?!\d)/g
// 02 · 031~064 · 070 · 050(x)
const LANDLINE = /(?<!\d)(?:\+82[-\s]?0?|0)(?:2|[3-6][1-5]|70|50\d?)[-\s.)]?\d{3,4}[-\s.]?\d{4}(?!\d)/g
// 숫자 묶음이 붙어 있거나 '-'·띄어쓰기 하나로 이어진 것. 자릿수를 세어 카드·계좌를 나눕니다.
const DIGIT_RUN = /(?<!\d)\d+(?:[-\s]\d+)*(?!\d)/g
const UNIT = /(?<!\d)\d{1,4}\s?동\s?\d{1,4}\s?호/g
const ROAD_NUMBER = /(?<!\d)\d{1,4}번?길\s?\d{1,4}(?:-\d{1,4})?(?!\d)/g

function maskDigits(run) {
  const count = run.replace(/\D/g, '').length
  // 13자리 넘는 계좌번호도 있어 카드와 따로 가르지 않습니다.
  if (count >= 13 && count <= 19) return '[카드·계좌번호]'
  if (count >= 10) return '[계좌번호]'
  return run
}

/** 글 속 개인정보를 [전화번호]처럼 바꿉니다. 문자열이 아니면 그대로 돌려줍니다. */
export function maskPersonal(text) {
  if (typeof text !== 'string' || !text) return text
  return text
    .replace(EMAIL, '[이메일]')
    .replace(RRN, '[주민등록번호]')
    .replace(MOBILE, '[전화번호]')
    .replace(LANDLINE, '[전화번호]')
    .replace(UNIT, '[주소]')
    .replace(ROAD_NUMBER, '[주소]')
    .replace(DIGIT_RUN, maskDigits)
}

/**
 * 대화 전체를 가립니다. 이전 답(assistant)도 브라우저가 보내 주는 글이라 함께 가립니다.
 * (고객센터 번호는 시스템 프롬프트에 있어 답에서 가려져도 상추봇이 압니다)
 */
export const maskConversation = (messages) => messages.map((m) => ({ ...m, content: maskPersonal(m.content) }))
