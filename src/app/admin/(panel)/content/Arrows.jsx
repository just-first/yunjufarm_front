'use client'

// 목록 순서를 한 칸씩 옮기는 ▲▼ 버튼
export default function Arrows({ label, first, last, onMove }) {
  return (
    <span className="content-arrows">
      <button type="button" className="admin-btn" disabled={first} aria-label={`${label} 위로`} onClick={() => onMove(-1)}>
        ▲
      </button>
      <button type="button" className="admin-btn" disabled={last} aria-label={`${label} 아래로`} onClick={() => onMove(1)}>
        ▼
      </button>
    </span>
  )
}
