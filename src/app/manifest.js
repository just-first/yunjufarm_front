import { SITE_DESCRIPTION } from '@/lib/site.js'

// 휴대폰 '홈 화면에 추가' 정보 (/manifest.webmanifest). 색은 globals.css의 --forest(테마)·--page-bg(바탕)
export default function manifest() {
  return {
    name: '윤주 로컬마켓',
    short_name: '윤주',
    description: SITE_DESCRIPTION,
    lang: 'ko',
    start_url: '/',
    display: 'standalone',
    background_color: '#fafaf8',
    theme_color: '#2c5530',
    icons: [
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  }
}
