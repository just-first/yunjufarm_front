import { ImageResponse } from 'next/og'

// 아이폰 '홈 화면에 추가' 아이콘 (180×180 PNG). 아이폰은 SVG 아이콘을 못 써서 public/favicon.svg와 같은 그림을 PNG로 만듭니다.
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8f6ef' }}>
        <svg width="156" height="156" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="30" fill="#3E7B4F" />
          <path d="M32 52c-11 0-18-7-18-16 0-6 4-11 9-12 1-7 5-11 9-11s8 4 9 11c5 1 9 6 9 12 0 9-7 16-18 16z" fill="#A8C686" />
          <path d="M32 50V24M32 36l-7-6M32 42l8-7" stroke="#F8F6EF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      </div>
    ),
    size,
  )
}
