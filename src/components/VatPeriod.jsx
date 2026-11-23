'use client'

import { useMemo } from 'react'
import { vatPeriodChoices } from '@/lib/tax/vatPeriod.js'

// 부가세 자료 화면(관리자 /admin/vat · 판매자 /seller/tax)이 같이 쓰는 기간 고르기. 불러오기는 src/lib/tax/useVatReport.js

export function VatPeriodSelect({ id, value, onChange, className }) {
  const choices = useMemo(() => vatPeriodChoices(), [])
  const group = (label, list) => (
    <optgroup label={label}>
      {list.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </optgroup>
  )
  return (
    <select id={id} className={className} value={value} onChange={(e) => onChange(e.target.value)} aria-label="기간">
      {group('월', choices.months)}
      {group('분기 (예정·확정 신고)', choices.quarters)}
      {group('반기 (1기·2기 확정 신고)', choices.halves)}
    </select>
  )
}
