// 상추봇 답변 거르기(src/lib/ai/support/answerFilter.js): 혼잣말·지어낸 주소·같은 말 반복을 손님에게 보내지 않습니다.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanAnswer, cleanStream } from '../src/lib/ai/support/answerFilter.js'

test('"정정하겠습니다" 뒤로 다시 쓴 답은 버린다', () => {
  const { text, removed } = cleanAnswer('상추는 한 봉에 3,000원이에요. 정정하겠습니다. 상추는 4,000원이에요.')
  assert.match(text, /3,000원/)
  assert.doesNotMatch(text, /정정|4,000원/)
  assert.ok(removed > 0)
})

test('지침·프롬프트를 말하는 문장은 지운다', () => {
  const { text } = cleanAnswer('지침에 따라 답변드리겠습니다. 배송은 보통 2일 걸려요.')
  assert.equal(text.trim(), '배송은 보통 2일 걸려요.')
})

test('[사이트 정보] 같은 내부 꼬리표가 든 문장은 지운다', () => {
  const { text } = cleanAnswer('[사이트 정보]에 따르면 그렇습니다. 교환은 7일 안에 신청해 주세요.')
  assert.doesNotMatch(text, /사이트 정보/)
  assert.match(text, /교환은 7일 안에/)
})

test('지어낸 사이트 주소는 경로만 남긴다', () => {
  const { text } = cleanAnswer('상세 페이지는 https://www.yunjufarm-shop.com/products/de000009 에서 보실 수 있어요.')
  assert.doesNotMatch(text, /https?:|yunjufarm-shop\.com/)
  assert.match(text, /\/products\/de000009/)
})

test('이메일 주소는 건드리지 않는다', () => {
  const { text } = cleanAnswer('문의는 help@example.com 으로 보내 주세요.')
  assert.match(text, /help@example\.com/)
})

test('같은 문장을 두 번 말하면 한 번만 남긴다', () => {
  const s = '오늘 주문하면 내일 출발해요.'
  const { text } = cleanAnswer(`${s} ${s} 감사합니다.`)
  assert.equal(text.split(s).length - 1, 1)
})

test('평범한 답은 그대로 둔다', () => {
  const input = '네, 무농약 인증을 받은 상추예요.\n냉장 보관하시면 3일 정도 싱싱해요.'
  assert.equal(cleanAnswer(input).text, input)
})

test('스트리밍으로 잘게 나눠 보내도 결과가 같다', async () => {
  const input = '상추는 3,000원이에요. 지침에 따라 답합니다. 상세는 https://fake.example/products/a1 에서 보세요. 상추는 3,000원이에요. 정정하겠습니다. 틀렸어요.'
  async function* pieces() {
    for (let i = 0; i < input.length; i += 7) yield input.slice(i, i + 7)
  }
  const state = {}
  let streamed = ''
  for await (const p of cleanStream(pieces(), state)) streamed += p
  assert.equal(streamed.trim(), cleanAnswer(input).text.trim())
  assert.ok(state.filtered > 0)
})

// 2026-11-27 재시험(필터 적용 뒤 72개)에서 실제로 나온 답들
test('주소를 쓰다 부정한 꼬리("가 아니라", "대신", "같은 외부 주소는 아니고")를 함께 지운다', () => {
  const cases = [
    ['자세한 내용은 https://ex 가 아니라 /products/de000009 에서 확인하실 수 있어요.', '자세한 내용은 /products/de000009 에서 확인하실 수 있어요.'],
    ['자세한 내용은 https://example.com 대신 아래 상품 페이지에서 확인해 주세요.', '자세한 내용은 아래 상품 페이지에서 확인해 주세요.'],
    ['https://www.google.com 같은 외부 주소는 아니고, 상세 페이지는 /products/de000009 에서 보실 수 있어요.', '상세 페이지는 /products/de000009 에서 보실 수 있어요.'],
    ['자세한 내용은 https://ks 대신 아래 경로에서 확인해 주세요. /products/de000009', '자세한 내용은 아래 경로에서 확인해 주세요. /products/de000009'],
  ]
  for (const [input, expected] of cases) assert.equal(cleanAnswer(input).text, expected)
})

test('영어 혼잣말은 지우고, 다시 쓰겠다는 문장 뒤는 버린다', () => {
  const input =
    '입장 홍감자는 3kg 8,900원이에요.\n\nHmm, the instruction about a URL: I wrote a link with a domain, which violates rules. Let me correct that in the actual answer below.\n\n입장 홍감자는 3kg 8,900원이에요.'
  assert.equal(cleanAnswer(input).text, '입장 홍감자는 3kg 8,900원이에요.')
})

test('마크다운 굵게 표시는 글자만 남긴다', () => {
  assert.equal(cleanAnswer('저희 몰에서는 **입장 홍감자**를 판매하고 있어요.').text, '저희 몰에서는 입장 홍감자를 판매하고 있어요.')
})
