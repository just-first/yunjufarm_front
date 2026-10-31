// 관리자 계정 저장소.
// 지금은 data/admins.json 파일에 저장합니다. 나중에 DB로 옮길 때는 이 파일의 함수 안쪽만 바꾸면 됩니다.
// scripts/create-admin.mjs에서도 불러오므로 '@/' 경로 대신 상대 경로만 사용합니다.
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { hashPassword, verifyPassword } from './password.js'

const FILE = path.join(process.cwd(), 'data', 'admins.json')
const MIN_PASSWORD = 8
// 로그인 아이디: 영문 소문자·숫자로 시작하고 영문·숫자·. _ - @ 만 사용 (이메일도 가능), 3~50자
const LOGIN_ID_RE = /^[a-z0-9][a-z0-9._@-]{2,49}$/

// 없는 아이디로 로그인할 때도 같은 시간이 걸리도록 비교에 쓰는 가짜 해시입니다.
const DUMMY_HASH = hashPassword('dummy-password-for-timing')

// 계정 파일(data/admins.json)은 git에 올리지 않으므로, 팀원이 받아서 바로 실행하면 계정이 없습니다.
// 그래서 개발 서버(npm run dev)에서 계정 파일이 없을 때만 기본 관리자로 로그인할 수 있게 합니다.
// 배포 빌드(NODE_ENV=production)와 create-admin 스크립트에서는 만들어지지 않습니다.
export const DEV_DEFAULT_ADMIN = { loginId: 'yunjufarm', password: '12345678' }
let devSeed
const devDefaultAdmins = async () => {
  devSeed ??= hashPassword(DEV_DEFAULT_ADMIN.password).then((passwordHash) => ({
    id: 'dev-default-admin',
    loginId: DEV_DEFAULT_ADMIN.loginId,
    name: '기본 관리자',
    passwordHash,
    sessionVersion: 1,
    createdAt: '2026-10-31T00:00:00.000Z',
    createdBy: null,
  }))
  // 비밀번호 변경 등으로 객체가 바뀌어도 원본이 남도록 복사본을 돌려줍니다.
  return [{ ...(await devSeed) }]
}

const readAll = async () => {
  try {
    return JSON.parse(await readFile(FILE, 'utf8')).admins ?? []
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return process.env.NODE_ENV === 'development' ? devDefaultAdmins() : []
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

const normalizeLoginId = (loginId) => String(loginId ?? '').trim().toLowerCase()

export async function listAdmins() {
  return (await readAll()).map(toPublic)
}

export async function findAdminById(id) {
  const admin = (await readAll()).find((a) => a.id === id)
  return admin ? toPublic(admin) : null
}

export async function authenticate(loginId, password) {
  const admin = (await readAll()).find((a) => a.loginId === normalizeLoginId(loginId))
  const ok = await verifyPassword(String(password ?? ''), admin?.passwordHash ?? (await DUMMY_HASH))
  return admin && ok ? toPublic(admin) : null
}

export function createAdmin({ loginId, name, password, createdBy = null }) {
  loginId = normalizeLoginId(loginId)
  name = String(name ?? '').trim()
  password = String(password ?? '')

  if (!LOGIN_ID_RE.test(loginId)) {
    return { ok: false, message: '아이디는 영문 소문자·숫자로 3~50자 입력해주세요. (. _ - @ 사용 가능)' }
  }
  if (!name) return { ok: false, message: '이름을 입력해주세요.' }
  if (password.length < MIN_PASSWORD) {
    return { ok: false, message: `비밀번호는 ${MIN_PASSWORD}자 이상 입력해주세요.` }
  }

  return mutate(async (admins) => {
    if (admins.some((a) => a.loginId === loginId)) {
      return { ok: false, message: '이미 사용 중인 아이디입니다.' }
    }
    const admin = {
      id: randomUUID(),
      loginId,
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
