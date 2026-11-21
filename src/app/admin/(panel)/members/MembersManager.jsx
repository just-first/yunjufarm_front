'use client'

import Link from 'next/link'
import { useState } from 'react'
import { matches, num, won } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'

const TABS = [
  ['all', '전체'],
  ['active', '정상'],
  ['dormant', '휴면'],
  ['withdrawn', '탈퇴'],
]

const ROLE_LABEL = { seller: '판매자', buyer: '구매자' }
const CONSENT_LABEL = { terms: '이용약관', privacy: '개인정보 수집·이용', age14: '만 14세 이상', marketing: '마케팅 수신' }
const PROVIDER_LABEL = { email: '이메일', google: 'Google', naver: '네이버' }

export default function MembersManager({ members, dbError, initialStatus, thisMonth }) {
  const [status, setStatus] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)

  const open = members.find((m) => m.id === openId)
  const visible = members
    .filter((m) => status === 'all' || m.status === status)
    .filter((m) => matches(m, query, ['name', 'email', 'phone', 'username']))

  return (
    <>
      <PageHead title="회원 관리" desc="가입한 회원 정보를 조회하고, 회원별 주문·문의·약관 동의 내역을 확인합니다." />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>회원 정보를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

      <StatRow
        stats={[
          { label: '전체 회원', value: `${num(members.length)}명` },
          {
            label: '이번 달 가입',
            value: `${members.filter((m) => m.joinedAt?.startsWith(thisMonth)).length}명`,
          },
          { label: '판매자 겸 회원', value: `${members.filter((m) => m.roles.includes('seller')).length}명` },
          { label: '마케팅 수신 동의', value: `${members.filter((m) => m.marketingOptIn).length}명` },
        ]}
      />

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={status}
            onChange={setStatus}
            tabs={TABS.map(([value, label]) => ({
              value,
              label,
              count: value === 'all' ? members.length : members.filter((m) => m.status === value).length,
            }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="이름·이메일·연락처 검색" />
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>회원</th>
                  <th>연락처</th>
                  <th>가입일</th>
                  <th className="admin-table__num">주문 수</th>
                  <th className="admin-table__num">누적 구매액</th>
                  <th className="admin-table__num">문의 수</th>
                  <th>최근 주문일</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id} className="is-clickable" onClick={() => setOpenId(m.id)}>
                    <td>
                      <strong>{m.name}</strong>
                      {m.roles.includes('seller') && <> <Badge tone="blue">판매자</Badge></>}
                      <span className="admin-table__sub">{m.email}</span>
                    </td>
                    <td>{m.phone}</td>
                    <td>{m.joinedAt}</td>
                    <td className="admin-table__num">{num(m.orderCount)}</td>
                    <td className="admin-table__num">{won(m.totalSpent)}</td>
                    <td className="admin-table__num">{num(m.inquiries.length)}</td>
                    <td>{m.lastOrderAt ?? '-'}</td>
                    <td>
                      <StatusBadge kind="member" value={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Drawer
        open={Boolean(open)}
        title={open?.name}
        onClose={() => setOpenId(null)}
        footer={
          open && (
            <>
              <Link href="/admin/inquiries?scope=all" className="admin-btn">
                문의 관리로
              </Link>
              <Link href="/admin/orders" className="admin-btn">
                주문 관리로
              </Link>
            </>
          )
        }
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="member" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['이메일', open.email],
                ['연락처', open.phone],
                ['가입 방법', PROVIDER_LABEL[open.provider] ?? open.provider ?? '-'],
                ['역할', open.roles.map((r) => ROLE_LABEL[r] ?? r).join(' · ') || '-'],
                ['가입일', open.joinedAt],
                ['최근 로그인', open.lastSignInAt ?? '-'],
                ['이메일 인증', open.emailConfirmed ? '완료' : '미완료'],
                ['마케팅 수신', open.marketingOptIn ? '동의' : '미동의'],
                ['누적 주문', `${num(open.orderCount)}건`],
                ['누적 구매액', won(open.totalSpent)],
                ['최근 주문일', open.lastOrderAt ?? '-'],
              ]}
            />

            <h3>약관 동의</h3>
            {open.consents.length === 0 ? (
              <Empty>동의 기록이 없습니다.</Empty>
            ) : (
              <DetailList
                rows={open.consents.map((c) => [
                  CONSENT_LABEL[c.kind] ?? c.kind,
                  `${c.agreed ? '동의' : '미동의'} · ${c.version} · ${c.agreedAt}`,
                ])}
              />
            )}

            <h3>최근 주문 내역</h3>
            {open.orders.length === 0 ? (
              <Empty>주문 내역이 없습니다.</Empty>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>주문번호</th>
                      <th>상품</th>
                      <th className="admin-table__num">금액</th>
                      <th>상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.orders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          {o.groupId}
                          <span className="admin-table__sub">{o.orderedAt}</span>
                        </td>
                        <td>
                          {o.itemsLabel}
                          <span className="admin-table__sub">{o.sellerName}</span>
                        </td>
                        <td className="admin-table__num">{won(o.amount)}</td>
                        <td>
                          <StatusBadge kind="order" value={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3>문의 내역</h3>
            {open.inquiries.length === 0 ? (
              <Empty>문의 내역이 없습니다.</Empty>
            ) : (
              // 같은 날 문의가 여러 건일 수 있어 DetailList(라벨이 key) 대신 직접 그립니다.
              <div className="admin-detail">
                {open.inquiries.map((q) => (
                  <div key={q.id} className="admin-detail__row">
                    <span className="admin-table__sub">{q.createdAt?.slice(0, 10)}</span>
                    <span>
                      {q.title} <StatusBadge kind="inquiry" value={q.status} />
                      <span className="admin-table__sub">
                        {q.scope === 'site' ? '사이트 문의' : `${q.sellerName} 문의`} · {q.category}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  )
}
