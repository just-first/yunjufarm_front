'use client'

// 대시보드 매출 분석: 모든 상점 비교 · 상점별 · 상점의 상품별 + 상품 랭킹(판매량·매출·재구매·평균 별점).
// 데이터는 orders.js getSalesAnalytics()가 최근 12개월을 날짜 단위로 내려 주고, 여기서 기간·상점별로 묶습니다.
import { useMemo, useState } from 'react'
import { num, won } from './_ui/format.js'
import { StatRow, Tabs } from './_ui/ui.jsx'

// 계열 색: 순서를 고정해 씁니다(상점은 가입 순, 상품은 12개월 매출 순). 9번째부터는 '기타' 회색으로 묶습니다.
const SLOTS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
const OTHER = { key: '__other', name: '기타', color: '#b5b3ad' }

const PERIODS = [
  { value: 'day', label: '최근 30일', n: 30 },
  { value: 'week', label: '최근 12주', n: 12 },
  { value: 'month', label: '최근 12개월', n: 12 },
]

const SORTS = [
  { value: 'qty', label: '판매량' },
  { value: 'amount', label: '매출' },
  { value: 'repeat', label: '재구매' },
  { value: 'rating', label: '평균 별점' },
]

// ---- 날짜 (YYYY-MM-DD 문자열, 한국 날짜 기준) ----
const toDate = (day) => new Date(`${day}T00:00:00Z`)
const toDay = (date) => date.toISOString().slice(0, 10)
const addDays = (day, n) => toDay(new Date(toDate(day).getTime() + n * 86_400_000))
const monday = (day) => addDays(day, -((toDate(day).getUTCDay() + 6) % 7))
const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

// 기간 → 칸(막대) 목록과, 날짜를 칸 키로 바꾸는 함수. offset=1이면 바로 앞 같은 길이 기간.
function buckets(period, today, offset = 0) {
  const { n: count } = PERIODS.find((p) => p.value === period)
  if (period === 'day') {
    const end = addDays(today, -count * offset)
    const keys = Array.from({ length: count }, (_, i) => addDays(end, i - count + 1))
    return {
      keys,
      keyOf: (d) => d,
      label: (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8))}`,
    }
  }
  if (period === 'week') {
    const end = addDays(monday(today), -7 * count * offset)
    const keys = Array.from({ length: count }, (_, i) => addDays(end, (i - count + 1) * 7))
    return {
      keys,
      keyOf: monday,
      label: (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8))}~`,
    }
  }
  const end = addMonths(today.slice(0, 7), -count * offset)
  const keys = Array.from({ length: count }, (_, i) => addMonths(end, i - count + 1))
  return {
    keys,
    keyOf: (d) => d.slice(0, 7),
    label: (k) => `${Number(k.slice(5))}월`,
  }
}

// 축 눈금: 깔끔한 단위(1·2·5 × 10의 거듭제곱)로 4칸 안팎
function niceTicks(max) {
  if (max <= 0) return [0]
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((f) => f * mag).find((s) => s >= raw)
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

// 축 글자: 1만 이상은 '만' 단위
const compactWon = (n) => (n >= 10000 ? `${Number((n / 10000).toFixed(1))}만` : num(n))

export default function SalesAnalytics({ data }) {
  const [period, setPeriod] = useState('day')
  const [shop, setShop] = useState('all')
  const [sort, setSort] = useState('qty')
  const [showAll, setShowAll] = useState(false)
  const [hover, setHover] = useState(null)

  const shopName = useMemo(() => Object.fromEntries(data.shops.map((s) => [s.id, s.name])), [data.shops])

  const view = useMemo(() => {
    const cur = buckets(period, data.today)
    const prev = buckets(period, data.today, 1)
    const inCur = new Set(cur.keys)
    const inPrev = new Set(prev.keys)
    const mine = (r) => shop === 'all' || r.s === shop
    const orders = data.orders.filter((o) => mine(o) && inCur.has(cur.keyOf(o.d)))
    const items = data.items.filter((it) => mine(it) && inCur.has(cur.keyOf(it.d)))
    const prevNet =
      prev.keys[0] >= data.since.slice(0, prev.keys[0].length)
        ? data.orders.filter((o) => mine(o) && inPrev.has(prev.keyOf(o.d))).reduce((s, o) => s + o.net, 0)
        : null

    // 계열: 모든 상점 → 상점별, 상점 하나 → 그 상점의 상품별
    let series
    let valueRows
    if (shop === 'all') {
      series = data.shops.map((s, i) => (i < SLOTS.length ? { key: s.id, name: s.name, color: SLOTS[i] } : null)).filter(Boolean)
      valueRows = orders.map((o) => ({
        k: cur.keyOf(o.d),
        key: o.s,
        v: o.net,
      }))
    } else {
      const total = {}
      for (const it of data.items) if (it.s === shop) total[it.p] = (total[it.p] ?? 0) + it.a
      const order = Object.keys(total).sort((a, b) => total[b] - total[a])
      series = order.slice(0, SLOTS.length - 1).map((p, i) => ({
        key: p,
        name: data.products[p]?.name ?? '-',
        color: SLOTS[i],
      }))
      valueRows = items.map((it) => ({
        k: cur.keyOf(it.d),
        key: it.p,
        v: it.a,
      }))
    }
    const known = new Set(series.map((s) => s.key))
    const cols = cur.keys.map((k) => ({
      key: k,
      label: cur.label(k),
      parts: {},
    }))
    const colOf = Object.fromEntries(cols.map((c) => [c.key, c]))
    let hasOther = false
    for (const r of valueRows) {
      const key = known.has(r.key) ? r.key : OTHER.key
      if (key === OTHER.key) hasOther = true
      colOf[r.k].parts[key] = (colOf[r.k].parts[key] ?? 0) + r.v
    }
    if (hasOther) series = [...series, OTHER]
    for (const c of cols) c.total = Object.values(c.parts).reduce((s, v) => s + v, 0)
    const active = series.filter((s) => cols.some((c) => c.parts[s.key]))

    // 상점 순위 (모든 상점 비교)
    const byShop = {}
    for (const o of orders) {
      byShop[o.s] ??= {
        id: o.s,
        name: shopName[o.s] ?? '-',
        net: 0,
        orders: 0,
      }
      byShop[o.s].net += o.net
      byShop[o.s].orders += 1
    }
    const shopRank = Object.values(byShop).sort((a, b) => b.net - a.net)

    // 상품 랭킹: 판매량·매출·재구매 손님(기간 안에 2번 이상 주문)·평균 별점(공개 후기 전체)
    const prod = {}
    for (const it of items) {
      const p = (prod[it.p] ??= { id: it.p, qty: 0, amount: 0, buyers: {} })
      p.qty += it.q
      p.amount += it.a
      if (it.b) (p.buyers[it.b] ??= new Set()).add(it.o)
    }
    let ranking = Object.values(prod).map((p) => {
      const buyers = Object.values(p.buyers)
      return {
        ...p,
        buyerCount: buyers.length,
        repeat: buyers.filter((o) => o.size > 1).length,
      }
    })
    if (sort === 'rating') {
      ranking = Object.entries(data.products)
        .filter(([, p]) => p.reviews > 0 && (shop === 'all' || p.s === shop))
        .map(([id]) => (prod[id] ? ranking.find((r) => r.id === id) : { id, qty: 0, amount: 0, buyerCount: 0, repeat: 0 }))
    }
    const meta = (r) => data.products[r.id] ?? {}
    const by = {
      qty: (a, b) => b.qty - a.qty || b.amount - a.amount,
      amount: (a, b) => b.amount - a.amount,
      repeat: (a, b) => b.repeat - a.repeat || b.repeat / (b.buyerCount || 1) - a.repeat / (a.buyerCount || 1) || b.qty - a.qty,
      rating: (a, b) => (meta(b).rating ?? 0) - (meta(a).rating ?? 0) || (meta(b).reviews ?? 0) - (meta(a).reviews ?? 0),
    }
    ranking.sort(by[sort])
    if (sort === 'repeat') ranking = ranking.filter((r) => r.repeat > 0)

    const net = orders.reduce((s, o) => s + o.net, 0)
    const buyers = new Set(items.map((it) => it.b).filter(Boolean))
    const buyerOrders = {}
    for (const it of items) if (it.b) (buyerOrders[it.b] ??= new Set()).add(it.o)
    const repeaters = Object.values(buyerOrders).filter((o) => o.size > 1).length

    return {
      cols,
      series,
      active,
      shopRank,
      ranking,
      net,
      prevNet,
      orderCount: orders.length,
      buyerCount: buyers.size,
      repeaters,
    }
  }, [data, period, shop, sort, shopName])

  const { cols, active, shopRank, ranking, net, prevNet } = view
  const ticks = niceTicks(Math.max(...cols.map((c) => c.total), 0))
  const top = ticks[ticks.length - 1] || 1
  const labelEvery = cols.length > 14 ? 5 : 1
  const change = prevNet ? Math.round(((net - prevNet) / prevNet) * 100) : null
  const periodLabel = PERIODS.find((p) => p.value === period).label
  const rows = showAll ? ranking : ranking.slice(0, 10)

  return (
    <div className="sa">
      <div className="sa-filters">
        <Tabs tabs={PERIODS} value={period} onChange={setPeriod} label="기간" />
        <select className="admin-select" value={shop} onChange={(e) => setShop(e.target.value)} aria-label="상점">
          <option value="all">모든 상점 비교</option>
          {data.shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <StatRow
        stats={[
          {
            label: `순매출 (${periodLabel})`,
            value: won(net),
            hint: change == null ? '환불 차감, 배송비 포함' : `직전 기간보다 ${change >= 0 ? '+' : ''}${change}%`,
          },
          { label: '주문 수', value: `${num(view.orderCount)}건` },
          {
            label: '구매 손님',
            value: `${num(view.buyerCount)}명`,
            hint: `그중 재구매 ${num(view.repeaters)}명`,
          },
        ]}
      />

      <h3 className="dash-subhead">
        {shop === 'all' ? '상점별 매출 비교' : `${shopName[shop]} · 상품별 매출`}
        <small>{shop === 'all' ? ' (환불 차감, 배송비 포함)' : ' (환불 차감, 배송비 제외)'}</small>
      </h3>

      {active.length > 0 && (
        <ul className="sa-legend" aria-label="범례">
          {active.map((s) => (
            <li key={s.key}>
              <i style={{ background: s.color }} aria-hidden="true" />
              {shop === 'all' && s.key !== OTHER.key ? (
                <button type="button" onClick={() => setShop(s.key)}>
                  {s.name}
                </button>
              ) : (
                s.name
              )}
            </li>
          ))}
        </ul>
      )}

      {active.length === 0 ? (
        <p className="admin-panel__note sa-empty">이 기간에는 결제된 주문이 없어요.</p>
      ) : (
        <div className="sa-chart" onMouseLeave={() => setHover(null)}>
          <div className="sa-chart__plot">
            {ticks.map((t) => (
              <div key={t} className="sa-chart__grid" style={{ bottom: `${(t / top) * 100}%` }}>
                <span>{compactWon(t)}</span>
              </div>
            ))}
            <div className="sa-chart__cols">
              {cols.map((c, i) => (
                <button
                  key={c.key}
                  type="button"
                  className={`sa-col ${hover === i ? 'is-hover' : ''}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${c.label} ${won(c.total)}`}
                >
                  <span className="sa-col__stack" style={{ height: `${(c.total / top) * 100}%` }}>
                    {active
                      .filter((s) => c.parts[s.key] > 0)
                      .map((s) => (
                        <span
                          key={s.key}
                          style={{
                            flexGrow: c.parts[s.key],
                            background: s.color,
                          }}
                        />
                      ))}
                  </span>
                  {hover === i && (
                    <span className={`sa-tip ${i > cols.length / 2 ? 'sa-tip--left' : ''}`} role="tooltip">
                      <b>{c.label}</b>
                      <strong>{won(c.total)}</strong>
                      {active
                        .filter((s) => c.parts[s.key] > 0)
                        .sort((a, b) => c.parts[b.key] - c.parts[a.key])
                        .map((s) => (
                          <span key={s.key} className="sa-tip__row">
                            <i style={{ background: s.color }} />
                            {s.name}
                            <em>{won(c.parts[s.key])}</em>
                          </span>
                        ))}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="sa-chart__x" aria-hidden="true">
            {cols.map((c, i) => (
              <span key={c.key}>{i % labelEvery === (cols.length - 1) % labelEvery ? c.label : ''}</span>
            ))}
          </div>
          <details className="sa-table">
            <summary>표로 보기</summary>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>기간</th>
                    {active.map((s) => (
                      <th key={s.key} className="admin-table__num">
                        {s.name}
                      </th>
                    ))}
                    <th className="admin-table__num">합계</th>
                  </tr>
                </thead>
                <tbody>
                  {cols
                    .filter((c) => c.total)
                    .map((c) => (
                      <tr key={c.key}>
                        <td>{c.label}</td>
                        {active.map((s) => (
                          <td key={s.key} className="admin-table__num">
                            {c.parts[s.key] ? won(c.parts[s.key]) : '-'}
                          </td>
                        ))}
                        <td className="admin-table__num">
                          <strong>{won(c.total)}</strong>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}

      <div className="admin-grid admin-grid--two sa-bottom">
        {shop === 'all' ? (
          <div>
            <h3 className="dash-subhead">상점 순위 ({periodLabel})</h3>
            {shopRank.length === 0 ? (
              <p className="admin-panel__note">이 기간에 판매한 상점이 없어요.</p>
            ) : (
              <ol className="sa-shops">
                {shopRank.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setShop(s.id)} title="이 상점만 보기">
                      <span className="sa-shops__name">{s.name}</span>
                      <span className="sa-shops__track">
                        <span
                          style={{
                            width: `${(s.net / shopRank[0].net) * 100}%`,
                          }}
                        />
                      </span>
                      <span className="sa-shops__value">
                        {won(s.net)}
                        <small>
                          {num(s.orders)}건 · {net ? Math.round((s.net / net) * 100) : 0}%
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <p className="admin-panel__note">상점을 누르면 그 상점의 상품별 매출을 볼 수 있어요.</p>
          </div>
        ) : (
          <div>
            <h3 className="dash-subhead">{shopName[shop]}</h3>
            <p className="admin-panel__note">위 그래프는 이 상점의 상품별 매출이에요. 옆 랭킹도 이 상점 상품만 보여 줘요.</p>
            <button type="button" className="admin-btn" onClick={() => setShop('all')}>
              모든 상점 비교로 돌아가기
            </button>
          </div>
        )}

        <div>
          <h3 className="dash-subhead">상품 랭킹 {sort === 'rating' ? '(구매 후기 전체)' : `(${periodLabel})`}</h3>
          <Tabs tabs={SORTS} value={sort} onChange={setSort} label="랭킹 기준" />
          {rows.length === 0 ? (
            <p className="admin-panel__note">
              {sort === 'rating'
                ? '아직 공개된 구매 후기가 없어요.'
                : sort === 'repeat'
                  ? '이 기간에 다시 산 손님이 없어요.'
                  : '이 기간에 팔린 상품이 없어요.'}
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table sa-rank">
                <thead>
                  <tr>
                    <th>순위</th>
                    <th>상품</th>
                    <th className="admin-table__num">판매량</th>
                    <th className="admin-table__num">매출</th>
                    <th className="admin-table__num">재구매</th>
                    <th className="admin-table__num">별점</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const p = data.products[r.id] ?? {}
                    return (
                      <tr key={r.id}>
                        <td>{i + 1}</td>
                        <td>
                          <strong>{p.name ?? '-'}</strong>
                          {shop === 'all' && <small className="sa-rank__shop">{shopName[p.s] ?? '-'}</small>}
                        </td>
                        <td className="admin-table__num">{num(r.qty)}개</td>
                        <td className="admin-table__num">{won(r.amount)}</td>
                        <td className="admin-table__num">
                          {r.buyerCount ? `${num(r.repeat)}명` : '-'}
                          {r.repeat > 0 && <small className="sa-rank__sub">{Math.round((r.repeat / r.buyerCount) * 100)}%</small>}
                        </td>
                        <td className="admin-table__num">
                          {p.reviews ? `★ ${p.rating.toFixed(1)}` : '-'}
                          {p.reviews > 0 && <small className="sa-rank__sub">후기 {num(p.reviews)}</small>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {ranking.length > 10 && (
            <button type="button" className="admin-btn sa-more" onClick={() => setShowAll(!showAll)}>
              {showAll ? '10위까지만 보기' : `전체 ${ranking.length}개 보기`}
            </button>
          )}
          <p className="admin-panel__note">재구매 = 기간 안에 같은 상품을 2번 이상 주문한 손님 수(비율은 그 상품 구매 손님 중).</p>
        </div>
      </div>
    </div>
  )
}
