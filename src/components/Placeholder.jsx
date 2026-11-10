// 실제 사진·데이터가 들어오기 전까지 자리를 잡아두는 임시 블록입니다.
// 교체할 때는 <Placeholder>를 <img> 또는 실제 값으로 바꾸면 됩니다.

export default function Placeholder({ label = '이미지', size, ratio = '4 / 3', className = '' }) {
  return (
    <div className={`ph ${className}`} style={{ aspectRatio: ratio }} role="img" aria-label={`${label} 자리 (임시)`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="2" />
        <path d="m21 16-5-5-9 9" />
      </svg>
      <span className="ph__label">{label}</span>
      {size && <span className="ph__size">{size}</span>}
    </div>
  )
}

// 글자 데이터 자리. 값이 정해지지 않은 항목에 씁니다.
export function Tbd({ children = '입력 예정' }) {
  return <span className="tbd">{children}</span>
}
