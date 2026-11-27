import { won } from '../_ui/format.js'
import { Empty } from '../_ui/ui.jsx'

// 판매자별 정산 예정 금액: 아직 정산 전인 주문을 판매자별로 미리 계산해 보여 줍니다. (src/lib/admin/orders.js listUpcomingBySeller)
// '정산 대상'은 지금 정산을 만들면 들어갈 금액, '배송 중 등'은 배송이 끝나면 정산 대상이 될 판매 금액입니다.
export default function UpcomingBySeller({ upcoming, payDay }) {
  if (upcoming === null) {
    return (
      <p className="admin-mock" role="alert">
        판매자별 정산 예정 금액을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.
      </p>
    )
  }
  const total = upcoming.reduce((sum, u) => sum + u.ready.payout, 0)

  return (
    <section className="admin-panel" aria-labelledby="upcoming-h">
      <h2 id="upcoming-h" className="admin-panel__title">
        판매자별 정산 예정 금액
      </h2>
      <p className="admin-panel__note">
        아직 정산에 들어가지 않은 주문 기준입니다. 어제 날짜까지로 정산을 만들면 지급 예정일은 <strong>{payDay}</strong>, 지급 예정액
        합계는 <strong>{won(total)}</strong>입니다. 수수료는 판매자별 수수료율로 계산합니다.
      </p>
      {upcoming.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>판매자</th>
                <th>수수료율</th>
                <th>정산 대상 주문</th>
                <th>판매 금액</th>
                <th>환불</th>
                <th>수수료</th>
                <th>지급 예정액</th>
                <th>배송 중 등 (곧 정산)</th>
              </tr>
            </thead>
            <tbody>
              {upcoming.map((u) => (
                <tr key={u.sellerId}>
                  <td>{u.sellerName}</td>
                  <td>{u.commissionRate}%</td>
                  <td>{u.ready.orders}건</td>
                  <td>{won(u.ready.sales)}</td>
                  <td>{u.ready.refunds ? `−${won(u.ready.refunds)}` : '-'}</td>
                  <td>{u.ready.commission ? `−${won(u.ready.commission)}` : '-'}</td>
                  <td>
                    <strong>{won(u.ready.payout)}</strong>
                  </td>
                  <td>{u.coming.orders ? `${u.coming.orders}건 · ${won(u.coming.sales)}` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
