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
