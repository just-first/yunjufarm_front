// 관리자 계정 발급 CLI — 일반 회원가입 화면과 완전히 분리된 서버 전용 스크립트입니다.
//
// 아무나 돌리면 안 됩니다. SUPABASE_SECRET_KEY(service_role)를 쓰므로, 이 키를 아는
// 신뢰된 운영 담당자만 자신의 로컬 환경에서 직접 실행해야 합니다. 이 스크립트는 어떤
// API 라우트에도 연결돼 있지 않고, 연결해서도 안 됩니다.
//
// 사용법
//   node --env-file-if-exists=.env.local scripts/create-admin.mjs <login_id> <email>            (미리보기, 기본값)
//   node --env-file-if-exists=.env.local scripts/create-admin.mjs <login_id> <email> --apply     (실제 생성)
//   ... <login_id> <email> --existing [--apply]   이미 있는 계정에 관리자 권한만 더하기
//
// --existing: 새 계정을 만들지 않고, 그 이메일로 이미 가입된 계정(예: 윤주 본사 판매자 계정)에
//   admin을 더합니다. buyer·seller 역할과 농가·상품은 그대로 둡니다 — 관리자도 구매자처럼 쇼핑몰을
//   보고, 윤주 본사 판매자로서 생산자 센터도 쓰기 때문입니다. 비밀번호는 묻지 않습니다(기존 그대로).
//
// 테스트 DB 전용 실행 방법
//   NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SECRET_KEY가 들어 있는 테스트 전용 env 파일
//   (예: .env.auth-test.local)을 가리켜서 실행하세요. 운영 .env.local을 건드리지 않습니다.
//     node --env-file-if-exists=.env.auth-test.local scripts/create-admin.mjs farmadmin admin@yunjufarm.test --apply
//
// 운영 DB 실행은 기본적으로 막혀 있습니다
//   NODE_ENV=production 상태에서는 ADMIN_PROVISION_ALLOW_PROD=true를 명시적으로 추가 설정하지
//   않으면 미리보기조차 거부합니다(운영 DB에 백업 없이 실수로 쏘는 걸 막기 위함). 운영에 실제로
//   적용하려면 0022 적용 + DB 백업을 먼저 끝낸 뒤, 그때만 이 환경변수를 켜고 실행하세요.
//
// 비밀번호는 --apply일 때만, 터미널에서 숨김 입력으로 받습니다. 명령줄 인자·환경변수·
// 로그 파일 어디에도 담기지 않고, 성공/실패 메시지에도 절대 출력되지 않습니다.

import * as readline from 'node:readline'
import { createClient } from '@supabase/supabase-js'
import { isValidUsername, isSchemaNotReadyError } from '../src/lib/auth/username.js'

// src/lib/db/supabase.js와 똑같은 service_role 클라이언트지만, 이 파일은 'server-only'를
// import해서 Next.js 밖(일반 node 실행)에서 쓰면 바로 에러가 난다. 이 CLI는 Next.js 런타임이
// 아니라 터미널에서 직접 돌리는 스크립트라, @supabase/supabase-js를 여기서 바로 써서
// 같은 환경변수(NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SECRET_KEY)로 별도 클라이언트를 만든다.
let client = null

function db() {
  if (client) return client
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) {
    fail('Supabase 설정이 없습니다. 실행할 env 파일에 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SECRET_KEY가 있는지 확인하세요.')
  }
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

function must({ data, error }) {
  if (error) throw Object.assign(new Error(`Supabase: ${error.message}`), { code: error.code, details: error.details })
  return data
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 6
const CONFIRM_PHRASE = 'CREATE'

function usageAndExit(message) {
  if (message) console.error(`오류: ${message}\n`)
  console.error('사용법: node --env-file-if-exists=.env.local scripts/create-admin.mjs <login_id> <email> [--existing] [--apply]')
  process.exit(1)
}

function fail(message, code = 1) {
  console.error(`\n중단: ${message}`)
  process.exit(code)
}

// 운영 DB로 잘못 실행하는 사고를 막는 1차 방어선. --apply 여부와 무관하게 미리보기 단계에서도
// 막는다 — 미리보기도 실제로 운영 DB에 조회 쿼리를 날리는 행위이기 때문이다.
function assertNotAccidentallyProduction() {
  if (process.env.NODE_ENV !== 'production') return
  if (process.env.ADMIN_PROVISION_ALLOW_PROD === 'true') return
  fail(
    'NODE_ENV=production 상태입니다. 운영 DB에 실수로 실행하는 걸 막기 위해 기본적으로 차단합니다.\n' +
      '  - 테스트 DB에서 하려던 것이라면 테스트 전용 env 파일로 실행하세요(.env.auth-test.local 등).\n' +
      '  - 정말로 운영에 적용하려던 것이라면, 0022 마이그레이션 적용과 DB 백업을 먼저 끝낸 뒤\n' +
      '    ADMIN_PROVISION_ALLOW_PROD=true 를 명시적으로 설정하고 다시 실행하세요.',
  )
}

function parseArgs(argv) {
  const positional = argv.filter((a) => !a.startsWith('--'))
  const apply = argv.includes('--apply')
  const existing = argv.includes('--existing')
  const [loginIdRaw, emailRaw, ...rest] = positional
  if (!loginIdRaw || !emailRaw || rest.length > 0) usageAndExit('login_id와 email을 정확히 하나씩 입력해 주세요.')
  return { loginId: loginIdRaw.trim().toLowerCase(), email: emailRaw.trim().toLowerCase(), apply, existing }
}

// 터미널에서만 동작하는 숨김 입력. 파이프·리다이렉션으로 비밀번호를 흘려 넣는 경로를 막는다
// (요구사항: 비밀번호가 명령줄 인자·로그·파일 어디에도 남으면 안 됨).
function readHidden(promptText) {
  if (!process.stdin.isTTY) {
    fail('비밀번호는 터미널에서 직접 입력해야 합니다(파이프/리다이렉션으로는 받지 않습니다).')
  }
  return new Promise((resolve) => {
    process.stdout.write(promptText)
    let value = ''
    const onData = (chunk) => {
      const char = chunk.toString('utf8')
      if (char === '\n' || char === '\r' || char === '') {
        process.stdin.setRawMode(false)
        process.stdin.pause()
        process.stdin.removeListener('data', onData)
        process.stdout.write('\n')
        resolve(value)
        return
      }
      if (char === '') {
        process.stdout.write('\n')
        process.exit(1)
      }
      if (char === '' || char === '\b') {
        value = value.slice(0, -1)
        return
      }
      value += char
    }
    process.stdin.setRawMode(true)
    process.stdin.resume()
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', onData)
  })
}

function ask(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => rl.question(promptText, (answer) => {
    rl.close()
    resolve(answer)
  }))
}

async function readNewPassword() {
  const first = await readHidden('관리자 비밀번호 입력(화면에 표시되지 않습니다): ')
  if (first.length < MIN_PASSWORD_LENGTH) fail(`비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상이어야 합니다.`)
  const second = await readHidden('비밀번호 확인: ')
  if (first !== second) fail('입력한 두 비밀번호가 서로 다릅니다. 처음부터 다시 실행해 주세요.')
  return first
}

// login_id 중복 여부를 먼저 조회한다(최종 방어선은 0022의 grant_admin()이지만,
// Auth 계정을 만들기 전에 뻔한 충돌은 미리 걸러서 불필요한 생성·롤백을 피한다).
async function loginIdTaken(loginId) {
  const { data, error } = await db().from('admin_profiles').select('user_id').eq('login_id', loginId).limit(1)
  if (error) {
    if (isSchemaNotReadyError(error)) {
      fail('0021/0022 마이그레이션이 이 DB에 아직 적용되지 않았습니다(admin_profiles.login_id 없음). 먼저 적용한 뒤 다시 시도하세요.')
    }
    throw error
  }
  return data.length > 0
}

// 이메일 중복 사전 확인. Supabase Admin API(v2)는 이메일로 바로 찾는 기능이 없어
// listUsers()를 여러 페이지 훑어보는 최선 노력(best-effort) 방식이다 — 사용자가 매우
// 많으면 한도(PAGE_CAP) 안에서 못 찾을 수 있다. 그래도 최종 판단은 항상 admin.createUser()
// 자신이 내린다("User already registered" 에러로 확정) — 이 사전 확인은 불필요한 입력을
// 줄이기 위한 보조 수단일 뿐, 유일한 방어선이 아니다.
async function findUserByEmail(email) {
  const PAGE_SIZE = 1000
  const PAGE_CAP = 20
  for (let page = 1; page <= PAGE_CAP; page += 1) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: PAGE_SIZE })
    if (error) throw error
    const found = data.users.find((u) => u.email?.toLowerCase() === email)
    if (found) return found
    if (data.users.length < PAGE_SIZE) return null // 마지막 페이지까지 다 봤다
  }
  console.warn(`  (참고: 사용자 수가 많아 처음 ${PAGE_CAP * PAGE_SIZE}명 안에서만 이메일을 찾았습니다 — 최종 확인은 계정 생성 시점에 합니다.)`)
  return null
}

// --existing: 이미 있는 계정에 admin만 더합니다. 계정을 만들지 않았으니 실패해도 지울 것이 없습니다.
async function promoteExisting({ loginId, email, apply }) {
  const user = await findUserByEmail(email)
  if (!user) fail(`이 이메일로 가입된 계정을 찾지 못했습니다: ${email}`)
  const roles = must(await db().from('user_roles').select('role').eq('user_id', user.id)).map((r) => r.role)
  if (roles.includes('admin')) fail(`이미 관리자인 계정입니다: ${email}`)

  console.log(`  찾음: user.id=${user.id}  지금 역할=${roles.join(', ') || '(없음)'}`)
  console.log('  적용되면: admin_profiles.login_id + user_roles(admin)만 더합니다. 기존 역할·농가·상품은 그대로입니다.')
  if (!apply) {
    console.log('\n미리보기 모드입니다. 아무 것도 바꾸지 않았습니다. 실제로 적용하려면 끝에 --apply를 붙여 다시 실행하세요.')
    return
  }

  const typed = await ask(`\n정말로 ${email} 계정에 관리자 권한(${loginId})을 줍니다. 계속하려면 정확히 "${CONFIRM_PHRASE}" 라고 입력하세요: `)
  if (typed !== CONFIRM_PHRASE) fail('확인 문구가 일치하지 않아 취소했습니다. 아무 것도 바꾸지 않았습니다.')
  try {
    must(await db().rpc('grant_admin', { p_user_id: user.id, p_login_id: loginId }))
  } catch (grantError) {
    fail(`grant_admin 실패 — 아무 것도 바뀌지 않았습니다.\n  원인: ${grantError.message}`)
  }
  console.log(`\n완료. ${email} 계정이 관리자가 됐습니다. /admin/login에서 아이디 ${loginId}와 기존 비밀번호로 로그인하세요.`)
}

async function main() {
  assertNotAccidentallyProduction()

  const { loginId, email, apply, existing } = parseArgs(process.argv.slice(2))

  if (!isValidUsername(loginId)) usageAndExit('관리자 아이디는 영문 소문자·숫자·밑줄 4~20자여야 합니다.')
  if (!EMAIL_PATTERN.test(email)) usageAndExit('이메일 형식이 올바르지 않습니다.')

  console.log(`\n[미리보기] login_id=${loginId}  email=${email}`)

  if (await loginIdTaken(loginId)) fail(`이미 사용 중인 관리자 아이디입니다: ${loginId}`)
  if (existing) return promoteExisting({ loginId, email, apply })
  if (await findUserByEmail(email)) fail(`이미 등록된 이메일입니다: ${email}  (그 계정을 관리자로 만들려면 --existing을 붙이세요)`)

  console.log('  사전 확인 통과 — 이 아이디/이메일로 관리자 계정을 만들 수 있습니다.')
  console.log('  생성되면: Supabase Auth 계정 1개 + admin_profiles.login_id + user_roles(admin) 1개.')
  console.log('  (기존 handle_new_user() 트리거는 그대로 동작해 buyer_profiles · user_roles(buyer)도 함께 생성됩니다 — 의도된 기존 동작입니다.)')

  if (!apply) {
    console.log('\n미리보기 모드입니다. 아무 것도 만들지 않았습니다. 실제로 생성하려면 끝에 --apply를 붙여 다시 실행하세요.')
    return
  }

  const password = await readNewPassword()
  const typed = await ask(`\n정말로 관리자 계정을 생성합니다 (${loginId} / ${email}). 계속하려면 정확히 "${CONFIRM_PHRASE}" 라고 입력하세요: `)
  if (typed !== CONFIRM_PHRASE) fail('확인 문구가 일치하지 않아 취소했습니다. 아무 것도 만들지 않았습니다.')

  console.log('\nSupabase Auth 계정을 생성합니다...')
  const { data: created, error: createError } = await db().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (createError) fail(`Auth 계정 생성에 실패했습니다: ${createError.message}`)

  const userId = created.user.id // 이후 롤백은 반드시 이 값만 사용한다 — 이메일 재조회로 다른 계정을 지우는 사고를 막기 위함.
  console.log(`  생성됨: user.id=${userId}`)

  console.log('grant_admin()을 호출해 관리자 권한을 부여합니다...')
  try {
    must(await db().rpc('grant_admin', { p_user_id: userId, p_login_id: loginId }))
  } catch (grantError) {
    console.error(`\ngrant_admin 실패: ${grantError.message}`)
    console.error('방금 만든 Auth 계정을 롤백합니다(이 run에서 만든 user.id만 삭제합니다)...')
    const { error: deleteError } = await db().auth.admin.deleteUser(userId)
    if (deleteError) {
      fail(
        `롤백(Auth 계정 삭제)도 실패했습니다 — 수동 조치가 필요합니다.\n` +
          `  Supabase 대시보드 → Authentication → Users에서 아래 계정을 직접 확인/삭제하세요.\n` +
          `    user.id: ${userId}\n` +
          `    email:   ${email}\n` +
          `  grant_admin 오류: ${grantError.message}\n` +
          `  삭제 시도 오류:   ${deleteError.message}`,
        2,
      )
    }
    fail(`grant_admin 실패로 생성이 취소됐고, Auth 계정도 함께 롤백했습니다. 관리자 계정은 만들어지지 않았습니다.\n  원인: ${grantError.message}`)
  }

  console.log('\n완료. 관리자 계정이 생성됐습니다.')
  console.log(`  user.id:  ${userId}`)
  console.log(`  login_id: ${loginId}`)
  console.log(`  email:    ${email}`)
  console.log('  (비밀번호는 Supabase Auth에만 저장되며 여기에는 출력하지 않습니다.)')
}

await main()
