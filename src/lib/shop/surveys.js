import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 회원 설문 참여(surveys · survey_options · survey_responses, 0007).
// 관리자가 켠 설문(active)만 보이고, 로그인한 회원이 설문마다 한 번만 답합니다.
// 여러 개 고르는 설문은 고른 선택지마다 응답 한 줄을 남깁니다. (관리자 화면이 선택지별로 셉니다)

const fail = (error, status = 400) => ({ error, status })

async function answeredIds(userId, surveyIds) {
  if (!surveyIds.length) return new Set()
  const rows = must(
    await db().from('survey_responses').select('survey_id').eq('user_id', userId).in('survey_id', surveyIds),
  )
  return new Set(rows.map((r) => r.survey_id))
}

/** 이 회원이 아직 답하지 않은 진행 중 설문. [{ id, question, type, options: [{ id, label }] }] */
export async function listOpenSurveys(userId) {
  const surveys = must(await db().from('surveys').select('id, question, type').eq('active', true).order('question'))
  if (!surveys.length) return []
  const ids = surveys.map((s) => s.id)
  const [options, answered] = await Promise.all([
    db().from('survey_options').select('id, survey_id, label').in('survey_id', ids).order('sort_order').then(must),
    answeredIds(userId, ids),
  ])
  return surveys
    .filter((s) => !answered.has(s.id))
    .map((s) => ({
      id: s.id,
      question: s.question,
      type: s.type,
      options: options.filter((o) => o.survey_id === s.id).map((o) => ({ id: o.id, label: o.label })),
    }))
    .filter((s) => s.options.length >= 2)
}

/**
 * 설문에 답합니다. 한 개 고르는 설문은 선택지 하나, 여러 개 고르는 설문은 하나 이상입니다.
 * @returns {Promise<{error: string, status: number} | {ok: true}>}
 */
export async function answerSurvey(userId, surveyId, optionIds) {
  if (typeof surveyId !== 'string' || !surveyId) return fail('설문을 찾을 수 없어요.', 404)
  const picked = [...new Set(Array.isArray(optionIds) ? optionIds.filter((v) => typeof v === 'string') : [])]
  if (!picked.length) return fail('답을 골라 주세요.')

  const survey = must(await db().from('surveys').select('id, type, active').eq('id', surveyId).maybeSingle())
  if (!survey) return fail('설문을 찾을 수 없어요.', 404)
  if (!survey.active) return fail('끝난 설문이에요.', 409)
  if (survey.type === 'single' && picked.length !== 1) return fail('하나만 골라 주세요.')

  const options = must(await db().from('survey_options').select('id').eq('survey_id', surveyId))
  const valid = new Set(options.map((o) => o.id))
  if (!picked.every((id) => valid.has(id))) return fail('설문에 없는 선택지예요.')

  if ((await answeredIds(userId, [surveyId])).size) return fail('이미 답한 설문이에요.', 409)

  must(
    await db()
      .from('survey_responses')
      .insert(picked.map((optionId) => ({ survey_id: surveyId, option_id: optionId, user_id: userId }))),
  )
  return { ok: true }
}
