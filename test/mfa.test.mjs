// 관리자 2단계 인증 판단(src/lib/admin/mfa.js)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aalOf, mfaSatisfied, verifiedTotp } from '../src/lib/admin/mfa.js'

const jwt = (payload) => `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`
const withTotp = { factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }
const unverified = { factors: [{ id: 'f2', factor_type: 'totp', status: 'unverified' }] }

test('인증을 마친 TOTP만 켜진 것으로 본다', () => {
  assert.equal(verifiedTotp(withTotp)?.id, 'f1')
  assert.equal(verifiedTotp(unverified), null)
  assert.equal(verifiedTotp({}), null)
  assert.equal(verifiedTotp(null), null)
})

test('토큰의 aal을 읽는다 (깨진 토큰은 null)', () => {
  assert.equal(aalOf(jwt({ aal: 'aal2' })), 'aal2')
  assert.equal(aalOf('not-a-jwt'), null)
})

test('2단계 인증을 켠 계정은 aal2 토큰만 통과', () => {
  assert.equal(mfaSatisfied(withTotp, jwt({ aal: 'aal1' })), false)
  assert.equal(mfaSatisfied(withTotp, jwt({ aal: 'aal2' })), true)
  assert.equal(mfaSatisfied(withTotp, 'garbage'), false)
})

test('켜지 않은 계정(공용 시연 계정 등)은 비밀번호 세션(aal1)으로 통과', () => {
  assert.equal(mfaSatisfied({ factors: [] }, jwt({ aal: 'aal1' })), true)
  assert.equal(mfaSatisfied(unverified, jwt({ aal: 'aal1' })), true)
})
