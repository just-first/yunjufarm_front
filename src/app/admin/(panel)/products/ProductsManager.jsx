'use client'

import { useState } from 'react'
import { matches, num, won } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  Flash,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'

// 상품·신고는 DB에 바로 저장합니다. (PATCH /api/admin/products/:id · /api/admin/reports/:id)
// 시세는 KAMIS 소매가를 하루 한 번 모은 값(market_prices)이라 이 화면에서 다시 모으지 않습니다.

const VIEWS = ['products', 'reports', 'price']

const PRODUCT_TABS = [
  ['all', '전체'],
  ['active', '판매 중'],
  ['soldout', '품절'],
  ['hidden', '숨김'],
  ['draft', '작성 중'],
  ['no_tax', '부가세 미지정'],
]

// 부가세 구분(products.tax_type). '' 미지정 · undefined는 DB에 칸이 아직 없음(0033 적용 전)
const TAX = {
  tax_free: ['면세', 'green'],
  taxable: ['과세', 'blue'],
  '': ['미지정', 'red'],
}
const TAX_CHOICES = [
  ['tax_free', '면세'],
  ['taxable', '과세'],
  ['', '미지정'],
]
const noTax = (p) => p.taxType === ''
const countProducts = (list, value) => (value === 'no_tax' ? list.filter(noTax).length : countBy(list, 'status', value))

const REPORT_TABS = [
  ['all', '전체'],
  ['pending', '처리 대기'],
  ['resolved', '처리 완료'],
  ['dismissed', '기각'],
]

const TARGET_LABEL = { product: '상품', review: '구매 후기' }

const CRAWL = {
  ok: ['시세 있음', 'green'],
  failed: ['시세 없음', 'red'],
  none: ['비교 안 함', 'gray'],
}

const CRAWL_TABS = [
  ['all', '전체'],
  ['failed', '시세 없음'],
  ['ok', '시세 있음'],
  ['none', '비교 안 함'],
]

const CRAWL_ORDER = { failed: 0, ok: 1, none: 2 }

const countBy = (list, key, value) => (value === 'all' ? list.length : list.filter((i) => i[key] === value).length)

// 실패하면 서버가 보낸 이유를 담아 throw 합니다.
async function patch(url, body) {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data.item
}

// 서버가 돌려준 products 행 일부 → 화면 값
const productPatch = (item) => ({
  status: item.status,
  stock: item.stock,
  ...(item.price !== undefined && { price: item.price }),
  hiddenReason: item.hidden_reason ?? undefined,
  ...(item.tax_type !== undefined && { taxType: item.tax_type ?? '' }),
})

export default function ProductsManager({ initialProducts, initialReports, initialView, dbError }) {
  const [products, setProducts] = useState(initialProducts)
  const [reports, setReports] = useState(initialReports)
  const [view, setView] = useState(VIEWS.includes(initialView) ? initialView : 'products')
  const [flash, setFlash] = useState('')

  const updateProduct = (id, next) => setProducts((list) => list.map((p) => (p.id === id ? { ...p, ...next } : p)))

  const pendingReports = reports.filter((r) => r.status === 'pending').length
  const failedCrawls = products.filter((p) => p.priceCrawl.status === 'failed').length

  return (
    <>
      <PageHead title="상품 관리" desc="전체 상품을 조회해 숨기거나 강제 수정하고, 신고된 상품·구매 후기와 시세 비교를 확인합니다." />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>상품 데이터를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

      <StatRow
        stats={[
          { label: '판매 중', value: `${products.filter((p) => p.status === 'active').length}개` },
          { label: '숨김', value: `${products.filter((p) => p.status === 'hidden').length}개` },
          {
            label: '처리 대기 신고',
            value: `${pendingReports}건`,
            tone: pendingReports ? 'orange' : undefined,
          },
          {
            label: '시세 없는 상품',
            value: `${failedCrawls}건`,
            tone: failedCrawls ? 'red' : undefined,
          },
        ]}
      />

      <Tabs
        label="상품 관리 화면"
        value={view}
        onChange={(v) => {
          setView(v)
          setFlash('')
        }}
        tabs={[
          { value: 'products', label: '상품 목록', count: products.length },
          { value: 'reports', label: '신고 처리', count: pendingReports },
          { value: 'price', label: '시세 비교', count: failedCrawls },
        ]}
      />

      <Flash message={flash} />

      {view === 'products' && <ProductList products={products} onUpdate={updateProduct} onFlash={setFlash} />}
      {view === 'reports' && (
        <ReportList
          reports={reports}
          products={products}
          onResolve={(id, next, message) => {
            setReports((list) => list.map((r) => (r.id === id ? { ...r, ...next } : r)))
            setFlash(message)
          }}
          onUpdateProduct={updateProduct}
        />
      )}
      {view === 'price' && <PriceCrawlList products={products} />}
    </>
  )
}

function ProductList({ products, onUpdate, onFlash }) {
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reason, setReason] = useState('')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = products.find((p) => p.id === openId)
  const visible = products
    .filter((p) => status === 'all' || (status === 'no_tax' ? noTax(p) : p.status === status))
    .filter((p) => matches(p, query, ['name', 'sellerName', 'category']))
  const taxReady = products.some((p) => p.taxType !== undefined)

  const openProduct = (p) => {
    setOpenId(p.id)
    setReason('')
    setPrice(String(p.price))
    setStock(String(p.stock))
    setError('')
  }
  const close = () => setOpenId(null)

  const run = async (body, message) => {
    setSaving(true)
    setError('')
    try {
      const item = await patch(`/api/admin/products/${open.id}`, body)
      onUpdate(open.id, productPatch(item))
      onFlash(message(item))
      close()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const priceNum = Number(price)
  const stockNum = Number(stock)
  const editValid =
    price.trim() !== '' && stock.trim() !== '' && Number.isInteger(priceNum) && priceNum > 0 && Number.isInteger(stockNum) && stockNum >= 0
  const editChanged = open && (priceNum !== open.price || stockNum !== open.stock)

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="상품 상태"
          value={status}
          onChange={setStatus}
          tabs={PRODUCT_TABS.filter(([value]) => value !== 'no_tax' || taxReady).map(([value, label]) => ({
            value,
            label,
            count: countProducts(products, value),
          }))}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="상품명·판매자·카테고리 검색" />
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table admin-table--aligned">
            <thead>
              <tr>
                <th>상품</th>
                <th className="admin-table__center">카테고리</th>
                {taxReady && <th className="admin-table__center">부가세</th>}
                <th className="admin-table__num">가격</th>
                <th className="admin-table__num">재고</th>
                <th className="admin-table__num">30일 판매</th>
                <th className="admin-table__center">상태</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="is-clickable" onClick={() => openProduct(p)}>
                  <td>
                    <strong>{p.name}</strong>
                    <span className="admin-table__sub">{p.sellerName}</span>
                  </td>
                  <td className="admin-table__center">{p.category}</td>
                  {taxReady && <td className="admin-table__center">{p.taxType !== undefined && <Badge tone={TAX[p.taxType][1]}>{TAX[p.taxType][0]}</Badge>}</td>}
                  <td className="admin-table__num">
                    {won(p.price)}
                    <span className="admin-table__sub">{p.unit}</span>
                  </td>
                  <td className="admin-table__num">{num(p.stock)}</td>
                  <td className="admin-table__num">{num(p.sold30d)}</td>
                  <td className="admin-table__center">
                    <StatusBadge kind="product" value={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(open)}
        title={open?.name}
        onClose={close}
        footer={
          open &&
          (open.status === 'hidden' ? (
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={saving}
              onClick={() => run({ action: 'unhide' }, () => `${open.name} 숨김을 해제했습니다.`)}
            >
              숨김 해제
            </button>
          ) : (
            <button
              type="button"
              className="admin-btn admin-btn--danger"
              disabled={saving || !reason.trim()}
              title={!reason.trim() ? '숨김 사유를 입력하세요.' : undefined}
              onClick={() => run({ action: 'hide', reason: reason.trim() }, () => `${open.name} 상품을 숨겼습니다.`)}
            >
              상품 숨김
            </button>
          ))
        }
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="product" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['판매자', open.sellerName],
                ['농가', open.farmerName],
                ['카테고리', open.category],
                ['부가세', open.taxType !== undefined && TAX[open.taxType][0]],
                ['가격', `${won(open.price)} / ${open.unit}`],
                ['재고', num(open.stock)],
                ['30일 판매', `${num(open.sold30d)}개`],
                ['숨김 사유', open.hiddenReason],
                [
                  '상품 페이지',
                  open.slug && (
                    <a key="link" href={`/products/${open.slug}`} target="_blank" rel="noreferrer">
                      /products/{open.slug}
                    </a>
                  ),
                ],
              ].filter(([, v]) => v != null && v !== false)}
            />
            {open.status === 'hidden' && !open.hiddenReason && (
              <p className="admin-panel__note">생산자가 직접 숨긴 상품입니다. 숨김을 풀면 다시 판매됩니다.</p>
            )}

            {open.taxType !== undefined && (
              <>
                <h3>부가세 구분</h3>
                <div className="admin-inline-form">
                  {TAX_CHOICES.map(([value, label]) => (
                    <button
                      key={value || 'none'}
                      type="button"
                      className={`admin-btn ${open.taxType === value ? 'admin-btn--primary' : ''}`}
                      disabled={saving || open.taxType === value}
                      onClick={() => run({ action: 'tax', taxType: value }, () => `${open.name} 부가세 구분을 ‘${label}’(으)로 바꿨습니다.`)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="admin-panel__note">
                  거둔 그대로이거나 간단히 손질한 농산물은 보통 면세, 가공식품은 보통 과세입니다. 이미 받은 주문의 구분은 바뀌지 않습니다.
                </p>
              </>
            )}

            <h3>강제 수정</h3>
            <div className="admin-form-grid">
              <label className="admin-field">
                <span>판매가 (원)</span>
                <input
                  type="number"
                  className="admin-input"
                  min="1"
                  step="100"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>재고</span>
                <input
                  type="number"
                  className="admin-input"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </label>
            </div>
            <div>
              <button
                type="button"
                className="admin-btn"
                disabled={saving || !editValid || !editChanged}
                title={!editValid ? '가격은 1원 이상, 재고는 0 이상의 정수로 입력하세요.' : undefined}
                onClick={() =>
                  run(
                    { action: 'edit', price: priceNum, stock: stockNum },
                    (item) => `${open.name} 가격·재고를 강제 수정했습니다. (${won(item.price)} · 재고 ${num(item.stock)})`,
                  )
                }
              >
                저장
              </button>
            </div>
            <p className="admin-panel__note">가격은 대표 판매 단위에, 재고는 판매 중인 모든 단위에 들어갑니다. 재고를 0으로 두면 품절이 됩니다.</p>

            {open.status !== 'hidden' && (
              <label className="admin-field">
                <span>숨김 사유</span>
                <textarea
                  className="admin-input"
                  value={reason}
                  maxLength={300}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="상품을 숨길 때 입력하세요. 숨긴 동안 생산자는 판매로 되돌릴 수 없고, 이 사유를 보게 됩니다."
                />
              </label>
            )}
            {error && (
              <p className="admin-panel__note" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}

function ReportList({ reports, products, onResolve, onUpdateProduct }) {
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = reports.find((r) => r.id === openId)
  const target = open?.target === 'product' ? products.find((p) => p.id === open.targetId) : null
  // 처리 대기를 먼저, 그 안에서는 최근 신고부터
  const visible = reports
    .filter((r) => status === 'all' || r.status === status)
    .filter((r) => matches(r, query, ['targetLabel', 'reason', 'reporter']))
    .toSorted((a, b) => (b.status === 'pending') - (a.status === 'pending') || b.createdAt.localeCompare(a.createdAt))

  const openReport = (id) => {
    setOpenId(id)
    setError('')
  }

  const resolve = async (action, message) => {
    setSaving(true)
    setError('')
    try {
      const item = await patch(`/api/admin/reports/${open.id}`, { action })
      if (action === 'hide_product') onUpdateProduct(open.targetId, { status: 'hidden', hiddenReason: `신고 처리: ${open.reason}` })
      onResolve(open.id, { status: item.status, resolution: item.resolution, ...(action === 'hide_review' && { reviewHidden: true }) }, message)
      setOpenId(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="신고 상태"
          value={status}
          onChange={setStatus}
          tabs={REPORT_TABS.map(([value, label]) => ({ value, label, count: countBy(reports, 'status', value) }))}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="대상·사유·신고자 검색" />
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table admin-table--aligned">
            <thead>
              <tr>
                <th>대상</th>
                <th>사유</th>
                <th>신고자</th>
                <th className="admin-table__center">신고일</th>
                <th className="admin-table__center">상태</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="is-clickable" onClick={() => openReport(r.id)}>
                  <td className="admin-table__wrap-cell">
                    <Badge tone={r.target === 'product' ? 'blue' : 'gray'}>{TARGET_LABEL[r.target]}</Badge>{' '}
                    <strong>{r.targetLabel}</strong>
                  </td>
                  <td>{r.reason}</td>
                  <td>{r.reporter}</td>
                  <td className="admin-table__center">{r.createdAt}</td>
                  <td className="admin-table__center">
                    <StatusBadge kind="report" value={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(open)}
        title={open && `${TARGET_LABEL[open.target]} 신고`}
        onClose={() => setOpenId(null)}
        footer={
          open?.status === 'pending' && (
            <>
              <button
                type="button"
                className="admin-btn"
                disabled={saving}
                onClick={() => resolve('dismiss', `${open.targetLabel} 신고를 기각했습니다.`)}
              >
                기각
              </button>
              {open.target === 'product' ? (
                <button
                  type="button"
                  className="admin-btn admin-btn--danger"
                  disabled={saving}
                  onClick={() => resolve('hide_product', `${open.targetLabel} 상품을 숨기고 신고를 처리했습니다.`)}
                >
                  상품 숨김
                </button>
              ) : (
                <button
                  type="button"
                  className="admin-btn admin-btn--danger"
                  disabled={saving}
                  onClick={() => resolve('hide_review', `${open.targetLabel} 구매 후기를 숨겼습니다.`)}
                >
                  구매 후기 숨김
                </button>
              )}
            </>
          )
        }
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="report" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['대상', `${TARGET_LABEL[open.target]} · ${open.targetLabel}`],
                ['신고 사유', open.reason],
                ['신고자', open.reporter],
                ['신고일', open.createdAt],
                ['처리 결과', open.resolution],
                ['구매 후기 상태', open.target === 'review' ? (open.reviewHidden ? '숨김' : '보이는 중') : undefined],
              ].filter(([, v]) => v != null)}
            />
            <h3>신고 내용</h3>
            <p className="admin-quote">{open.detail || '(내용 없음)'}</p>
            {target && (
              <>
                <h3>신고된 상품</h3>
                <DetailList
                  rows={[
                    ['판매자', target.sellerName],
                    ['가격', `${won(target.price)} / ${target.unit}`],
                    ['현재 상태', <StatusBadge key="s" kind="product" value={target.status} />],
                  ]}
                />
              </>
            )}
            {open.target === 'review' && open.status === 'pending' && (
              <p className="admin-panel__note">구매 후기는 지우지 않고 숨깁니다. 손님 화면에서만 빠지고 기록은 남습니다.</p>
            )}
            {error && (
              <p className="admin-panel__note" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}

function PriceCrawlList({ products }) {
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')

  const visible = products
    .filter((p) => status === 'all' || p.priceCrawl.status === status)
    .filter((p) => matches(p, query, ['name', 'sellerName']))
    .toSorted((a, b) => CRAWL_ORDER[a.priceCrawl.status] - CRAWL_ORDER[b.priceCrawl.status])

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="시세 상태"
          value={status}
          onChange={setStatus}
          tabs={CRAWL_TABS.map(([value, label]) => ({
            value,
            label,
            count: value === 'all' ? products.length : products.filter((p) => p.priceCrawl.status === value).length,
          }))}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="상품명·판매자 검색" />
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table admin-table--aligned">
            <thead>
              <tr>
                <th>상품</th>
                <th className="admin-table__center">시세</th>
                <th className="admin-table__num">판매가</th>
                <th className="admin-table__num">KAMIS 소매가</th>
                <th className="admin-table__num">차이(kg당)</th>
                <th className="admin-table__center">조사일</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const c = p.priceCrawl
                const [label, tone] = CRAWL[c.status]
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <span className="admin-table__sub">
                        {p.sellerName} · {p.unit}
                      </span>
                    </td>
                    <td className="admin-table__center">
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                    <td className="admin-table__num">{won(p.price)}</td>
                    <td className="admin-table__num">
                      {c.status === 'ok' ? (
                        <>
                          {won(c.marketPrice)}
                          <span className="admin-table__sub">{c.marketUnit}</span>
                        </>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="admin-table__num">
                      {c.diffPct == null ? '-' : `${c.diffPct > 0 ? '+' : ''}${c.diffPct}%`}
                    </td>
                    <td className="admin-table__center">{c.checkedAt ?? '-'}</td>
                    <td className="admin-table__wrap-cell">{c.error ? <Badge tone="orange">{c.error}</Badge> : '-'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="admin-panel__note">
        시세는 KAMIS 소매가를 하루 한 번 모은 값입니다. 차이는 판매가와 시세가 둘 다 무게 단위일 때만 kg당 가격으로
        계산하고, 판매가가 비싸면 +, 싸면 −로 표시합니다. 원물을 정하지 않은 상품(가공식품 등)은 비교하지 않습니다.
      </p>
    </section>
  )
}
