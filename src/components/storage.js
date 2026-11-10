// 백엔드 연동 전까지 장바구니·주문을 브라우저 localStorage에 보관합니다.
export const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 화면을 닫으면 사라집니다.
  }
}
