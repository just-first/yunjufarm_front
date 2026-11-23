'use client'

import { useState } from 'react'
import { formatSeason, parseSeason } from '@/data/season.js'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

/**
 * 제철을 '시작 월 ~ 끝 월' 두 칸에서 고릅니다. 값은 '9월 ~ 11월' 문자열로 주고받습니다.
 * 한 칸만 고른 동안은 빈 값('')을 올려 보내고, 두 칸 다 고르면 그때 문자열을 만듭니다.
 * 비워 두면 저장할 때 AI가 품목 제철을 채웁니다.
 */
export default function SeasonPicker({ id, value, onChange }) {
  const saved = parseSeason(value)
  const [draft, setDraft] = useState({ start: 0, end: 0 })
  const start = saved?.start ?? draft.start
  const end = saved?.end ?? draft.end

  const pick = (key) => (e) => {
    const next = { start, end, [key]: Number(e.target.value) }
    setDraft(next)
    onChange(next.start && next.end ? formatSeason(next.start, next.end) : '')
  }

  return (
    <div className="season-picker">
      <select id={id} aria-label="제철 시작 월" value={start} onChange={pick('start')}>
        <option value={0}>시작 월</option>
        {MONTHS.map((m) => (
          <option key={m} value={m}>
            {m}월
          </option>
        ))}
      </select>
      <span aria-hidden="true">부터</span>
      <select aria-label="제철 끝 월" value={end} onChange={pick('end')}>
        <option value={0}>끝 월</option>
        {MONTHS.map((m) => (
          <option key={m} value={m}>
            {start && m < start ? `이듬해 ${m}월` : `${m}월`}
          </option>
        ))}
      </select>
      <span aria-hidden="true">까지</span>
    </div>
  )
}
