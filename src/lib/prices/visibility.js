// 손님 화면에 KAMIS 시세(시장 소매가) 비교를 보여 줄지. 2026-11 임시로 끔.
// 끈 동안에도 하루 1회 수집(/api/cron/market-prices)과 관리자 → 상품 관리의 시세 비교는 그대로 돌아갑니다.
// 다시 켜려면 true로 바꾸고 배포하면 됩니다. (상품 상세 '시장 소매가 참고' 줄, 판매자 화면 안내 문구가 함께 돌아옴)
export const SHOW_MARKET_PRICE = false
