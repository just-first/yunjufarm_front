import 'server-only'
import ExcelJS from 'exceljs'
import { db, must } from '@/lib/db/supabase.js'
import { METHOD_LABEL } from '@/lib/shop/orderView.js'
import { isSold } from '@/lib/shop/soldStatus.js'

// 부가세 신고 자료. 판매자가 세무사·홈택스 신고에 옮겨 적을 숫자를 기간별로 모읍니다.
// 신고 자체(홈택스 제출)는 판매자가 합니다. 여기서는 "우리 사이트에서 판 것"만 정리합니다.
//
// 기준
//  · 기간: 결제 승인 시각(payments.paid_at, 한국 시간)이 그 기간 안인 주문.
//  · 금액: 상품 + 배송비 − 끝난 환불(refunds.status = 'done'). 취소된 주문은 뺍니다.
//  · 과세·면세: 주문할 때 복사한 order_items.tax_type. 비어 있으면 '미지정'으로 따로 모읍니다.
//  · 배송비·환불은 그 주문의 과세·면세 상품 금액 비율로 나눕니다. (배송비는 주된 상품을 따르는 부수 용역)
//  · 과세 금액은 부가세 포함 가격이라 공급가액 = 반올림(합계 ÷ 1.1), 세액 = 합계 − 공급가액.
//  · 결제 수단: 카드(간편결제 중 카드 포함) · 현금영수증(소득공제·지출증빙) · 그 밖(계좌이체·가상계좌·휴대폰 등).
//
// 한계 (화면·엑셀 안내에도 적습니다)
//  · 환불은 환불한 날이 아니라 원래 결제한 기간에서 뺍니다.
//  · 0033 마이그레이션 전 주문은 과세·면세가 비어 있어 '미지정'으로 나옵니다.
//  · 세무 신고 전 세무사 확인을 권합니다.

const PAGE = 1000
const CHUNK = 200

const BUCKETS = ['taxable', 'taxFree', 'unknown']
const bucketOf = (taxType) => (taxType === 'taxable' ? 'taxable' : taxType === 'tax_free' ? 'taxFree' : 'unknown')

export const RECEIPT_LABEL = { card: '카드', cashIncome: '현금영수증(소득공제)', cashExpense: '현금영수증(지출증빙)', other: '그 밖' }

/** 결제 한 건의 증빙 구분. 0033 전 결제는 cash_receipt_type 칸이 없어 토스 응답(raw)에서 읽습니다. */
export function receiptClass(payment) {
  const raw = payment?.raw ?? {}
  if (payment?.method === 'card' || raw.card) return 'card'
  const cash = payment?.cash_receipt_type ?? raw.cashReceipt?.type
  if (cash === '지출증빙') return 'cashExpense'
  if (cash === '소득공제') return 'cashIncome'
  return 'other'
}

/** 합계를 무게 비율로 나눕니다. 반올림 차이는 나머지가 큰 쪽부터 1원씩 줘서 합이 정확히 맞습니다. */
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map((_, i) => (i === weights.length - 1 ? total : 0))
  const raw = weights.map((w) => (total * w) / sum)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0])
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]] += 1
  return out
}

/** 부가세 포함 금액 → { total, supply, vat } */
export const splitVat = (total) => {
  const supply = Math.round(total / 1.1)
  return { total, supply, vat: total - supply }
}

const kstDate = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : '')

async function paidPayments(period) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const page = must(
      await db()
        .from('payments')
        .select('*')
        .gte('paid_at', period.from.toISOString())
        .lt('paid_at', period.to.toISOString())
        .order('paid_at')
        .range(from, from + PAGE - 1),
    )
    rows.push(...page)
    if (page.length < PAGE) break
  }
  // 한 주문 묶음에 결제가 여럿이면(재시도 등) 가장 늦게 승인된 것 하나만 씁니다.
  const byGroup = new Map()
  for (const p of rows) {
    if (p.status === 'failed' || p.status === 'ready') continue
    const prev = byGroup.get(p.group_id)
    if (!prev || prev.paid_at < p.paid_at) byGroup.set(p.group_id, p)
  }
  return byGroup
}

async function ordersOf(groupIds, sellerId) {
  const rows = []
  for (let i = 0; i < groupIds.length; i += CHUNK) {
    let q = db()
      .from('orders')
      .select('id, group_id, seller_id, amount, shipping_fee, status, order_items(*), refunds(amount, status), seller:seller_profiles(shop_name, biz_number)')
      .in('group_id', groupIds.slice(i, i + CHUNK))
    if (sellerId) q = q.eq('seller_id', sellerId)
    rows.push(...must(await q))
  }
  return rows.filter((o) => isSold(o.status))
}

const zeroTax = () => Object.fromEntries(BUCKETS.map((b) => [b, 0]))

/**
 * 기간 하나의 부가세 신고 자료.
 * @param {{ key: string, label: string, from: Date, to: Date }} period parseVatPeriod 결과
 * @param {{ sellerId?: string }} [opts] 판매자 화면이면 본인 id. 없으면 전체 판매자(관리자).
 */
export async function buildVatReport(period, { sellerId } = {}) {
  const payments = await paidPayments(period)
  const orders = await ordersOf([...payments.keys()], sellerId)

  const lines = []
  const sellers = new Map()
  for (const o of orders) {
    const payment = payments.get(o.group_id)
    const items = o.order_items ?? []
    const weights = zeroTax()
    for (const it of items) weights[bucketOf(it.tax_type)] += (it.unit_price ?? 0) * (it.qty ?? 0)
    const refunded = (o.refunds ?? []).filter((r) => r.status === 'done').reduce((s, r) => s + (r.amount ?? 0), 0)
    const gross = (o.amount ?? 0) + (o.shipping_fee ?? 0)
    const net = Math.max(0, gross - refunded)
    const [taxable, taxFree, unknown] = allocate(net, BUCKETS.map((b) => weights[b]))
    const receipt = receiptClass(payment)
    const vat = splitVat(taxable)

    lines.push({
      paidAt: kstDate(payment.paid_at),
      groupId: o.group_id,
      orderId: o.id,
      sellerId: o.seller_id,
      shopName: o.seller?.shop_name ?? '-',
      bizNumber: o.seller?.biz_number ?? '',
      method: METHOD_LABEL[payment.method] ?? payment.method ?? '-',
      receipt,
      gross,
      refunded,
      net,
      taxable,
      supply: vat.supply,
      vat: vat.vat,
      taxFree,
      unknown,
      items: items.map((it) => `${it.product_name}${it.option_label ? ` ${it.option_label}` : ''} ×${it.qty}`).join(', '),
    })

    const s = sellers.get(o.seller_id) ?? {
      sellerId: o.seller_id,
      shopName: o.seller?.shop_name ?? '-',
      bizNumber: o.seller?.biz_number ?? '',
      orders: 0,
      gross: 0,
      refunded: 0,
      net: 0,
      ...zeroTax(),
      byReceipt: Object.fromEntries(Object.keys(RECEIPT_LABEL).map((k) => [k, zeroTax()])),
    }
    s.orders += 1
    s.gross += gross
    s.refunded += refunded
    s.net += net
    s.taxable += taxable
    s.taxFree += taxFree
    s.unknown += unknown
    s.byReceipt[receipt].taxable += taxable
    s.byReceipt[receipt].taxFree += taxFree
    s.byReceipt[receipt].unknown += unknown
    sellers.set(o.seller_id, s)
  }

  // 공급가액·세액은 주문별로 나눈 뒤 더하지 않고 판매자 합계에서 한 번 계산합니다. (신고서 칸과 같은 방식)
  const summary = [...sellers.values()]
    .map((s) => ({
      ...s,
      taxableSplit: splitVat(s.taxable),
      byReceipt: Object.fromEntries(Object.entries(s.byReceipt).map(([k, v]) => [k, { ...v, taxableSplit: splitVat(v.taxable) }])),
    }))
    .sort((a, b) => b.net - a.net)

  const total = summary.reduce(
    (t, s) => ({
      orders: t.orders + s.orders,
      net: t.net + s.net,
      taxable: t.taxable + s.taxable,
      taxFree: t.taxFree + s.taxFree,
      unknown: t.unknown + s.unknown,
    }),
    { orders: 0, net: 0, ...zeroTax() },
  )

  lines.sort((a, b) => (a.paidAt === b.paidAt ? a.shopName.localeCompare(b.shopName) : a.paidAt < b.paidAt ? -1 : 1))
  return { period: { key: period.key, label: period.label }, total, summary, lines }
}

export const VAT_NOTES = [
  '결제 승인일(한국 시간)이 이 기간 안인 주문을 모았습니다. 취소된 주문은 빠집니다.',
  '금액 = 상품 + 배송비 − 끝난 환불. 배송비·환불은 그 주문의 과세·면세 상품 금액 비율로 나눴습니다.',
  '과세 금액은 부가세 포함 가격입니다. 공급가액 = 합계 ÷ 1.1 (반올림), 세액 = 합계 − 공급가액.',
  '카드에는 간편결제 중 카드로 낸 것도 들어갑니다. 현금영수증은 토스가 발급한 것만 셉니다.',
  "'미지정'은 상품에 과세·면세가 정해지지 않은 주문입니다. 상품 관리에서 정한 뒤의 새 주문부터 나뉩니다.",
  '환불은 환불한 날이 아니라 원래 결제한 기간에서 뺐습니다.',
  '이 자료는 신고 준비용 참고 자료입니다. 신고 전 세무사 확인을 권합니다.',
]

// 엑셀이 '=' '+' '-' '@'로 시작하는 글자를 수식으로 읽지 않게 막습니다.
const safe = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

/** 신고 자료 → 엑셀 파일 (Buffer). 시트: 판매자별 요약 · 주문별 · 안내 */
export async function vatReportXlsx(report) {
  const wb = new ExcelJS.Workbook()
  wb.creator = '윤주 로컬마켓'
  const money = '#,##0'

  const addSheet = (name, columns, rows) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = columns.map(([header, key, width, isMoney]) => ({
      header,
      key,
      width,
      ...(isMoney && { style: { numFmt: money } }),
    }))
    ws.getRow(1).font = { bold: true }
    for (const r of rows) ws.addRow(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(v)])))
    return ws
  }

  addSheet(
    '판매자별 요약',
    [
      ['상점', 'shopName', 18],
      ['사업자등록번호', 'bizNumber', 15],
      ['주문 수', 'orders', 8],
      ['판매 합계', 'net', 13, true],
      ['과세 합계', 'taxable', 13, true],
      ['과세 공급가액', 'supply', 13, true],
      ['과세 세액', 'vat', 11, true],
      ['면세', 'taxFree', 13, true],
      ['미지정', 'unknown', 12, true],
      ['카드 과세', 'cardTaxable', 12, true],
      ['카드 면세', 'cardTaxFree', 12, true],
      ['현금영수증 과세', 'cashTaxable', 14, true],
      ['현금영수증 면세', 'cashTaxFree', 14, true],
      ['그 밖 과세', 'otherTaxable', 12, true],
      ['그 밖 면세', 'otherTaxFree', 12, true],
    ],
    report.summary.map((s) => {
      const r = s.byReceipt
      return {
        shopName: s.shopName,
        bizNumber: s.bizNumber,
        orders: s.orders,
        net: s.net,
        taxable: s.taxable,
        supply: s.taxableSplit.supply,
        vat: s.taxableSplit.vat,
        taxFree: s.taxFree,
        unknown: s.unknown,
        cardTaxable: r.card.taxable,
        cardTaxFree: r.card.taxFree,
        cashTaxable: r.cashIncome.taxable + r.cashExpense.taxable,
        cashTaxFree: r.cashIncome.taxFree + r.cashExpense.taxFree,
        otherTaxable: r.other.taxable,
        otherTaxFree: r.other.taxFree,
      }
    }),
  )

  addSheet(
    '주문별',
    [
      ['결제일', 'paidAt', 11],
      ['주문 묶음', 'groupId', 20],
      ['상점', 'shopName', 16],
      ['결제 수단', 'method', 10],
      ['증빙', 'receipt', 18],
      ['상품', 'items', 40],
      ['상품+배송비', 'gross', 12, true],
      ['환불', 'refunded', 10, true],
      ['판매 금액', 'net', 12, true],
      ['과세 합계', 'taxable', 12, true],
      ['공급가액', 'supply', 12, true],
      ['세액', 'vat', 10, true],
      ['면세', 'taxFree', 12, true],
      ['미지정', 'unknown', 10, true],
    ],
    report.lines.map((l) => ({ ...l, receipt: RECEIPT_LABEL[l.receipt] })),
  )

  const help = wb.addWorksheet('안내')
  help.getColumn(1).width = 110
  ;[`부가세 신고 자료 · ${report.period.label}`, '', ...VAT_NOTES].forEach((line, i) => {
    const cell = help.getCell(`A${i + 1}`)
    cell.value = line
    if (i === 0) cell.font = { bold: true, size: 14 }
  })

  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** 다운로드 응답 (파일 이름은 한글이라 RFC 5987로 넣습니다) */
export function xlsxResponse(buffer, filename) {
  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="vat-report.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    },
  })
}
