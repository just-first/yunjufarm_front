import './progress.css'

// 글자('올리는 중…') 대신 보이는 진행 표시.
//  - Spinner: 끝을 모르는 짧은 기다림 (버튼 안)
//  - UploadProgress: 사진 칸 안 진행 막대. progress가 null이면 준비 중(사진 줄이는 중)이라 막대가 오가고, 0~1이면 그만큼 찹니다.
//  - LoadingOverlay: 화면 전체를 살짝 덮는 로딩 창 (저장처럼 다른 걸 누르면 안 되는 동안)

export function Spinner({ size = 18, label }) {
  return (
    <span className="ui-spinner" style={{ '--size': `${size}px` }} role={label ? 'status' : undefined} aria-label={label}>
      <span aria-hidden="true" />
    </span>
  )
}

export function UploadProgress({ progress = null, label = '사진 올리는 중', caption }) {
  const pct = progress == null ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100)
  return (
    <span
      className="ui-upload"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
    >
      <Spinner size={26} />
      <span className={`ui-upload__bar${pct == null ? ' is-indeterminate' : ''}`}>
        <span style={pct == null ? undefined : { width: `${pct}%` }} />
      </span>
      <span className="ui-upload__pct" aria-hidden="true">
        {caption ?? (pct == null ? '준비 중' : `${pct}%`)}
      </span>
    </span>
  )
}

export function LoadingOverlay({ open, label }) {
  if (!open) return null
  return (
    <div className="ui-overlay" role="alertdialog" aria-modal="true" aria-label={label} aria-busy="true">
      <div className="ui-overlay__box">
        <Spinner size={40} />
        <p>{label}</p>
        <span className="ui-upload__bar is-indeterminate" aria-hidden="true">
          <span />
        </span>
      </div>
    </div>
  )
}
