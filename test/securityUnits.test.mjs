// 작은 보안 검사 함수들: 내부망 주소 막기(SSRF), 사진 주소 형식, 파일 내용 확인, 로그인 뒤 이동 경로(열린 리다이렉트)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkImageUrl, isPublicIp } from '../src/lib/catalog/remoteImage.js'
import { contentMatchesType } from '../src/lib/storage/imageType.js'
import { safeNext } from '../src/lib/auth/safeNext.js'

test('isPublicIp: 내부·특수 주소는 막음', () => {
  for (const ip of [
    '127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '::1', '::', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::7f00:1', '2002:7f00:1::', '64:ff9b::7f00:1',
    'localhost', '', 'not-an-ip',
  ]) assert.equal(isPublicIp(ip), false, ip)
})

test('isPublicIp: 공용 주소는 통과', () => {
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(isPublicIp(ip), true, ip)
})

test('checkImageUrl: 위험한 주소 거절', () => {
  for (const url of [
    'http://example.com/a.jpg', 'ftp://example.com/a.jpg', 'https://example.com:8443/a.jpg', 'https://user:pw@example.com/a.jpg',
    'https://127.0.0.1/a.jpg', 'https://[::1]/a.jpg', 'javascript:alert(1)', 'file:///etc/passwd', '', 'not a url',
  ]) assert.notEqual(checkImageUrl(url), null, url)
})

test('checkImageUrl: 일반 https 사진 주소는 통과', () => {
  assert.equal(checkImageUrl('https://example.com/a.jpg'), null)
  assert.equal(checkImageUrl('https://cdn.example.com:443/x/y.png?w=1'), null)
})

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const HTML = new TextEncoder().encode('<html><script>alert(1)</script>')

test('contentMatchesType: 사진인 척한 HTML은 거절', () => {
  assert.equal(contentMatchesType(JPG, 'image/jpeg'), true)
  assert.equal(contentMatchesType(PNG, 'image/png'), true)
  assert.equal(contentMatchesType(HTML, 'image/jpeg'), false)
  assert.equal(contentMatchesType(PNG, 'image/jpeg'), false)
  assert.equal(contentMatchesType(new Uint8Array(), 'image/png'), false)
})

test('safeNext: 다른 사이트로 보내는 경로는 / 로', () => {
  for (const next of ['//evil.com', '/\\evil.com', 'https://evil.com', '/\t/evil.com', 'javascript:alert(1)', '', null, '/' + 'a'.repeat(400)]) {
    assert.equal(safeNext(next), '/', String(next))
  }
  assert.equal(safeNext('/mypage/orders?tab=1'), '/mypage/orders?tab=1')
})
