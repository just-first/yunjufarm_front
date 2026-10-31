import { getProductDetail } from './productDetails.js'

// 상품별 '어울리는 요리' 중 레시피로 추천할 것. '생과'는 요리가 아니라서 뺍니다.
export const recipesOf = (product) => getProductDetail(product.id).dishes?.filter((d) => d !== '생과') ?? []

// 요리 완성 사진. 사진이 없는 요리는 재료(상품) 사진을 대신 씁니다.
const DISH_PHOTOS = {
  고구마라떼: '/images/dish-sweet-potato-latte.png',
}

export const dishPhotoOf = (dish) => DISH_PHOTOS[dish] ?? null
