import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 메인 화면이 쓰는 관리자 콘텐츠(메인 배너·팝업·메인 섹션)입니다. 관리자 쪽 읽기·쓰기는 lib/admin/content.js
//
// 서버 키로 읽어 RLS를 거치지 않으므로, 손님에게 보일 것(노출 켜짐·노출 기간 안)만 여기서 직접 고릅니다.
// DB를 못 읽어도 메인은 열려야 하므로 실패하면 배너 없음·기본 섹션으로 대신합니다.

/** 메인 화면에 있는 섹션. 관리자 화면에서 새로 만들 수 없고 순서·노출만 바꿉니다. */
export const HOME_SECTION_KINDS = ['season', 'processed', 'farmers', 'join']

/**
 * 지금 보여 줄 메인 배너. 관리자가 정한 순서대로입니다.
 * @returns {Promise<Array<{id: string, title: string, subtitle: string, image: string, link: string}>>}
 */
export async function listHomeBanners(now = new Date()) {
  try {
    const rows = must(
      await db()
        .from('banners')
        .select('id, title, subtitle, image_url, link, starts_at, ends_at')
        .eq('active', true)
        .order('sort_order'),
    )
    const t = now.getTime()
    return rows
      .filter((b) => (!b.starts_at || Date.parse(b.starts_at) <= t) && (!b.ends_at || Date.parse(b.ends_at) >= t))
      .map((b) => ({ id: b.id, title: b.title ?? '', subtitle: b.subtitle ?? '', image: b.image_url, link: b.link ?? '' }))
  } catch (error) {
    console.error('[home] 메인 배너를 읽지 못했습니다', error.message)
    return []
  }
}

/**
 * 지금 보여 줄 메인 팝업. 관리자가 정한 순서대로입니다. (0030)
 * 팝업 표가 아직 없거나 못 읽으면 팝업 없이 메인을 엽니다.
 * @returns {Promise<Array<{id: string, title: string, body: string, image: string, link: string, linkLabel: string}>>}
 */
export async function listHomePopups(now = new Date()) {
  try {
    const rows = must(
      await db()
        .from('popups')
        .select('id, title, body, image_url, link, link_label, starts_at, ends_at')
        .eq('active', true)
        .order('sort_order'),
    )
    const t = now.getTime()
    return rows
      .filter((p) => (!p.starts_at || Date.parse(p.starts_at) <= t) && (!p.ends_at || Date.parse(p.ends_at) >= t))
      .map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body ?? '',
        image: p.image_url ?? '',
        link: p.link ?? '',
        linkLabel: p.link_label ?? '',
      }))
  } catch (error) {
    console.error('[home] 메인 팝업을 읽지 못했습니다', error.message)
    return []
  }
}

/**
 * 보여 줄 메인 섹션 종류를 관리자가 정한 순서대로 돌려줍니다. 예: ['season', 'farmers', 'join']
 * 섹션 행이 아예 없거나 DB를 못 읽으면 기본 순서 전체를 보여 줍니다.
 * @returns {Promise<string[]>}
 */
export async function listHomeSections() {
  try {
    const rows = must(await db().from('home_sections').select('kind, active').order('sort_order'))
    if (!rows.length) return HOME_SECTION_KINDS
    const seen = new Set()
    return rows
      .filter((s) => s.active && HOME_SECTION_KINDS.includes(s.kind) && !seen.has(s.kind) && seen.add(s.kind))
      .map((s) => s.kind)
  } catch (error) {
    console.error('[home] 메인 섹션을 읽지 못했습니다', error.message)
    return HOME_SECTION_KINDS
  }
}
