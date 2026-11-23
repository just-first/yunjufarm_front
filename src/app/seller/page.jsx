import { connection } from 'next/server'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { getSellerAccountFor } from '@/lib/catalog/sellerAccount.js'
import { listSellerProducts } from '@/lib/catalog/sellerProducts.js'
import { getSellerScore } from '@/lib/seller/score.js'
import SellerStudio from './SellerStudio.jsx'
import '../market.css'

export const metadata = {
  title: '판매자 센터',
  description: '천안 생산자가 직접 상품을 올리고 품절을 관리하는 화면입니다.',
}

// ?edit=상품 id: 예전 고치기 화면을 바로 엽니다. (단계별 고치기 화면 /seller/edit/[id]에 아직 없는 기능용)
export default async function SellerPage({ searchParams }) {
  // 서버에 저장된 상품은 요청 때마다 다시 읽어야 하므로 미리 만들어 두지 않습니다.
  await connection()

  // src/app/seller/layout.jsx가 로그인·seller 권한을 이미 확인했습니다. 여기서는 그 판매자 본인의
  // 농가만 DB에서 찾습니다 — 다른 판매자의 농가를 대신 보여주지 않습니다.
  const user = await getSellerUser()
  const account = user
    ? await getSellerAccountFor(user.id).catch((error) => {
        console.error('[seller] 판매자 정보를 읽지 못했습니다', error.message)
        return null
      })
    : null
  if (!account) {
    return (
      <div className="mk mk-studio">
        <div className="mk-wrap">
          <p className="mk-panel">판매자 계정에 연결된 농가 정보를 불러오지 못했어요. 새로고침해도 계속되면 관리자에게 문의해 주세요.</p>
        </div>
      </div>
    )
  }

  // 한 판매자가 농가를 여럿 둘 수 있어(예: 윤주 = 성환 배 농가 + 윤주 가공품) 판매자의 상품을 모두 보여 줍니다.
  const [items, score] = await Promise.all([
    listSellerProducts({ sellerId: user.id }).catch((error) => {
      console.error('[seller] 저장된 상품을 읽지 못했습니다', error.message)
      return []
    }),
    // 내 운영 기록(발송 지연·문의 답변·취소·환불). 참고용이라 못 읽으면 그 칸만 숨깁니다.
    getSellerScore(user.id).catch((error) => {
      console.error('[seller] 운영 기록을 계산하지 못했습니다', error.message)
      return null
    }),
  ])

  const { edit } = await searchParams
  return (
    <SellerStudio
      farmer={account.farmer}
      profile={account.profile}
      initialItems={items}
      initialEdit={typeof edit === 'string' ? edit : null}
      score={score}
    />
  )
}
