// 평균 별점을 소수 첫째 자리로 반올림합니다. 상품 카드(목록)와 상품 상세가 같은 값을 보이도록 함께 씁니다.
// toFixed(1)은 4.35를 4.3으로 내리는 등 부동소수점 때문에 어긋날 수 있어 Math.round를 씁니다.

/** @param {number} sum 별점 합계 @param {number} count 후기 수 @returns {number} 후기가 없으면 0 */
export const averageRating = (sum, count) => (count ? Math.round((sum / count) * 10) / 10 : 0)
