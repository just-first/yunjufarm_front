import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

/** 관리자가 답해야 하는 1:1 문의(사이트 문의) 중 아직 답변 대기인 수 (관리자 사이드바 '문의 관리' 숫자) */
export async function countWaitingSiteInquiries() {
  const { count, error } = await db()
    .from('inquiries')
    .select('id', { count: 'exact', head: true })
    .eq('scope', 'site')
    .eq('status', 'waiting')
  must({ data: null, error })
  return count ?? 0
}
