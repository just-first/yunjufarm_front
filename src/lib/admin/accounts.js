// 관리자 계정 저장소.
// 지금은 data/admins.json 파일에 저장합니다. 나중에 DB로 옮길 때는 이 파일의 함수 안쪽만 바꾸면 됩니다.
// scripts/create-admin.mjs에서도 불러오므로 '@/' 경로 대신 상대 경로만 사용합니다.
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { hashPassword, verifyPassword } from './password.js'

const FILE = path.join(process.cwd(), 'data', 'admins.json')
const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// 없는 이메일로 로그인할 때도 같은 시간이 걸리도록 비교에 쓰는 가짜 해시입니다.
const DUMMY_HASH = hashPassword('dummy-password-for-timing')

const readAll = async () => {
  try {
    return JSON.parse(await readFile(FILE, 'utf8')).admins ?? []
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

// 동시에 두 요청이 저장하면 한쪽 변경이 사라질 수 있어, 쓰기는 한 번에 하나씩 순서대로 처리합니다.
let queue = Promise.resolve()
const mutate = (fn) => {
  const run = queue.then(async () => {
    const admins = await readAll()
    const result = await fn(admins)
    if (result.ok) {
      await mkdir(path.dirname(FILE), { recursive: true })
      const tmp = `${FILE}.${process.pid}.tmp`
      await writeFile(tmp, JSON.stringify({ admins }, null, 2) + '\n')
      await rename(tmp, FILE)
    }
    return result
  })
  queue = run.catch(() => {})
  return run
}

// 화면이나 세션에 넘길 때는 비밀번호 해시를 빼고 넘깁니다.
const toPublic = ({ passwordHash: _hash, ...admin }) => admin

const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase()

export async function listAdmins() {
  return (await readAll()).map(toPublic)
}

export async function findAdminById(id) {
  const admin = (await readAll()).find((a) => a.id === id)
  return admin ? toPublic(admin) : null
}

export async function authenticate(email, password) {
  const admin = (await readAll()).find((a) => a.email === normalizeEmail(email))
  const ok = await verifyPassword(String(password ?? ''), admin?.passwordHash ?? (await DUMMY_HASH))
  return admin && ok ? toPublic(admin) : null
}

export function createAdmin({ email, name, password, createdBy = null }) {
  email = normalizeEmail(email)
  name = String(name ?? '').trim()
  password = String(password ?? '')

  if (!EMAIL_RE.test(email)) return { ok: false, message: '올바른 이메일을 입력해주세요.' }
  if (!name) return { ok: false, message: '이름을 입력해주세요.' }
  if (password.length < MIN_PASSWORD) {
    return { ok: false, message: `비밀번호는 ${MIN_PASSWORD}자 이상 입력해주세요.` }
  }

  return mutate(async (admins) => {
    if (admins.some((a) => a.email === email)) {
      return { ok: false, message: '이미 등록된 관리자 이메일입니다.' }
    }
    const admin = {
      id: randomUUID(),
      email,
      name,
      passwordHash: await hashPassword(password),
      // 비밀번호를 바꾸면 숫자가 올라가고, 그 전에 발급된 로그인 세션은 모두 무효가 됩니다.
      sessionVersion: 1,
      createdAt: new Date().toISOString(),
      createdBy,
    }
    admins.push(admin)
    return { ok: true, admin: toPublic(admin) }
  })
}

export function deleteAdmin(id, actorId) {
  return mutate(async (admins) => {
    const index = admins.findIndex((a) => a.id === id)
    if (index === -1) return { ok: false, message: '이미 삭제된 관리자입니다.' }
    if (id === actorId) return { ok: false, message: '본인 계정은 삭제할 수 없습니다.' }
    if (admins.length === 1) return { ok: false, message: '마지막 관리자는 삭제할 수 없습니다.' }
    admins.splice(index, 1)
    return { ok: true }
  })
}

export function changePassword(id, currentPassword, nextPassword) {
  nextPassword = String(nextPassword ?? '')
  if (nextPassword.length < MIN_PASSWORD) {
    return { ok: false, message: `새 비밀번호는 ${MIN_PASSWORD}자 이상 입력해주세요.` }
  }

  return mutate(async (admins) => {
    const admin = admins.find((a) => a.id === id)
    if (!admin) return { ok: false, message: '계정을 찾을 수 없습니다.' }
    if (!(await verifyPassword(String(currentPassword ?? ''), admin.passwordHash))) {
      return { ok: false, message: '현재 비밀번호가 일치하지 않습니다.' }
    }
    admin.passwordHash = await hashPassword(nextPassword)
    admin.sessionVersion += 1
    return { ok: true, admin: toPublic(admin) }
  })
}
