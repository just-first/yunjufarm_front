import { BLOCK_TEXT_MAX, BLOCK_TITLE_MAX, MAX_BLOCKS, PHOTO_SLOTS } from '../productForm.js'

// 상품 등록의 '사진+글 카드'. 카드 하나 = 사진 1장 + 제목 + 글.
// 저장 모양은 그대로입니다(서버·DB 변경 없음). 카드에서 두 가지를 만듭니다.
//   - 사진이 있는 카드 → 상세페이지 맨 위 사진 넘김(갤러리). ★대표 카드가 첫 장, 나머지는 카드 순서대로 (PHOTO_SLOTS 자리 순서)
//   - 제목·글이 있는 카드 → 설명 아래 '사진·글' 블록 (카드 순서대로)

export const GALLERY_MAX = PHOTO_SLOTS.length
// 카드는 블록·사진 넘김 한도(5)만큼 만들 수 있습니다. 예전에 따로 넣은 사진·블록을 불러오면 넘을 수 있습니다.
export const MAX_CARDS = Math.min(MAX_BLOCKS, GALLERY_MAX)

let seq = 0
export const newCard = (patch = {}) => ({ id: `card${Date.now().toString(36)}${(seq++).toString(36)}`, image: '', title: '', text: '', hero: false, ...patch })

const hasText = (c) => Boolean(c.title.trim() || c.text.trim())

/** ★대표는 사진이 있는 카드 하나에만. 없으면 사진이 있는 첫 카드가 대표입니다. */
export function normalizeHero(cards) {
  const heroId = cards.find((c) => c.hero && c.image)?.id ?? cards.find((c) => c.image)?.id
  return cards.map((c) => (c.hero === (c.id === heroId) ? c : { ...c, hero: c.id === heroId }))
}

/** 저장된 사진(자리별)·블록 → 카드. 같은 사진을 쓴 블록은 그 카드의 글이 됩니다. */
export function cardsFrom(photos = {}, blocks = []) {
  const cards = []
  for (const { slot } of PHOTO_SLOTS) {
    const url = photos[slot]
    if (!url || cards.some((c) => c.image === url)) continue
    const block = blocks.find((b) => b.image === url)
    cards.push(newCard({ image: url, hero: slot === PHOTO_SLOTS[0].slot, title: block?.title ?? '', text: block?.text ?? '' }))
  }
  for (const b of blocks) {
    if (b.image && cards.some((c) => c.image === b.image)) continue
    cards.push(newCard({ image: b.image ?? '', title: b.title ?? '', text: b.text ?? '' }))
  }
  return normalizeHero(cards)
}

// 사진 넘김에 들어갈 카드: 대표 먼저, 나머지는 카드 순서. 한도를 넘는 사진은 들어가지 않습니다.
const galleryCards = (cards) => {
  const withImage = cards.filter((c) => c.image)
  return [...withImage.filter((c) => c.hero), ...withImage.filter((c) => !c.hero)].slice(0, GALLERY_MAX)
}
const blockCards = (cards) => cards.filter(hasText).slice(0, MAX_BLOCKS)

/** 카드 → 저장·미리보기 값 { photos: {hero: url, texture: url, …}, blocks: [{image, title, text}] } */
export function cardsToPage(cards) {
  return {
    photos: Object.fromEntries(galleryCards(cards).map((c, i) => [PHOTO_SLOTS[i].slot, c.image])),
    blocks: blockCards(cards).map((c) => ({
      image: c.image,
      title: c.title.trim().slice(0, BLOCK_TITLE_MAX),
      text: c.text.trim().slice(0, BLOCK_TEXT_MAX),
    })),
  }
}

/** 손님에게 안 보이는 카드 id (사진 넘김도 꽉 찼고 글도 없거나, 블록이 꽉 찬 경우) */
export function hiddenCards(cards) {
  const shown = new Set([...galleryCards(cards), ...blockCards(cards)].map((c) => c.id))
  return new Set(cards.filter((c) => (c.image || hasText(c)) && !shown.has(c.id)).map((c) => c.id))
}
