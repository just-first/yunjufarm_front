// 사이트 주소·이름. 검색엔진(robots·sitemap), 공유 미리보기(Open Graph), 앱 정보(manifest)에 씁니다.
// 배포 주소는 NEXT_PUBLIC_SITE_URL에 넣습니다. 비어 있으면 메일용 SITE_URL → Railway 기본 도메인 → localhost 순서로 씁니다.

const railway = process.env.RAILWAY_PUBLIC_DOMAIN
const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || (railway && `https://${railway}`) || 'http://localhost:3000'

/** 사이트 주소 (끝 / 없이). https://를 빼고 적어도 붙여 줍니다 */
export const SITE_URL = (/^https?:\/\//.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, '')

export const SITE_NAME = '윤주'
export const SITE_DESCRIPTION =
  '천안 지역 생산자가 직접 올린 로컬푸드를 산지·수확 시기와 함께 만나는 마켓, 윤주(주)농업회사법인'

// 카카오톡·검색 결과 공유 미리보기 기본값. 하위 페이지가 openGraph를 새로 쓰면 통째로 바뀌므로 펼쳐서(...) 씁니다.
export const OPEN_GRAPH = {
  type: 'website',
  locale: 'ko_KR',
  siteName: SITE_NAME,
}
