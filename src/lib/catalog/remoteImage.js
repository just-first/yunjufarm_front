import 'server-only'
import dns from 'node:dns'
import https from 'node:https'
import net from 'node:net'
import { MAX_BYTES } from './productImages.js'

// 엑셀로 상품을 올릴 때 적은 사진 주소(URL)에서 사진을 내려받습니다.
// 받은 사진은 uploadProductImage로 우리 버킷에 다시 올립니다 — 남의 주소를 상품에 그대로 걸지 않습니다.
//
// 서버가 대신 주소를 열어 주는 기능이라, 우리 서버 안쪽(내부망·클라우드 메타데이터)을 열게 만드는
// 공격(SSRF)을 막아야 합니다.
//   1) https 주소, 기본 포트(443)만 받습니다.
//   2) 주소의 IP가 공용 인터넷 주소일 때만 연결합니다. DNS를 실제 연결 직전에 검사하므로
//      검사 뒤에 IP를 바꿔치기(DNS rebinding)해도 통하지 않습니다. 넘겨주기(redirect)도 매번 다시 검사합니다.
//   3) 시간(10초)·크기(5MB) 제한을 두고, 내용이 실제 JPG·PNG·WEBP인지 파일 앞부분으로 확인합니다.

const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3

const blocked = new net.BlockList()
for (const [ip, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(ip, prefix, 'ipv4')
for (const [ip, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2001:db8::', 32],
  // 안에 IPv4를 품는 주소들. 품은 IPv4가 내부 주소(127.0.0.1 등)일 수 있어 대역째 막습니다.
  // ::/96 IPv4 호환(폐기됨, ::7f00:1 = 127.0.0.1) · 2002::/16 6to4 · 64:ff9b:1::/48 로컬 NAT64 · 2001::/32 Teredo
  ['::', 96], ['2002::', 16], ['64:ff9b:1::', 48], ['2001::', 32],
]) blocked.addSubnet(ip, prefix, 'ipv6')

/** 공용 인터넷 주소면 true. ::ffff:10.0.0.1 같은 IPv4 매핑 주소는 IPv4로 보고 검사합니다. */
export function isPublicIp(ip) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return isPublicIp(mapped[1])
  const family = net.isIP(ip)
  if (family === 4) return !blocked.check(ip, 'ipv4')
  if (family === 6) return !/^::ffff:/i.test(ip) && !blocked.check(ip, 'ipv6')
  return false
}

// 연결할 때 Node가 부르는 DNS 조회. 공용 주소가 아니면 연결 자체를 하지 않습니다.
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error)
    const bad = addresses.find((a) => !isPublicIp(a.address))
    if (bad || !addresses.length) return callback(Object.assign(new Error('blocked address'), { code: 'EBLOCKED' }))
    if (options?.all) return callback(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

const SIGNATURES = [
  { type: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: 'image/webp', test: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
]

const fail = (message) => ({ error: message })

/** 화면에 보여 줄 수 있는 주소인지(형식만) 확인합니다. 실패하면 이유를 돌려줍니다. */
export function checkImageUrl(value) {
  let url
  try {
    url = new URL(String(value ?? '').trim())
  } catch {
    return '주소 형식이 아니에요. https://로 시작하는 사진 주소를 넣어 주세요.'
  }
  if (url.protocol !== 'https:') return 'https://로 시작하는 주소만 쓸 수 있어요.'
  if (url.port && url.port !== '443') return '포트 번호가 붙은 주소는 쓸 수 없어요.'
  if (url.username || url.password) return '아이디·비밀번호가 들어간 주소는 쓸 수 없어요.'
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, ''))) return '숫자(IP)로 된 주소는 쓸 수 없어요. 사이트 주소를 넣어 주세요.'
  return null
}

function get(url, deadline) {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        lookup: safeLookup,
        timeout: Math.max(1, deadline - Date.now()),
        headers: { 'user-agent': 'yunjufarm-image-import/1.0', accept: 'image/jpeg,image/png,image/webp' },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume()
          return resolve({ redirect: new URL(res.headers.location, url).toString() })
        }
        if (res.statusCode !== 200) {
          res.resume()
          return resolve(fail(`사진을 열 수 없어요. (응답 ${res.statusCode})`))
        }
        if (Number(res.headers['content-length']) > MAX_BYTES) {
          res.destroy()
          return resolve(fail('사진이 너무 커요. 5MB 이하 사진만 가져올 수 있어요.'))
        }
        const chunks = []
        let size = 0
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > MAX_BYTES) {
            res.destroy()
            resolve(fail('사진이 너무 커요. 5MB 이하 사진만 가져올 수 있어요.'))
          } else chunks.push(chunk)
        })
        res.on('end', () => resolve({ buffer: Buffer.concat(chunks) }))
        res.on('error', () => resolve(fail('사진을 받는 중에 끊겼어요.')))
      },
    )
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })))
    req.on('error', (error) =>
      resolve(
        fail(
          error.code === 'EBLOCKED'
            ? '이 주소는 쓸 수 없어요. 인터넷에 공개된 사진 주소를 넣어 주세요.'
            : error.code === 'ETIMEDOUT'
              ? '사진 사이트가 너무 늦게 응답해요.'
              : error.code === 'ENOTFOUND'
                ? '없는 사이트 주소예요.'
                : '사진 사이트에 연결하지 못했어요.',
        ),
      ),
    )
  })
}

/**
 * @param {string} value 사진 주소
 * @returns {Promise<{error: string} | {file: File}>}
 */
export async function fetchRemoteImage(value) {
  const problem = checkImageUrl(value)
  if (problem) return fail(problem)
  const deadline = Date.now() + TIMEOUT_MS
  let url = new URL(String(value).trim()).toString()
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const result = await get(url, deadline)
    if (result.error) return result
    if (result.redirect) {
      const next = checkImageUrl(result.redirect)
      if (next) return fail(`사진 주소가 다른 곳으로 넘어가는데, 그 주소를 쓸 수 없어요. (${next})`)
      url = result.redirect
      continue
    }
    const kind = SIGNATURES.find((s) => s.test(result.buffer))
    if (!kind) return fail('사진(JPG·PNG·WEBP)이 아니에요. 웹페이지 주소 말고 ‘이미지 주소 복사’로 받은 주소를 넣어 주세요.')
    return { file: new File([result.buffer], 'import', { type: kind.type }) }
  }
  return fail('사진 주소가 너무 여러 번 다른 곳으로 넘어가요.')
}
