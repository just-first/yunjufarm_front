// 마이그레이션이 아직 적용되지 않아 칸이 없을 때의 오류인지 (PostgREST: PGRST204, Postgres: 42703)
export const isMissingColumn = (error) =>
  Boolean(error) && (error.code === '42703' || error.code === 'PGRST204' || /column .* does not exist|Could not find the '.*' column/i.test(error.message ?? ''))

export const MIGRATION_NEEDED = 'DB 업데이트가 필요해요. (supabase/migrations/0034_claims_traffic.sql 적용)'
