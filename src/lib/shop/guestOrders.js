import 'server-only'
import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { db } from '@/lib/db/supabase.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { loadGroup } from './orders.js'

// 비회원 주문. 주문 표(order_groups.buyer_id)는 회원 id가 꼭 있어야 해서,
// 비회원이 주문하면 서버가 로그인할 수 없는 '비회원 구매자' 계정을 하나 만들어 그 id로 주문합니다.
// - 이메일: guest-…@guest.invalid (메일이 가지 않는 주소, 비밀번호 없음 → 로그인 불가)
// - app_metadata: { guest: true, phone, pw(주문 비밀번호 해시), agreed_at } — 서버(secret 키)만 읽고 씁니다.
// - 이름은 '홍길동 (비회원)'으로 저장돼 관리자 주문 화면에서 바로 구분됩니다. 회원 관리 목록에서는 뺍니다.
//
// 본인 확인: 주문하거나 [비회원 주문 조회]에서 주문번호+비밀번호가 맞으면 그 주문번호에 서명한 쿠키를 줍니다.
// 쿠키가 가리키는 주문 하나만 결제 승인·조회·취소할 수 있습니다. (buyerFor)

const COOKIE = 'yj_guest_order'
const COOKIE_AGE = 60 * 60 * 24 // 하루
const scryptAsync = promisify(scrypt)

const secret = () => {
  const key = process.env.GUEST_ORDER_SECRET || process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error('비회원 주문 서명 키가 없습니다. .env.local에 SUPABASE_SECRET_KEY를 넣으세요.')
  return key
}

export const isGuest = (user) => user?.app_metadata?.guest === true

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** 주문서의 비회원 정보 확인. 맞으면 { name, phone, password }, 아니면 { error } */
export function parseGuest(input) {
  const name = clean(input?.name, 30)
  const phone = clean(input?.phone, 20)
  const password = typeof input?.password === 'string' ? input.password : ''
  if (!name) return { error: '주문하시는 분 이름을 적어 주세요.' }
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone)) return { error: '주문하시는 분 연락처를 확인해 주세요.' }
  if (password.length < 4 || password.length > 20) return { error: '주문 조회 비밀번호는 4~20자로 정해 주세요.' }
  if (input?.agreed !== true) return { error: '비회원 주문을 위한 개인정보 수집·이용에 동의해 주세요.' }
  return { name, phone, password }
}

async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 32)
  return `${salt.toString('base64url')}.${key.toString('base64url')}`
}

async function checkPassword(password, stored) {
  const [salt, hash] = typeof stored === 'string' ? stored.split('.') : []
  if (!salt || !hash || typeof password !== 'string') return false
  const key = await scryptAsync(password, Buffer.from(salt, 'base64url'), 32)
  const want = Buffer.from(hash, 'base64url')
  return want.length === key.length && timingSafeEqual(want, key)
}

/** 비회원 구매자 계정을 만들고 id를 돌려줍니다. */
export async function createGuestBuyer({ name, phone, password }) {
  const { data, error } = await db().auth.admin.createUser({
    email: `guest-${randomUUID()}@guest.invalid`,
    email_confirm: true,
    user_metadata: { name: `${name} (비회원)` },
    app_metadata: { guest: true, phone, pw: await hashPassword(password), agreed_at: new Date().toISOString() },
  })
  if (error) throw new Error(`Supabase: ${error.message}`)
  return data.user.id
}

/** 주문을 만들지 못했을 때 방금 만든 비회원 계정을 지웁니다. */
export async function removeGuestBuyer(id) {
  const { error } = await db().auth.admin.deleteUser(id)
  if (error) console.error('[guest] 비회원 계정을 지우지 못했습니다', error.message)
}

const sign = (orderId) => createHmac('sha256', secret()).update(`guest-order:${orderId}`).digest('base64url')

/** 이 브라우저가 이 주문의 주인임을 기억합니다. (Route Handler에서만 부르세요) */
export async function rememberGuestOrder(orderId) {
  const store = await cookies()
  store.set(COOKIE, `${orderId}.${sign(orderId)}`, {
    httpOnly: true,
    sameSite: 'lax', // 토스 결제창에서 돌아오는 이동에도 실려야 합니다.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_AGE,
  })
}

/** 쿠키에 서명된 비회원 주문번호. 없거나 위조면 null */
export async function guestOrderId() {
  const value = (await cookies()).get(COOKIE)?.value ?? ''
  const dot = value.lastIndexOf('.')
  if (dot < 1) return null
  const id = value.slice(0, dot)
  const given = Buffer.from(value.slice(dot + 1))
  const want = Buffer.from(sign(id))
  return given.length === want.length && timingSafeEqual(given, want) ? id : null
}

async function guestOwner(group) {
  if (!group) return null
  const { data } = await db().auth.admin.getUserById(group.buyer_id)
  return isGuest(data?.user) ? data.user : null
}

/**
 * 이 요청이 주문 orderId를 다룰 때 쓸 구매자 id.
 * 비회원 쿠키가 이 주문을 가리키면 그 주문의 비회원 구매자 id, 아니면 로그인한 회원 id(본인 주문인지는 호출하는 쪽이 확인).
 */
export async function buyerFor(orderId) {
  if (orderId && (await guestOrderId()) === orderId) {
    const group = await loadGroup(orderId)
    if (await guestOwner(group)) return group.buyer_id
  }
  const user = await getServerUser()
  return user?.id ?? null
}

/** 비회원 주문 조회: 주문번호와 비밀번호가 맞는지 */
export async function verifyGuestOrder(orderId, password) {
  const owner = await guestOwner(await loadGroup(orderId))
  return Boolean(owner) && checkPassword(password, owner.app_metadata.pw)
}
