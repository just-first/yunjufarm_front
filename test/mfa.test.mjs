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

// 구매자·판매자 2단계 인증 (src/lib/auth/mfa.js, src/lib/auth/serverSession.js)
import { needsMfa, aalOf as sharedAalOf } from '../src/lib/auth/mfa.js'
import { getServerUser } from '../src/lib/auth/serverSession.js'

test('브라우저용 aal 읽기도 같은 결과 (Buffer 없이)', () => {
  assert.equal(sharedAalOf(jwt({ aal: 'aal2', sub: '한글도-괜찮음' })), 'aal2')
  assert.equal(sharedAalOf(jwt({ sub: 'x' })), null)
  assert.equal(sharedAalOf(undefined), null)
})

test('코드를 아직 안 넣은 세션만 needsMfa', () => {
  assert.equal(needsMfa(null), false)
  assert.equal(needsMfa({ user: { factors: [] }, access_token: jwt({ aal: 'aal1' }) }), false)
  assert.equal(needsMfa({ user: withTotp, access_token: jwt({ aal: 'aal1' }) }), true)
  assert.equal(needsMfa({ user: withTotp, access_token: jwt({ aal: 'aal2' }) }), false)
})

test('서버: 2단계 인증을 켠 계정은 aal2 쿠키일 때만 로그인으로 본다', async (t) => {
  t.after(() => {
    delete globalThis.__serverUser
    delete globalThis.__serverAccessToken
  })
  globalThis.__serverUser = { id: 'u1', factors: [] }
  globalThis.__serverAccessToken = jwt({ aal: 'aal1' })
  assert.equal((await getServerUser())?.id, 'u1', '켜지 않은 계정은 그대로')

  globalThis.__serverUser = { id: 'u2', ...withTotp }
  assert.equal(await getServerUser(), null, '켠 계정 + 비밀번호만 확인한 세션은 막힘')

  globalThis.__serverAccessToken = jwt({ aal: 'aal2' })
  assert.equal((await getServerUser())?.id, 'u2', '코드까지 확인하면 통과')
})
