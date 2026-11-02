// 윤주 홈페이지(https://yunjufarm.co.kr)에 올라 있는 윤주 상품 11개를 DB에 넣습니다.
//
//   node --env-file=.env.local scripts/seed-yunju-products.mjs
//
// 값은 2026-11-02에 홈페이지에서 확인한 것만 씁니다.
//   - 상품명·소개 문구·태그·사진·상세 이미지: 각 상품 페이지 (product_01/1~4, product_02/1~7)
//   - 농축액 5종(윤주톡톡)의 표시사항(품목보고번호·원재료·소비기한·알레르기·영양정보): 상세 이미지 속 표시사항 표
//   - 농축액 가격 31,000원·한 번에 1~10개: 팀 결정값 (홈페이지에 가격 없음)
// 홈페이지에 없는 값은 지어내지 않습니다.
//   - 법정 표시 항목인데 확인되지 않은 값은 '확인 중'으로 넣습니다 (팀 결정, 2026-11-02)
//   - 가격을 모르는 과일 세트·배즙은 가격 0, 작성 중(draft)으로 넣습니다. 생산자 센터 '고치기'에서 가격을 넣으면 판매 시작
//   - 수량은 등록 화면 기본값(10)으로 넣습니다.
//
// 여러 번 실행해도 안전합니다. 같은 이름의 상품이 윤주 농가에 이미 있으면 건너뜁니다.

import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const SELLER_ID = '00000000-0000-4000-8000-0000000000a1' // 윤주 사업자 정보로 등록된 판매자 (supabase/seed.sql)
const FARMER_ID = '00000000-0000-4000-8000-000000000007' // 윤주(주)농업회사법인 (가공품·선물세트)
const SITE = 'https://yunjufarm.co.kr'
const BUCKET = 'product-images'
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36' }
const CHECKING = '확인 중'

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const must = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

// ── 공통 값 ─────────────────────────────────────────────

const BASE_DESC =
  '높은 과육 함량과 천연 향료 사용으로 과일 본연의 풍미가 풍부하며, 대용량 제조가 가능해 카페나 행사에서 활용하기 좋습니다. HACCP 인증을 받은 철저한 관리 시스템으로 건강한 먹거리를 제공합니다.'
const ALLERGY =
  '본 제품은 난류, 우유, 메밀, 땅콩, 고등어, 게, 새우, 돼지고기, 복숭아, 토마토를 생산한 제품과 같은 제조시설에서 제조하고 있습니다.'
const MAKER = '쏘울코리아팜 주식회사농업회사법인'
const nutrition = (kcal, [sodium, carbs, sugars, fat, trans, sat, chol, protein]) => ({
  basis: '100g',
  total: '1900g',
  kcal,
  items: [
    ['나트륨', sodium], ['탄수화물', carbs], ['당류', sugars], ['지방', fat],
    ['트랜스지방', trans], ['포화지방', sat], ['콜레스테롤', chol], ['단백질', protein],
  ].map(([name, amount]) => ({ name, amount })),
})

// 윤주톡톡 농축액: 표시사항 표가 있는 5종
const toktok = (page, fruit, { report, ingredients, nutrition: nut, dishes, summary, allergy = ALLERGY, storageTip }) => ({
  page,
  name: `[윤주톡톡] ${fruit}베이스`,
  category: 'base',
  status: 'active',
  options: [{ amount: 1.9, unit: 'kg', price: 31000, stock: 10 }],
  maxPerOrder: 10,
  facts: {
    origin: '국산(충청남도 아산시)',
    producer: MAKER,
    producer_address: CHECKING,
    consumer_phone: '041-544-2566',
    food_type: '음료베이스',
    item_report_no: report,
    ingredients,
    consume_by_rule: '제조일로부터 18개월',
    storage_type: '실온',
    packaging: '플라스틱, 뚜껑(PE)',
    certification: 'HACCP',
    safety_notice: allergy,
    nutrition: nut,
  },
  copy: {
    summary,
    description: [BASE_DESC],
    storage_tip: storageTip ?? '직사광선을 피하고 서늘한 곳에 보관하세요.',
    dishes,
    tags: ['과일 농축액', '카페용', '에이드', '대용량'],
  },
})

// 표시사항 표가 없는 농축액 2종: 법정 항목은 '확인 중'
const plainBase = (page, fruit) => ({
  page,
  name: fruit,
  category: 'base',
  status: 'active',
  options: [{ amount: 1.9, unit: 'kg', price: 31000, stock: 10 }],
  maxPerOrder: 10,
  facts: {
    origin: CHECKING,
    producer: CHECKING,
    producer_address: CHECKING,
    consumer_phone: '041-544-2566',
    food_type: CHECKING,
    item_report_no: CHECKING,
    ingredients: CHECKING,
    consume_by_rule: CHECKING,
    certification: 'HACCP',
  },
  copy: {
    summary: `${fruit} 과일 농축액 베이스`,
    description: [BASE_DESC],
    dishes: [],
    tags: ['과일 농축액', '카페용', '대용량'],
  },
})

const PRODUCTS = [
  toktok('product_02/1', '자몽', {
    report: '2016046103738',
    ingredients: '레드자몽농축액(47.91%), 자몽열매펄프(23%), 액상과당, 백설탕, 합성향료, 비타민C, 식용색소적색제2호, 안식향산나트륨, 수크랄로스',
    nutrition: nutrition(221, ['57mg', '53g', '46g', '0g', '0g', '0g', '0mg', '2g']),
    summary: '자몽청·자몽에이드·자몽차 원액',
    dishes: ['자몽청', '자몽에이드', '자몽차'],
  }),
  plainBase('product_02/2', '딸기'),
  plainBase('product_02/3', '청포도'),
  toktok('product_02/4', '유자', {
    report: '2016046103740',
    ingredients: '유자절임(45%), 유자과즙(20%), 액상과당, 백설탕, 구연산, 비타민C, 유자향(0.8%), 카르복시메틸셀룰로오스, 수크랄로스, 식용색소황색제4호, 안식향산나트륨, 정제수',
    nutrition: nutrition(219, ['38mg', '54g', '46g', '0g', '0g', '0g', '0mg', '1.0g']),
    summary: '유자청·유자차·유자에이드 원액',
    dishes: ['유자청', '유자차', '유자에이드'],
  }),
  toktok('product_02/5', '레몬', {
    report: '2016046103737',
    ingredients: '백설탕, 레몬농축액(33%), 레몬과육(13%), 액상과당, 레몬향(0.7%), 비타민C, 안식향산나트륨, 식용색소황색제4호, 수크랄로스, 정제수',
    nutrition: nutrition(272, ['39mg', '67g', '58g', '0g', '0g', '0g', '0mg', '1.0g']),
    summary: '레몬청·레몬에이드·레몬차 원액',
    dishes: ['레몬청', '레몬에이드', '레몬차'],
  }),
  toktok('product_02/6', '패션후르츠', {
    report: '2016046103752',
    ingredients: '패션후르츠농축액(70%), 백설탕, D-소비톨, 카르복시메틸셀룰로오스, 패션후르츠향(0.25%), 아세설팜칼륨, 안식향산나트륨, 구연산삼나트륨, 수크랄로스, 정제수',
    nutrition: nutrition(230, ['47.88mg', '44.64g', '33.69g', '1.61g', '0g', '0.16g', '0mg', '1.0g']),
    summary: '패션후르츠청 에이드 원액 (카페용)',
    dishes: ['패션후르츠청', '패션후르츠 에이드'],
  }),
  toktok('product_02/7', '복숭아', {
    report: '2016046103751',
    ingredients: '백설탕, 냉동복숭아(35%), 복숭아농축액(10%), 복숭아향(0.5%), 카복시메틸셀룰로오스, 비타민C, 구연산, 식용색소적색제2호, 안식향산나트륨, 수크랄로스, 정제수',
    nutrition: nutrition(217, ['56mg', '53g', '49g', '0g', '0g', '0g', '0mg', '1.0g']),
    summary: '복숭아청·복숭아에이드·복숭아차 원액',
    dishes: ['복숭아청', '복숭아에이드', '복숭아차'],
    allergy:
      '본 제품은 복숭아, 토마토, 난류, 우유, 메밀, 대두, 밀, 잣, 땅콩, 게, 새우, 돼지고기, 고등어, 아황산류, 호두, 닭고기, 쇠고기, 오징어, 조개류(굴,전복,홍합)를 사용한 제품과 같은 제조시설에서 제조하고 있습니다.',
    storageTip: '직사광선을 피해 서늘한 곳에 보관하시고, 개봉 후에는 냉장 보관하시거나 빨리 드세요. 희석용이므로 반드시 희석하여 드세요.',
  }),
  // ── 가격이 홈페이지에 없어 작성 중으로 넣는 상품 ──
  {
    page: 'product_01/1',
    name: '프리미엄 도라지 배즙 선물 세트',
    category: 'base',
    status: 'draft',
    options: [25, 50, 100].map((n) => ({ amount: n, unit: '개', price: 0, stock: 10 })),
    facts: {
      origin: '국산(충남 천안 성환)',
      producer: '윤주(주)농업회사법인',
      producer_address: CHECKING,
      consumer_phone: '041-544-2566',
      food_type: CHECKING,
      item_report_no: CHECKING,
      ingredients: CHECKING,
      consume_by_rule: CHECKING,
    },
    copy: {
      summary: '천안 성환 명품 배로 만든 100% 배즙',
      description: [
        '천안 성환에서 자란 명품 배로 만든 100% 배즙 그대로의 건강한 맛.',
        '황토질 토양과 깨끗한 해풍, 큰 일교차 속에서 자란 당도 높은 성환 배로 착즙하여 만들었습니다. 친환경 도라지 제품이 첨가되어 무색소, 인공 감미료 없이 자연 그대로의 달콤함과 신선함을 담았습니다.',
      ],
      dishes: [],
      tags: ['과일즙'],
    },
  },
  {
    page: 'product_01/2',
    name: '명품 사과세트',
    category: 'set',
    status: 'draft',
    produceItem: '사과',
    options: [3, 5].map((n) => ({ amount: n, unit: 'kg', price: 0, stock: 10 })),
    facts: { origin: '국산(충남 중심, 경북 안동 등)', producer: '윤주(주)농업회사법인' },
    copy: {
      summary: '충남·안동 등에서 고른 상급 품질의 사과',
      description: [
        '사과 재배에 적합한 기후나 토양에서 일정한 일조량을 받고 자란 사과는 선홍색 빛을 띠며 당도가 높아 맛이 뛰어납니다.',
        '충남 지역을 중심으로 안동 등 상급 품질의 사과만을 선별하여 구성하고 있습니다.',
      ],
      dishes: [],
      tags: ['선물세트', '제철과일'],
    },
  },
  {
    page: 'product_01/3',
    name: '명품 사과 배 혼합세트',
    category: 'set',
    status: 'draft',
    options: [{ amount: 1, unit: '박스', price: 0, stock: 10 }],
    facts: { origin: '국산(충남 천안)', producer: '윤주(주)농업회사법인' },
    copy: {
      summary: '성환 배와 천안 사과를 한 상자에',
      description: [
        '과즙이 풍부한 성환 배와 선홍색 빛깔의 천안 사과를 한 번에 즐길 수 있는 혼합 과일세트로, 천안 지역을 대표하는 신선한 제철 과일들을 특별하게 구성했습니다.',
      ],
      dishes: [],
      tags: ['선물세트', '제철과일'],
    },
  },
  {
    page: 'product_01/4',
    name: '천안 성환 명품 배',
    category: 'set',
    status: 'draft',
    produceItem: '배',
    options: [5, 7.5, 15].map((n) => ({ amount: n, unit: 'kg', price: 0, stock: 10 })),
    facts: { origin: '국산(충남 천안 성환)', producer: '윤주(주)농업회사법인' },
    copy: {
      summary: '1909년부터 배를 키워 온 천안 성환의 배',
      description: [
        '1909년부터 배 재배가 시작된 이곳은 황토질 토양, 깨끗한 해풍, 일교차가 큰 기후까지 배가 자라기에 좋은 자연조건을 갖췄습니다.',
        '성환에서 자란 배는 과즙이 풍부하고 당도가 높아 전국은 물론 해외 시장에서도 그 품질을 인정받고 있습니다.',
      ],
      dishes: [],
      tags: ['선물세트', '제철과일'],
    },
  },
]

// ── 홈페이지에서 사진 주소 찾기 ───────────────────────────

async function pageImages(page) {
  const html = await (await fetch(`${SITE}/${page}`, { headers: UA })).text()
  const article = html.match(/<article[^>]*id="bo_v"[\s\S]*?<\/article>/)?.[0] ?? html
  const photos = [...new Set([...article.matchAll(/<img[^>]+src="([^"]*\/data\/file\/product_0\d\/[^"]+)"/g)].map((m) => m[1]))]
    .filter((u) => !u.includes('thumb-'))
    .slice(0, 3)
  const editor = article.match(/<img[^>]+src="([^"]*\/data\/editor\/[^"]+)"/)?.[1]
  const abs = (u) => (u.startsWith('http') ? u : `${SITE}${u}`)
  return { photos: photos.map(abs), detail: editor ? abs(editor) : null }
}

async function upload(url, path) {
  const res = await fetch(url, { headers: UA })
  if (!res.ok) throw new Error(`사진을 받지 못했습니다 ${res.status} ${url}`)
  const type = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
  must(await sb.storage.from(BUCKET).upload(path, Buffer.from(await res.arrayBuffer()), { contentType: type, upsert: true }))
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

// ── 넣기 ──────────────────────────────────────────────────

const SLOTS = ['hero', 'texture', 'contents']

async function seedProduct(p) {
  const existing = must(await sb.from('products').select('id').eq('farmer_id', FARMER_ID).eq('name', p.name).maybeSingle())
  if (existing) return `건너뜀 (이미 있음) ${p.name}`

  const id = randomUUID()
  const key = p.page.replace('/', '-')
  const { photos, detail } = await pageImages(p.page)
  const images = []
  for (const [i, url] of photos.entries()) {
    images.push({ slot: SLOTS[i], url: await upload(url, `${SELLER_ID}/yunju/${key}-${i}.jpg`) })
  }
  if (detail) images.push({ slot: 'detail', url: await upload(detail, `${SELLER_ID}/yunju/${key}-detail.jpg`) })

  const labels = p.options.map((o) => `${o.amount}${o.unit}`)
  const [main] = p.options
  const now = new Date().toISOString()
  must(
    await sb.from('products').insert({
      id,
      slug: id.slice(0, 8),
      seller_id: SELLER_ID,
      farmer_id: FARMER_ID,
      category: p.category,
      name: p.name,
      price: main.price,
      unit: labels[0],
      produce_item: p.produceItem ?? null,
      max_per_order: p.maxPerOrder ?? null,
      stock: 0,
      status: 'draft',
      price_updated_at: now,
      created_at: now,
      updated_at: now,
    }),
  )
  try {
    must(
      await sb.from('product_facts').insert({
        product_id: id,
        is_imported: false,
        extra: { source: `${SITE}/${p.page}` },
        net_weight: labels.join(' / '),
        ...p.facts,
      }),
    )
    must(
      await sb.from('product_options').insert(
        p.options.map((o, i) => ({
          id: randomUUID(),
          product_id: id,
          label: labels[i],
          amount: o.amount,
          amount_unit: o.unit,
          price: o.price,
          stock: o.stock,
          sort_order: i,
          is_active: true,
        })),
      ),
    )
    must(
      await sb.from('product_images').insert(
        images.map((img, i) => ({ product_id: id, url: img.url, slot: img.slot, alt: p.name, sort_order: i })),
      ),
    )
    must(
      await sb.from('product_copy').insert({
        product_id: id,
        status: 'published',
        summary: p.copy.summary,
        description: p.copy.description,
        storage_tip: p.copy.storage_tip ?? null,
        dishes: p.copy.dishes,
        tags: p.copy.tags,
        author: 'seller',
        source_hash: null,
        model: null,
        prompt_version: null,
        warnings: [],
        generated_at: now,
        approved_at: now,
      }),
    )
    if (p.status !== 'draft') must(await sb.from('products').update({ status: p.status }).eq('id', id))
  } catch (error) {
    await sb.from('products').delete().eq('id', id)
    throw new Error(`${p.name}: ${error.message}`)
  }
  return `넣음 (${p.status === 'draft' ? '작성 중' : '판매 중'}, 사진 ${images.length}장) ${p.name}`
}

// 윤주 가공품·선물세트용 농가. 판매자(a1)는 윤주 사업자 정보로 등록돼 있습니다.
must(
  await sb.from('farmers').upsert(
    { id: FARMER_ID, seller_id: SELLER_ID, name: '윤주(주)농업회사법인', region: '충남 천안' },
    { onConflict: 'id', ignoreDuplicates: true },
  ),
)

for (const p of PRODUCTS) {
  try {
    console.log(await seedProduct(p))
  } catch (error) {
    console.error('실패', error.message)
  }
}
