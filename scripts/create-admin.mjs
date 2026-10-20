// 관리자 계정을 터미널에서 추가합니다. 첫 관리자를 만들 때 사용하세요.
// 사용법: npm run admin:create -- <아이디> <이름> [비밀번호]
// 비밀번호를 생략하면 임시 비밀번호를 만들어 화면에 한 번만 보여줍니다.
import { randomBytes } from 'node:crypto'
import { createAdmin } from '../src/lib/admin/accounts.js'

const [loginId, name, password] = process.argv.slice(2)

if (!loginId || !name) {
  console.error('사용법: npm run admin:create -- <아이디> <이름> [비밀번호]')
  process.exit(1)
}

const finalPassword = password ?? randomBytes(9).toString('base64url')
const result = await createAdmin({ loginId, name, password: finalPassword })

if (!result.ok) {
  console.error(`추가하지 못했습니다: ${result.message}`)
  process.exit(1)
}

console.log(`관리자를 추가했습니다: ${result.admin.name} <${result.admin.loginId}>`)
if (!password) {
  console.log(`임시 비밀번호: ${finalPassword}`)
  console.log('로그인 후 [설정 > 관리자 계정] 화면에서 비밀번호를 바꿔주세요.')
}
