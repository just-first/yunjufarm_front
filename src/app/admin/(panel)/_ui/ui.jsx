'use client'

// 관리자 화면 공통 부품. 메뉴 화면은 이 부품과 admin.css의 클래스로 구성합니다.
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { STATUS } from './format.js'

// desc(화면 설명 문장)는 화면에 그리지 않습니다. 메뉴 이름과 화면 구성만으로 알 수 있게 하고(멘토링 피드백),
// 마우스를 제목에 올리면 보이도록 title로만 남깁니다.
export function PageHead({ title, desc, back, actions }) {
  return (
    <header className="admin-head admin-head--row">
      <div>
        {back && (
          <Link href={back.href} className="admin-head__back">
            ← {back.label}
          </Link>
        )}
        <h1 title={desc || undefined}>{title}</h1>
      </div>
      {actions && <div className="admin-head__actions">{actions}</div>}
    </header>
  )
}

// 목데이터 화면임을 알리는 안내. 버튼으로 바꾼 내용은 새로고침하면 처음 상태로 돌아갑니다.
export function MockNotice() {
  return (
    <p className="admin-mock">
      <strong>목데이터</strong> 화면입니다. 버튼으로 바꾼 내용은 저장되지 않고 새로고침하면 처음 상태로 돌아갑니다.
    </p>
  )
}

// tabs: [{ value, label, count? }]
export function Tabs({ tabs, value, onChange, label = '보기 전환' }) {
  return (
    <div className="admin-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          className={`admin-tab ${value === t.value ? 'is-active' : ''}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count != null && <span className="admin-tab__count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Toolbar({ children }) {
  return <div className="admin-toolbar">{children}</div>
}

export function SearchInput({ value, onChange, placeholder = '검색' }) {
  return (
    <input
      type="search"
      className="admin-search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
    />
  )
}

// kind: format.js의 STATUS 키 (seller, order, ...), value: 상태값
export function StatusBadge({ kind, value }) {
  const [label, tone] = STATUS[kind]?.[value] ?? [value, 'gray']
  return <Badge tone={tone}>{label}</Badge>
}

export function Badge({ tone = 'gray', children }) {
  return <span className={`admin-status admin-status--${tone}`}>{children}</span>
}

// stats: [{ label, value, hint?, tone? }]
export function StatRow({ stats }) {
  return (
    <div className="admin-stats">
      {stats.map((s) => (
        <div key={s.label} className={`admin-stat ${s.tone ? `admin-stat--${s.tone}` : ''}`}>
          <span className="admin-stat__label">{s.label}</span>
          <strong className="admin-stat__value">{s.value}</strong>
          {s.hint && <span className="admin-stat__hint">{s.hint}</span>}
        </div>
      ))}
    </div>
  )
}

export function Empty({ children = '해당하는 항목이 없습니다.' }) {
  return <p className="admin-empty">{children}</p>
}

// 오른쪽에서 열리는 상세 패널. open이 false면 아무것도 그리지 않습니다.
export function Drawer({ open, title, onClose, children, footer }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="admin-drawer"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
    >
      {open && (
        <div className="admin-drawer__inner">
          <header className="admin-drawer__head">
            <h2>{title}</h2>
            <button type="button" className="admin-drawer__close" onClick={onClose} aria-label="닫기">
              ✕
            </button>
          </header>
          <div className="admin-drawer__body">{children}</div>
          {footer && <footer className="admin-drawer__foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}

// 상세 패널 안의 "항목: 값" 목록. rows: [[label, value], ...]
export function DetailList({ rows }) {
  return (
    <dl className="admin-detail">
      {rows.map(([label, value]) => (
        <div key={label} className="admin-detail__row">
          <dt>{label}</dt>
          <dd>{value ?? '-'}</dd>
        </div>
      ))}
    </dl>
  )
}

// 작업 결과를 잠깐 보여주는 알림. message가 바뀔 때마다 다시 보입니다.
export function Flash({ message }) {
  if (!message) return null
  return (
    <p key={message} className="admin-flash" role="status">
      {message}
    </p>
  )
}

// 가로 막대 그래프. items: [{ label, value }], format: 값 표시 함수
export function BarList({ items, format = String }) {
  const max = Math.max(...items.map((i) => i.value), 1)
  return (
    <ul className="admin-bars">
      {items.map((i) => (
        <li key={i.label} className="admin-bars__row">
          <span className="admin-bars__label">{i.label}</span>
          <span className="admin-bars__track">
            <span className="admin-bars__fill" style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
          <span className="admin-bars__value">{format(i.value)}</span>
        </li>
      ))}
    </ul>
  )
}

// 켜기/끄기 스위치
export function Switch({ checked, onChange, label }) {
  return (
    <label className="admin-switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  )
}
