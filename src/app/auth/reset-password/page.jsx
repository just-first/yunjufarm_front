import ResetPasswordForm from './ResetPasswordForm.jsx'

export const metadata = {
  title: '비밀번호 재설정',
  robots: { index: false },
}

// 로그인 창 → "비밀번호를 잊으셨나요?"에서 보낸 메일의 링크가 이 주소로 돌아옵니다.
export default function ResetPasswordPage() {
  return <ResetPasswordForm />
}
