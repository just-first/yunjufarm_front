'use client'

// 편집 패널 아래 버튼 줄: 기존 항목이면 삭제, 그리고 저장
export default function EditorFooter({ onDelete, onSave, canSave, saveLabel = '저장' }) {
  return (
    <>
      {onDelete && (
        <button type="button" className="admin-btn admin-btn--danger" onClick={onDelete}>
          삭제
        </button>
      )}
      <button type="button" className="admin-btn admin-btn--primary" disabled={!canSave} onClick={onSave}>
        {saveLabel}
      </button>
    </>
  )
}

// 편집 패널이 화면을 덮고 있어도 저장 실패 문구가 보이게 패널 안에도 띄웁니다.
export function DrawerError({ message }) {
  if (!message) return null
  return (
    <p className="admin-panel__note" role="alert">
      {message}
    </p>
  )
}
