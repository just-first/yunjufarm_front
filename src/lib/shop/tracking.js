// 택배사 + 송장번호 → 배송 조회 주소. 택배 조회 API를 붙이기 전까지 손님이 택배사 조회 화면으로 바로 갈 수 있게 합니다.
// 택배사 홈페이지 주소가 확실한 곳만 직접 연결하고, 나머지는 네이버 택배 조회 검색으로 보냅니다(택배사 이름 + 번호).
// 택배사 이름은 판매자 발송 엑셀 목록(src/lib/seller/orderSheet.js CARRIERS)과 같습니다.

const DIRECT = {
  CJ대한통운: (no) => `https://trace.cjlogistics.com/next/tracking.html?wblNo=${no}`,
  우체국택배: (no) => `https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=${no}`,
}

const digits = (v) => String(v ?? '').replace(/[^0-9A-Za-z]/g, '')

/** 배송 조회 주소. 송장번호가 없으면 null */
export function trackingUrl(carrier, trackingNo) {
  const no = digits(trackingNo)
  if (!no) return null
  const name = String(carrier ?? '').replace(/\s+/g, '')
  const direct = DIRECT[name]
  if (direct) return direct(encodeURIComponent(no))
  return `https://search.naver.com/search.naver?query=${encodeURIComponent(`${name || '택배'} ${no}`)}`
}
