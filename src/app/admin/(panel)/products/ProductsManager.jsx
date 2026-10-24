'use client'

import { useState } from 'react'
import { matches, num, won } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  Flash,
  MockNotice,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'

const VIEWS = ['products', 'reports', 'price']

const PRODUCT_TABS = [
  ['all', '전체'],
  ['selling', '판매 중'],
  ['soldout', '품절'],
  ['hidden', '숨김'],
]

const REPORT_TABS = [
  ['all', '전체'],
  ['pending', '처리 대기'],
  ['resolved', '처리 완료'],
  ['dismissed', '기각'],
]

const TARGET_LABEL = { product: '상품', review: '리뷰' }

const CRAWL = {
  ok: ['정상', 'green'],
  failed: ['실패', 'red'],
  none: ['수집 안 함', 'gray'],
}

const CRAWL_TABS = [
  ['all', '전체'],
  ['failed', '실패'],
  ['ok', '정상'],
  ['none', '수집 안 함'],
]

const CRAWL_ORDER = { failed: 0, ok: 1, none: 2 }

// 판매가가 시장가보다 얼마나 높은지(+)·낮은지(−) 소수 첫째 자리까지
const diffPct = (price, market) => Math.round(((price - market) / market) * 1000) / 10

const countBy = (list, key, value) => (value === 'all' ? list.length : list.filter((i) => i[key] === value).length)

export default function ProductsManager({ initialProducts, initialReports, initialView }) {
  const [products, setProducts] = useState(initialProducts)
  const [reports, setReports] = useState(initialReports)
  const [view, setView] = useState(VIEWS.includes(initialView) ? initialView : 'products')
  const [flash, setFlash] = useState('')

  const updateProduct = (id, patch) => setProducts((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  const pendingReports = reports.filter((r) => r.status === 'pending').length
  const failedCrawls = products.filter((p) => p.priceCrawl.status === 'failed').length

  return (
    <>
      <PageHead title="상품 관리" desc="전체 상품을 조회해 숨기거나 강제 수정하고, 신고된 상품·리뷰와 가격 수집 실패를 처리합니다." />
      <MockNotice />

      <StatRow
        stats={[
          { label: '판매 중', value: `${products.filter((p) => p.status === 'selling').length}개` },
          { label: '숨김', value: `${products.filter((p) => p.status === 'hidden').length}개` },
          {
            label: '처리 대기 신고',
            value: `${pendingReports}건`,
            tone: pendingReports ? 'orange' : undefined,
          },
          {
            label: '가격 수집 실패',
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
          { value: 'price', label: '가격 수집', count: failedCrawls },
        ]}
      />

      <Flash message={flash} />

      {view === 'products' && <ProductList products={products} onUpdate={updateProduct} onFlash={setFlash} />}
      {view === 'reports' && (
        <ReportList
          reports={reports}
          products={products}
          onResolve={(id, patch, message) => {
            setReports((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))
            setFlash(message)
          }}
          onUpdateProduct={updateProduct}
        />
      )}
      {view === 'price' && <PriceCrawlList products={products} onUpdate={updateProduct} onFlash={setFlash} />}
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

  const open = products.find((p) => p.id === openId)
  const visible = products
    .filter((p) => status === 'all' || p.status === status)
    .filter((p) => matches(p, query, ['name', 'sellerName', 'category']))

  const openProduct = (p) => {
    setOpenId(p.id)
    setReason('')
    setPrice(String(p.price))
    setStock(String(p.stock))
  }
  const close = () => setOpenId(null)

  const done = (id, patch, message) => {
    onUpdate(id, patch)
    onFlash(message)
    close()
  }

  const priceNum = Number(price)
  const stockNum = Number(stock)
  const editValid =
    price.trim() !== '' && stock.trim() !== '' && Number.isInteger(priceNum) && priceNum > 0 && Number.isInteger(stockNum) && stockNum >= 0
  const editChanged = open && (priceNum !== open.price || stockNum !== open.stock)

  const saveEdit = () => {
    const patch = { price: priceNum, stock: stockNum }
    // 숨김 상품은 그대로 두고, 판매 중·품절은 재고에 맞춰 상태를 바꿉니다.
    if (open.status !== 'hidden') patch.status = stockNum > 0 ? 'selling' : 'soldout'
    done(open.id, patch, `${open.name} 가격·재고를 강제 수정했습니다. (${won(priceNum)} · 재고 ${num(stockNum)})`)
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="상품 상태"
          value={status}
          onChange={setStatus}
          tabs={PRODUCT_TABS.map(([value, label]) => ({ value, label, count: countBy(products, 'status', value) }))}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="상품명·판매자·카테고리 검색" />
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>상품</th>
                <th>카테고리</th>
                <th className="admin-table__num">가격</th>
                <th className="admin-table__num">재고</th>
                <th className="admin-table__num">30일 판매</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="is-clickable" onClick={() => openProduct(p)}>
                  <td>
                    <strong>{p.name}</strong>
                    <span className="admin-table__sub">{p.sellerName}</span>
                  </td>
                  <td>{p.category}</td>
                  <td className="admin-table__num">
                    {won(p.price)}
                    <span className="admin-table__sub">{p.unit}</span>
                  </td>
                  <td className="admin-table__num">{num(p.stock)}</td>
                  <td className="admin-table__num">{num(p.sold30d)}</td>
                  <td>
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
              onClick={() =>
                done(
                  open.id,
                  { status: open.stock > 0 ? 'selling' : 'soldout', hiddenReason: undefined },
                  `${open.name} 숨김을 해제했습니다.`,
                )
              }
            >
              숨김 해제
            </button>
          ) : (
            <button
              type="button"
              className="admin-btn admin-btn--danger"
              disabled={!reason.trim()}
              title={!reason.trim() ? '숨김 사유를 입력하세요.' : undefined}
              onClick={() => done(open.id, { status: 'hidden', hiddenReason: reason.trim() }, `${open.name} 상품을 숨겼습니다.`)}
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
                ['카테고리', open.category],
                ['가격', `${won(open.price)} / ${open.unit}`],
                ['재고', num(open.stock)],
                ['30일 판매', `${num(open.sold30d)}건`],
                ['숨김 사유', open.hiddenReason],
              ].filter(([, v]) => v != null)}
            />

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
                disabled={!editValid || !editChanged}
                title={!editValid ? '가격은 1원 이상, 재고는 0 이상의 정수로 입력하세요.' : undefined}
                onClick={saveEdit}
              >
                저장
              </button>
            </div>

            {open.status !== 'hidden' && (
              <label className="admin-field">
                <span>숨김 사유</span>
                <textarea
                  className="admin-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="상품을 숨길 때 입력하세요. 판매자에게 함께 안내됩니다."
                />
              </label>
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

  const open = reports.find((r) => r.id === openId)
  const target = open?.target === 'product' ? products.find((p) => p.id === open.targetId) : null
  // 처리 대기를 먼저, 그 안에서는 최근 신고부터
  const visible = reports
    .filter((r) => status === 'all' || r.status === status)
    .filter((r) => matches(r, query, ['targetLabel', 'reason', 'reporter']))
    .toSorted((a, b) => (b.status === 'pending') - (a.status === 'pending') || b.createdAt.localeCompare(a.createdAt))

  const resolve = (patch, message) => {
    onResolve(open.id, patch, message)
    setOpenId(null)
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
          <table className="admin-table">
            <thead>
              <tr>
                <th>대상</th>
                <th>사유</th>
                <th>신고자</th>
                <th>신고일</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="is-clickable" onClick={() => setOpenId(r.id)}>
                  <td className="admin-table__wrap-cell">
                    <Badge tone={r.target === 'product' ? 'blue' : 'gray'}>{TARGET_LABEL[r.target]}</Badge>{' '}
                    <strong>{r.targetLabel}</strong>
                  </td>
                  <td>{r.reason}</td>
                  <td>{r.reporter}</td>
                  <td>{r.createdAt}</td>
                  <td>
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
                onClick={() => resolve({ status: 'dismissed', resolution: '기각' }, `${open.targetLabel} 신고를 기각했습니다.`)}
              >
                기각
              </button>
              {open.target === 'product' ? (
                <button
                  type="button"
                  className="admin-btn admin-btn--danger"
                  onClick={() => {
                    onUpdateProduct(open.targetId, { status: 'hidden', hiddenReason: `신고 처리: ${open.reason}` })
                    resolve({ status: 'resolved', resolution: '상품 숨김' }, `${open.targetLabel} 상품을 숨기고 신고를 처리했습니다.`)
                  }}
                >
                  상품 숨김
                </button>
              ) : (
                <button
                  type="button"
                  className="admin-btn admin-btn--danger"
                  onClick={() => resolve({ status: 'resolved', resolution: '리뷰 삭제' }, `${open.targetLabel} 리뷰를 삭제했습니다.`)}
                >
                  리뷰 삭제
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
              ].filter(([, v]) => v != null)}
            />
            <h3>신고 내용</h3>
            <p className="admin-quote">{open.detail}</p>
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
          </>
        )}
      </Drawer>
    </section>
  )
}

function PriceCrawlList({ products, onUpdate, onFlash }) {
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')

  const visible = products
    .filter((p) => status === 'all' || p.priceCrawl.status === status)
    .filter((p) => matches(p, query, ['name', 'sellerName']))
    .toSorted((a, b) => CRAWL_ORDER[a.priceCrawl.status] - CRAWL_ORDER[b.priceCrawl.status])

  // 목데이터라 실제 수집 대신 판매가 근처의 시장가를 채워 성공한 것처럼 보여줍니다.
  const retry = (p) => {
    onUpdate(p.id, {
      priceCrawl: { status: 'ok', marketPrice: Math.round((p.price * 1.05) / 100) * 100, checkedAt: '2026-10-24 12:00' },
    })
    onFlash(`${p.name} 시장가를 다시 수집했습니다. (목데이터: 실제 수집은 하지 않았습니다)`)
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="수집 상태"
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
          <table className="admin-table">
            <thead>
              <tr>
                <th>상품</th>
                <th>수집 상태</th>
                <th className="admin-table__num">판매가</th>
                <th className="admin-table__num">시장가</th>
                <th className="admin-table__num">차이</th>
                <th>확인 시각</th>
                <th>오류</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const c = p.priceCrawl
                const [label, tone] = CRAWL[c.status]
                const diff = c.marketPrice ? diffPct(p.price, c.marketPrice) : null
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <span className="admin-table__sub">
                        {p.sellerName} · {p.unit}
                      </span>
                    </td>
                    <td>
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                    <td className="admin-table__num">{won(p.price)}</td>
                    <td className="admin-table__num">{c.status === 'ok' ? won(c.marketPrice) : '-'}</td>
                    <td className="admin-table__num">
                      {diff == null || c.status !== 'ok' ? '-' : `${diff > 0 ? '+' : ''}${diff}%`}
                    </td>
                    <td>{c.checkedAt ?? '-'}</td>
                    <td className="admin-table__wrap-cell">{c.error ? <Badge tone="orange">{c.error}</Badge> : '-'}</td>
                    <td>
                      {c.status === 'failed' && (
                        <button type="button" className="admin-btn" onClick={() => retry(p)}>
                          다시 수집
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="admin-panel__note">차이는 판매가가 시장가보다 비싸면 +, 싸면 −로 표시합니다.</p>
    </section>
  )
}
