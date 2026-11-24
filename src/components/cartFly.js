// 담기 버튼을 누르면 상품 사진이 작게 줄어들며 상단 장바구니 아이콘으로 스르륵 들어가고,
// 도착하면 아이콘이 살짝 한 번 커졌다 돌아옵니다. 눈에 튀지 않게 작고(36px) 짧게(0.55초) 움직입니다.
//
// - 장바구니 아이콘이 화면에 안 보이면(스크롤로 상단바가 접힘) 날리지 않습니다. 버튼의 '담았어요'로 충분합니다.
// - 움직임 줄이기를 켰으면 날리지 않습니다.
// - 날아가는 사진은 클릭·스크롤을 막지 않고(pointer-events: none), 끝나면 바로 지웁니다.

const DURATION = 550
const SIZE = 36

const onScreen = (r) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth

function settle(icon) {
  icon.classList.remove('is-got')
  void icon.offsetWidth // 연달아 눌러도 다시 움직이도록 처음부터 다시 겁니다
  icon.classList.add('is-got')
  setTimeout(() => icon.classList.remove('is-got'), 500)
}

/**
 * @param {HTMLElement} button 누른 담기 버튼
 * @param {HTMLImageElement | null} [photoEl] 날려 보낼 사진. 없으면 버튼이 든 카드에서 찾습니다.
 */
export function flyToCart(button, photoEl) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const icon = document.querySelector('.header__icon[href="/cart"]')
  const photo = photoEl ?? button?.closest('.product-card-wrap, .mk-card, article, li')?.querySelector('img')
  if (!icon || !photo || typeof document.body.animate !== 'function') return
  const to = icon.getBoundingClientRect()
  const from = photo.getBoundingClientRect()
  if (!onScreen(to) || !onScreen(from)) return

  const x0 = from.left + from.width / 2 - SIZE / 2
  const y0 = from.top + from.height / 2 - SIZE / 2
  const x1 = to.left + to.width / 2 - SIZE / 2
  const y1 = to.top + to.height / 2 - SIZE / 2

  const img = document.createElement('img')
  img.className = 'cart-fly'
  img.src = photo.currentSrc || photo.src
  img.alt = ''
  img.setAttribute('aria-hidden', 'true')
  document.body.append(img)

  // 곧게 가되 끝에서 살짝 감속하며 작아지고 흐려집니다. (포물선·튀는 효과 없이 담백하게)
  const anim = img.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0.95 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.4)`, opacity: 0.2 },
    ],
    { duration: DURATION, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' },
  )
  const done = () => {
    img.remove()
    settle(icon)
  }
  anim.onfinish = done
  anim.oncancel = done
}
