'use client'

import {
  MAX_OPTIONS,
  NOTE_MAX,
  UNIT_BASES,
  WEIGHT_PRICE_BASES,
  amountError,
  baseOfUnit,
  emptyOption,
  optionLabel,
  parseLabel,
  perUnitPrice,
  priceError,
  quickUnits,
  unitBases,
} from './productForm.js'

// 판매 단위 입력. 한 줄 = 단위 하나(양 + 단위 · 가격 · 수량 · 구성).
// 기준(무게·개수·용량)은 상품마다 하나만 고르고, 자주 쓰는 단위는 칩을 누르면 한 줄이 추가됩니다.
// 무게로 팔면 단위당 가격을 kg당·100g당 중 어느 쪽으로 보여 줄지도 고릅니다(basis). 손님 상품 페이지도 같은 기준.

const NOTE_EXAMPLE = { weight: '예) 8~10과', count: '예) 낱개 포장', volume: '예) 110ml × 30포' }
const STOCK_WORD = { weight: '상자', count: '묶음', volume: '개' }

export default function OptionsEditor({ category, kind, options, onChange, tried, basis = 'kg', onBasisChange }) {
  const bases = unitBases(category)
  const base = baseOfUnit(options[0]?.unit) ?? 'weight'
  const { units } = UNIT_BASES.find((b) => b.value === base)
  const quick = quickUnits(base, kind)

  const update = (i, patch) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)))
  const remove = (i) => onChange(options.filter((_, j) => j !== i))
  const toTop = (i) => onChange([options[i], ...options.filter((_, j) => j !== i)])
  const setBase = (value) => {
    if (value === base) return
    const unit = UNIT_BASES.find((b) => b.value === value).units[0]
    onChange(options.map((o) => ({ ...o, unit })))
  }
  const add = (label) => {
    const { amount, unit } = label ? parseLabel(label) : { amount: '', unit: units[0] }
    // 첫 줄이 비어 있으면 새 줄 대신 거기에 채웁니다.
    if (label && options.length === 1 && !options[0].amount && !options[0].price) {
      onChange([{ ...options[0], amount, unit }])
      return
    }
    onChange([...options, { ...emptyOption(base, amount), unit }])
  }
  const used = new Set(options.map((o) => (o.amount && !o.note ? optionLabel(o) : '')))

  return (
    <div className="mk-field">
      <span className="mk-field__label" id="sell-options">
        판매 단위 <span className="mk-req">*</span>
      </span>
      {bases.length > 1 && (
        <div className="mk-choices" role="group" aria-label="무엇으로 파나요?">
          {bases.map((b) => (
            <button key={b.value} type="button" className="mk-choice" aria-pressed={base === b.value} onClick={() => setBase(b.value)}>
              {b.label}
            </button>
          ))}
        </div>
      )}

      <div className="mk-option__head" aria-hidden="true">
        <span>양</span>
        <span>가격</span>
        <span>팔 수 있는 수량</span>
      </div>
      <ul className="mk-options" aria-labelledby="sell-options">
        {options.map((o, i) => {
          const aErr = tried && amountError(o)
          const pErr = tried && priceError(o)
          const per = perUnitPrice({ ...o, price: String(o.price).replace(/[^0-9]/g, ''), basis })
          return (
            <li className="mk-option" key={o.id ?? `new-${i}`}>
              <div className="mk-option__amount">
                <input
                  inputMode="decimal"
                  aria-label={`${i + 1}번째 단위 양`}
                  value={o.amount}
                  onChange={(e) => update(i, { amount: e.target.value.replace(/[^0-9.]/g, '') })}
                  placeholder="5"
                  aria-invalid={Boolean(aErr)}
                />
                <select aria-label={`${i + 1}번째 단위`} value={o.unit} onChange={(e) => update(i, { unit: e.target.value })}>
                  {units.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </div>
              <label className="mk-suffix">
                <input
                  inputMode="numeric"
                  aria-label={`${i + 1}번째 단위 가격`}
                  value={o.price}
                  onChange={(e) => update(i, { price: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="가격"
                  aria-invalid={Boolean(pErr)}
                />
                <span>원</span>
              </label>
              <label className="mk-suffix">
                <input
                  inputMode="numeric"
                  aria-label={`${i + 1}번째 단위 수량`}
                  value={o.stock}
                  onChange={(e) => update(i, { stock: e.target.value.replace(/[^0-9]/g, '') })}
                />
                <span>{STOCK_WORD[base]}</span>
              </label>
              <input
                className="mk-option__note"
                aria-label={`${i + 1}번째 단위 구성 (선택)`}
                value={o.note}
                maxLength={NOTE_MAX}
                onChange={(e) => update(i, { note: e.target.value })}
                placeholder={`구성 (선택) ${NOTE_EXAMPLE[base]}`}
              />
              <div className="mk-option__meta">
                {i === 0 ? (
                  <span className="mk-option__badge">대표</span>
                ) : (
                  <button type="button" className="mk-link-btn" onClick={() => toTop(i)}>
                    대표로
                  </button>
                )}
                {per && <span>{per}</span>}
                {(aErr || pErr) && <span className="mk-field__error">{aErr || pErr}</span>}
                {options.length > 1 && (
                  <button type="button" className="mk-link-btn mk-option__remove" onClick={() => remove(i)}>
                    빼기
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {base === 'weight' && onBasisChange && (
        <div className="mk-option__basis">
          <span id="sell-basis">단위당 가격 표시</span>
          <div className="mk-choices" role="group" aria-labelledby="sell-basis">
            {WEIGHT_PRICE_BASES.map((b) => (
              <button key={b.value} type="button" className="mk-choice" aria-pressed={basis === b.value} onClick={() => onBasisChange(b.value)}>
                {b.label}
              </button>
            ))}
          </div>
          <small>깻잎·나물처럼 가벼운 상품은 100g당이 보기 쉬워요.</small>
        </div>
      )}

      {options.length < MAX_OPTIONS && (
        <div className="mk-option__add">
          <button type="button" className="mk-btn mk-btn--outline" onClick={() => add()}>
            + 단위 추가
          </button>
          {quick
            .filter((q) => !used.has(q))
            .map((q) => (
              <button key={q} type="button" className="mk-chip-btn" onClick={() => add(q)}>
                + {q}
              </button>
            ))}
        </div>
      )}
      <span className="mk-field__hint">
        맨 위(대표) 단위가 상품 목록에 보여요. 뺀 단위에 배송 중인 주문이 있으면 판매중단으로 두었다가 배송이 끝나면 지워져요.
      </span>
    </div>
  )
}
