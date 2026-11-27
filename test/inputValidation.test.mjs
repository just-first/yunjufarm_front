// 이상한 값이 들어오면 500이 아니라 400으로 거절하는지 (2026-11-27 보안 시험 t6에서 500이 났던 두 곳)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextRequest } from './helpers/request.mjs'
import { isFarmerId, isSlug } from '../src/lib/catalog/sellerProducts.js'
import { GET as cartProducts } from '../src/app/api/cart/products/route.js'
import { GET as products } from '../src/app/api/products/route.js'

test('상품 주소(slug) 모양', () => {
  for (const ok of ['de000009', 'lettuce-1', 'a_b']) assert.equal(isSlug(ok), true, ok)
  for (const bad of ["a'b", 'a,b', 'a)b', '-a', '', 'a'.repeat(65), 'a b', '../x']) assert.equal(isSlug(bad), false, bad)
})

test('농가 번호(farmerId)는 숫자나 uuid', () => {
  for (const ok of ['1', '42', '11111111-1111-4111-8111-111111111111']) assert.equal(isFarmerId(ok), true, ok)
  for (const bad of ['not-a-number', '1;drop', '-1', '1.5', '']) assert.equal(isFarmerId(bad), false, bad)
})

test('GET /api/products?farmerId=not-a-number → 400', async () => {
  const res = await products(nextRequest('/api/products?farmerId=not-a-number'))
  assert.equal(res.status, 400)
})

for (const ids of ["a'b", 'x"),or(id.neq.0', 'de000009,"a"', 'a)b']) {
  test(`GET /api/cart/products?ids=${ids} → 400`, async () => {
    const res = await cartProducts(nextRequest(`/api/cart/products?ids=${encodeURIComponent(ids)}`))
    assert.equal(res.status, 400)
  })
}
