// 관리자 감사 기록(src/lib/admin/audit.js)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fakeDb, has } from './helpers/fakeDb.mjs'
import { audit, auditRow } from '../src/lib/admin/audit.js'

const ADMIN = { id: '11111111-1111-4111-8111-111111111111' }
const ORDER = '22222222-2222-4222-8222-222222222222'

test('uuid가 아닌 대상 id는 비우고, 긴 내용은 자른다', () => {
  const row = auditRow(ADMIN, { action: 'settings.shipping', targetType: 'site_settings', targetId: 1, after: { memo: 'x'.repeat(9000) }, memo: 'm'.repeat(900) })
  assert.equal(row.admin_id, ADMIN.id)
  assert.equal(row.target_id, null)
  assert.ok(JSON.stringify(row.after).length < 4100)
  assert.equal(row.memo.length, 500)
})

test('uuid 대상 id와 바꾸기 전·후 값을 남긴다', () => {
  const row = auditRow(ADMIN, { action: 'order.refund', targetType: 'order', targetId: ORDER, before: { a: 1 }, after: { a: 2 } })
  assert.deepEqual([row.target_id, row.before, row.after], [ORDER, { a: 1 }, { a: 2 }])
})

test('응답 뒤(after)에 admin_audit_logs에 한 줄 넣는다', async () => {
  const { client, log } = fakeDb(() => ({ data: null, error: null }))
  globalThis.__db = client
  globalThis.__after.length = 0
  audit(ADMIN, { action: 'order.refund', targetType: 'order', targetId: ORDER, memo: '환불 완료' })
  assert.equal(log.length, 0, '응답 전에는 쓰지 않음')
  await Promise.all(globalThis.__after.map((fn) => fn()))
  const insert = log.find((s) => s.table === 'admin_audit_logs' && has(s, 'insert'))
  assert.ok(insert)
  assert.equal(insert.calls[0][1][0].action, 'order.refund')
})

test('기록이 실패해도 예외를 던지지 않는다', async () => {
  globalThis.__db = fakeDb(() => ({ data: null, error: { message: 'down' } })).client
  globalThis.__after.length = 0
  const original = console.error
  console.error = () => {}
  try {
    audit(ADMIN, { action: 'settings.commission' })
    await Promise.all(globalThis.__after.map((fn) => fn()))
  } finally {
    console.error = original
  }
})
