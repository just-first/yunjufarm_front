import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 고객센터(/support) 손님 화면용 공지·FAQ. 관리자 → 콘텐츠 관리(공지·FAQ 탭)에서 쓰고 고친 내용입니다.
// 공지는 게시(published_at 있음)된 것만, 고정 공지 먼저·최신순. FAQ는 관리자가 정한 순서대로.

const koreaDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export async function listPublicNotices() {
  const rows = must(
    await db()
      .from('notices')
      .select('id, title, body, pinned, published_at')
      .not('published_at', 'is', null)
      .lte('published_at', new Date().toISOString())
      .order('pinned', { ascending: false })
      .order('published_at', { ascending: false }),
  )
  return rows.map((n) => ({ id: n.id, title: n.title, body: n.body ?? '', pinned: n.pinned, date: koreaDate(n.published_at) }))
}

export async function listPublicFaqs() {
  const rows = must(await db().from('faqs').select('id, category, question, answer').order('sort_order'))
  return rows.map((f) => ({ id: f.id, category: f.category ?? '기타', question: f.question, answer: f.answer }))
}

/** 둘 다 읽습니다. 하나가 실패해도 다른 하나는 보여 주고, failed로 알립니다. */
export async function getSupportContent() {
  const [notices, faqs] = await Promise.allSettled([listPublicNotices(), listPublicFaqs()])
  for (const r of [notices, faqs]) if (r.status === 'rejected') console.error('[support] 공지·FAQ를 읽지 못했습니다', r.reason?.message)
  return {
    notices: notices.status === 'fulfilled' ? notices.value : [],
    faqs: faqs.status === 'fulfilled' ? faqs.value : [],
    failed: notices.status === 'rejected' || faqs.status === 'rejected',
  }
}
