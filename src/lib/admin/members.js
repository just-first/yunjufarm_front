import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 관리자 → 회원 관리. profiles · user_roles · auth.users(이메일·최근 로그인) · 주문 · 문의 · 약관 동의를 모아 회원별로 보여 줍니다.
// 관리자 계정은 목록에서 뺍니다. 탈퇴(개인정보 삭제) 회원은 status = 'withdrawn'으로 남아 있습니다. (src/lib/account/withdraw.js)

const koreaDate = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : null)
const koreaTime = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : null)
const PAID = new Set(['paid', 'preparing', 'shipping', 'delivered', 'confirmed'])

// auth.users는 관리 API로만 읽을 수 있어 1,000명씩 나눠 읽습니다.
// 대시보드·SQL로 직접 넣은 계정 중 토큰 칸이 비어 있는(NULL) 줄이 있으면 Supabase가 그 줄이 든 쪽 전체를
// 'Database error finding users'로 거절합니다. 그때는 한 명씩 읽어 깨진 줄만 건너뛰고 나머지 회원은 보여 줍니다.
// (깨진 계정 고치는 SQL: docs/admin-members-auth-fix.md)
const PAGE = 1000
const BROKEN_SCAN_LIMIT = 5000 // 한 명씩 읽을 때 최대 인원 (끝없이 돌지 않게)
// 깨진 계정 때문에 나는 오류만 건너뜁니다. 키·네트워크 오류는 빈 목록 대신 그대로 오류로 보여 줍니다.
const isBrokenRow = (error) => /Database error finding users/i.test(error?.message ?? '')
const fail = (error) => {
  throw Object.assign(new Error(`Supabase: ${error.message}`), { code: error.code })
}

async function listAuthUsers() {
  const users = []
  for (let page = 1; ; page += 1) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: PAGE })
    if (error) return isBrokenRow(error) ? listAuthUsersOneByOne() : fail(error)
    users.push(...data.users)
    if (data.users.length < PAGE) return users
  }
}

async function listAuthUsersOneByOne() {
  const users = []
  const broken = []
  for (let page = 1; page <= BROKEN_SCAN_LIMIT; page += 1) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 1 })
    if (error) {
      if (!isBrokenRow(error)) fail(error)
      broken.push(page)
      continue
    }
    if (!data.users.length) break
    users.push(...data.users)
  }
  if (broken.length) {
    console.warn(`[admin] 회원 계정 ${broken.length}개를 읽지 못해 건너뛰었습니다 (가입일 순서 ${broken.join(', ')}번째). 고치는 방법: docs/admin-members-auth-fix.md`)
  }
  return users
}

export async function listAdminMembers() {
  const [profiles, roles, buyers, authUsers, groups, inquiries, consents, sellers] = await Promise.all([
    db().from('profiles').select('id, name, phone, status, created_at, username').order('created_at', { ascending: false }).then(must),
    db().from('user_roles').select('user_id, role').then(must),
    db().from('buyer_profiles').select('user_id, marketing_opt_in').then(must),
    listAuthUsers(),
    db().from('order_groups').select('id, buyer_id, total_amount, ordered_at').order('ordered_at', { ascending: false }).then(must),
    db()
      .from('inquiries')
      .select('id, buyer_id, seller_id, scope, category, title, status, created_at')
      .not('buyer_id', 'is', null)
      .order('created_at', { ascending: false })
      .then(must),
    db().from('consents').select('user_id, kind, version, agreed, agreed_at').order('agreed_at', { ascending: false }).then(must),
    db().from('seller_profiles').select('user_id, shop_name').then(must),
  ])

  const groupIds = groups.map((g) => g.id)
  const orders = groupIds.length
    ? must(await db().from('orders').select('id, group_id, seller_id, status, order_items(product_name, qty)').in('group_id', groupIds))
    : []

  const shopName = new Map(sellers.map((s) => [s.user_id, s.shop_name]))
  const roleMap = new Map()
  for (const r of roles) roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role])
  const authMap = new Map(authUsers.map((u) => [u.id, u]))
  const marketing = new Map(buyers.map((b) => [b.user_id, b.marketing_opt_in]))

  const ordersByGroup = new Map()
  for (const o of orders) ordersByGroup.set(o.group_id, [...(ordersByGroup.get(o.group_id) ?? []), o])

  return profiles
    // 관리자와 비회원 주문용 계정(src/lib/shop/guestOrders.js)은 회원이 아니라 뺍니다.
    .filter((p) => !(roleMap.get(p.id) ?? []).includes('admin') && !authMap.get(p.id)?.app_metadata?.guest)
    .map((p) => {
      const auth = authMap.get(p.id)
      const myGroups = groups.filter((g) => g.buyer_id === p.id)
      const myOrders = myGroups.flatMap((g) =>
        (ordersByGroup.get(g.id) ?? []).map((o) => ({
          id: o.id,
          groupId: g.id,
          orderedAt: koreaTime(g.ordered_at),
          status: o.status,
          sellerName: shopName.get(o.seller_id) ?? '-',
          itemsLabel: (o.order_items ?? []).map((i) => `${i.product_name} ×${i.qty}`).join(', ') || '-',
          amount: g.total_amount,
        })),
      )
      const paidGroups = myGroups.filter((g) => (ordersByGroup.get(g.id) ?? []).some((o) => PAID.has(o.status)))
      // 동의 이력은 늦은 것이 앞이라 종류마다 처음 것이 지금 상태입니다.
      const latestConsents = new Map()
      for (const c of consents) if (c.user_id === p.id && !latestConsents.has(c.kind)) latestConsents.set(c.kind, c)

      return {
        id: p.id,
        name: p.name || (p.status === 'withdrawn' ? '탈퇴한 회원' : '(이름 없음)'),
        email: p.status === 'withdrawn' ? '-' : (auth?.email ?? '-'),
        phone: p.phone ?? '-',
        username: p.username,
        status: p.status,
        roles: roleMap.get(p.id) ?? [],
        provider: auth?.app_metadata?.provider ?? null,
        joinedAt: koreaDate(p.created_at),
        lastSignInAt: koreaTime(auth?.last_sign_in_at),
        emailConfirmed: Boolean(auth?.email_confirmed_at),
        marketingOptIn: marketing.get(p.id) ?? false,
        consents: [...latestConsents.values()].map((c) => ({
          kind: c.kind,
          version: c.version,
          agreed: c.agreed,
          agreedAt: koreaTime(c.agreed_at),
        })),
        orderCount: paidGroups.length,
        totalSpent: paidGroups.reduce((sum, g) => sum + g.total_amount, 0),
        lastOrderAt: koreaDate(myGroups[0]?.ordered_at),
        orders: myOrders.slice(0, 20),
        inquiries: inquiries
          .filter((q) => q.buyer_id === p.id)
          .map((q) => ({
            id: q.id,
            title: q.title,
            status: q.status,
            scope: q.scope,
            category: q.category ?? (q.scope === 'site' ? '1:1 문의' : '상품 문의'),
            sellerName: q.seller_id ? (shopName.get(q.seller_id) ?? '판매자') : null,
            createdAt: koreaTime(q.created_at),
          })),
      }
    })
}
