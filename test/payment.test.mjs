// 결제 승인(confirmOrderPayment)이 이상한 값을 토스에 보내기 전에 거절하는지,
// 토스 응답이 주문과 다르면 바로 취소하는지 확인합니다. DB·토스는 가짜입니다.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { fakeDb, has } from './helpers/fakeDb.mjs'
import { confirmOrderPayment } from '../src/lib/shop/orders.js'

const ORDER = 'YJ20261127AAAAAAAAAA'
const BUYER = 'buyer-1'
const baseGroup = () => ({
  id: ORDER,
  buyer_id: BUYER,
  total_amount: 23000,
  payments: [],
  orders: [{ id: 'o1', status: 'pending', order_items: [{ option_id: 'opt1', qty: 1 }] }],
})

let group
let toss
let db
beforeEach(() => {
  group = baseGroup()
  toss = { confirm: [], cancel: [] }
  globalThis.__toss = {
    confirm: async (args) => {
      toss.confirm.push(args)
      return toss.reply?.(args) ?? { status: 'DONE', orderId: args.orderId, totalAmount: args.amount }
    },
    cancel: async (key, opts) => toss.cancel.push([key, opts]),
    get: async () => null,
  }
  db = fakeDb((s) => {
    if (s.table === 'order_groups') return { data: group, error: null }
    if (s.table === 'payments' && has(s, 'insert')) return { data: { id: 'pay-1', status: 'ready' }, error: null }
    if (s.table === 'payments' && has(s, 'update')) return { data: [{ id: 'pay-1' }], error: null }
    if (s.rpc) return { data: null, error: null }
    return { data: [], error: null }
  })
  globalThis.__db = db.client
})

const pay = (over = {}, user = BUYER) => confirmOrderPayment(user, { paymentKey: 'pk_test', orderId: ORDER, amount: 23000, ...over })

for (const [name, over] of [
  ['금액 -1', { amount: -1 }],
  ['금액 100원', { amount: 100 }],
  ['금액 소수점', { amount: 23000.5 }],
  ['금액 없음', { amount: undefined }],
  ['paymentKey가 객체', { paymentKey: { $ne: '' } }],
  ['paymentKey가 너무 김', { paymentKey: 'x'.repeat(201) }],
  ['주문번호 형식 아님', { orderId: "YJ'; drop table--" }],
]) {
  test(`거절: ${name} — 토스 승인 안 부름`, async () => {
    const r = await pay(over)
    assert.ok(r.error, JSON.stringify(r))
    assert.equal(toss.confirm.length, 0)
  })
}

test('거절: 다른 사람 주문 → 404', async () => {
  const r = await pay({}, 'someone-else')
  assert.equal(r.status, 404)
  assert.equal(toss.confirm.length, 0)
})

test('거절: 이미 결제한 주문 → 409', async () => {
  group.payments = [{ provider_tx_id: 'pk_other', status: 'paid' }]
  const r = await pay()
  assert.equal(r.status, 409)
  assert.equal(toss.confirm.length, 0)
})

test('토스 응답 금액이 다르면 바로 취소', async () => {
  toss.reply = (args) => ({ status: 'DONE', orderId: args.orderId, totalAmount: 100 })
  const r = await pay()
  assert.ok(r.error)
  assert.equal(toss.cancel.length, 1)
})

test('토스 응답 주문번호가 다르면 바로 취소', async () => {
  toss.reply = (args) => ({ status: 'DONE', orderId: 'YJ20261127BBBBBBBBBB', totalAmount: args.amount })
  const r = await pay()
  assert.ok(r.error)
  assert.equal(toss.cancel.length, 1)
})

test('정상: 금액이 문자열 "23000"이어도 주문 금액(숫자)으로 승인', async () => {
  const r = await pay({ amount: '23000' })
  assert.deepEqual(r, { orderId: ORDER })
  assert.deepEqual(toss.confirm, [{ paymentKey: 'pk_test', orderId: ORDER, amount: 23000 }])
  assert.equal(toss.cancel.length, 0)
})
