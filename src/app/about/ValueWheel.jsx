import { HandshakeIcon, HeadsetIcon, SproutIcon } from '@/components/Icons.jsx'

// 윤주가 중요하게 생각하는 7가지 (출처: 윤주 홈페이지 회사소개 그림)
// 순서는 원 그림 그대로, 왼쪽 위 '프리미엄 품질관리'부터 시계 방향입니다.
const VALUES = [
  { title: ['프리미엄', '품질관리'], icon: <path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /> },
  { title: ['사회적', '가치창출'], icon: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /> },
  { title: ['지속가능한', '로컬푸드'], Icon: SproutIcon },
  {
    title: ['소량', '맞춤형생산'],
    icon: (
      <>
        <path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </>
    ),
  },
  { title: ['콜드체인', '시스템'], icon: <path d="M12 2v20M4.9 6l14.2 12M19.1 6L4.9 18M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" /> },
  { title: ['올인원', '고객서비스'], Icon: HeadsetIcon },
  { title: ['지역 상생', '네트워크'], Icon: HandshakeIcon },
]

// 바닥 가운데(콜드체인, 5번째)가 정확히 아래(90°)에 오도록 각도를 맞춥니다.
const STEP = 360 / VALUES.length
const RADIUS = 38 // 원 그림 중심에서 각 가치까지의 거리 (%)
const placed = VALUES.map((v, i) => {
  const rad = ((90 + (i - 4) * STEP) * Math.PI) / 180
  return { ...v, x: 50 + RADIUS * Math.cos(rad), y: 50 + RADIUS * Math.sin(rad) }
})

export default function ValueWheel() {
  return (
    <div className="values">
      <svg className="values__lines" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" />
        {placed.map((v) => (
          <line key={v.title.join()} x1="50" y1="50" x2={v.x} y2={v.y} />
        ))}
      </svg>
      <div className="values__center">
        <span>윤주(주)</span>
      </div>
      <ul className="values__list">
        {placed.map(({ title, icon, Icon, x, y }) => (
          <li key={title.join()} className="values__item" style={{ '--x': `${x}%`, '--y': `${y}%` }}>
            {Icon ? (
              <Icon className="values__icon" />
            ) : (
              <svg className="values__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {icon}
              </svg>
            )}
            <span>
              {title[0]}
              <br />
              {title[1]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
