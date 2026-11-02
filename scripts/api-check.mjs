// 외부 API 키가 제대로 들어갔는지 터미널에서 확인합니다. (발급 방법: docs/external-apis.md)
// 사용법: npm run api:check [사업자번호]
//   npm run api:check                → 윤주농업법인 번호로 사업자 확인
//   npm run api:check -- 1234567890  → 다른 번호로 사업자 확인
//
// 개발 서버 없이 앱이 쓰는 코드(src/lib/biz · src/lib/prices)를 그대로 불러 실제 API를 부릅니다.
// 키가 없는 항목은 건너뛰고, 있는 것만 시험합니다. DB에는 아무것도 쓰지 않습니다.
import { formatBizNumber, isValidBizNumber } from '../src/lib/biz/businessNumber.js'
import { checkBizStatus, lookupMailOrder } from '../src/lib/biz/verify.js'
import { fetchRetailPrices, pickMarketPrices } from '../src/lib/prices/kamis.js'

const bizNumber = process.argv[2] ?? '235-87-03341'
const has = (...names) => names.every((n) => process.env[n]?.trim())
const won = (n) => `${n.toLocaleString('ko-KR')}원`
let failed = 0

async function section(title, keys, run) {
  console.log(`\n[${title}]`)
  if (!has(...keys)) {
    console.log(`  건너뜀 — ${keys.join(' · ')} 없음 (.env.local)`)
    return
  }
  try {
    await run()
  } catch (error) {
    failed += 1
    console.log(`  실패: ${error.message}`)
  }
}

await section('사업자 확인 — 국세청 상태조회', ['DATA_GO_KR_SERVICE_KEY'], async () => {
  if (!isValidBizNumber(bizNumber)) throw new Error(`${bizNumber}는 사업자등록번호 형식이 아닙니다.`)
  const s = await checkBizStatus(bizNumber)
  console.log(`  ${formatBizNumber(bizNumber)}: ${s.state}${s.taxType ? ` · ${s.taxType}` : ''}`)
})

await section('사업자 확인 — 공정위 통신판매업 신고', ['DATA_GO_KR_SERVICE_KEY'], async () => {
  const m = await lookupMailOrder(bizNumber)
  if (!m) {
    console.log('  신고 정보 없음 (통신판매업 신고를 안 했거나 번호가 다름) — 키는 정상입니다.')
    return
  }
  console.log(`  상호 ${m.shopName} · 대표 ${m.ceoName} · 신고번호 ${m.mailOrderNumber} · ${m.state}`)
  console.log(`  ${m.address ?? '주소 없음'}`)
})

await section('KAMIS 소매 시세', ['KAMIS_CERT_KEY', 'KAMIS_CERT_ID'], async () => {
  // 주말·공휴일엔 자료가 없어 최근 7일 안에서 자료가 있는 날을 찾습니다.
  for (let back = 0; back < 7; back += 1) {
    const d = new Date(Date.now() - back * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    const rows = await fetchRetailPrices(d)
    if (!rows.length) continue
    const picked = pickMarketPrices(rows)
    console.log(`  ${d} 조사분 · 품목 ${rows.length}행 중 우리 원물 ${picked.length}개`)
    for (const p of picked) console.log(`  ${p.produce.padEnd(5, '　')} ${won(p.price).padStart(9)} / ${p.unit} (${p.kindName} ${p.grade ?? ''})`)
    return
  }
  console.log('  최근 7일 자료가 없습니다. KAMIS 사이트 공지를 확인하세요.')
})

console.log(failed ? `\n${failed}개 실패. 위 메시지를 확인하세요.` : '\n끝. 건너뛴 항목은 키를 넣고 다시 돌려 보세요.')
process.exit(failed ? 1 : 0)
