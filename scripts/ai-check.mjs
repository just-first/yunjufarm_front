// OpenRouter 설정이 제대로 됐는지 터미널에서 확인합니다.
// 사용법: npm run ai:check [모델별칭] [질문]
//   npm run ai:check                     → fast 모델로 기본 질문
//   npm run ai:check -- smart "배 보관법"  → 모델과 질문 지정
//   npm run ai:check -- --list           → 쓸 수 있는 모델 목록만 보기
//
// 한 번에 받기와 한 글자씩 받기를 둘 다 시험합니다.
// 개발 서버를 띄우지 않고 OpenRouter를 직접 부르므로, 키·모델 문제인지
// 앱 코드 문제인지 가려낼 때 먼저 이걸 돌려보세요.
import {
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_MODEL,
  EMBEDDING_MODELS,
  MODELS,
  resolveEmbeddingModel,
  resolveModel,
} from '../src/lib/ai/models.js'
import { cosineSimilarity } from '../src/lib/ai/vector.js'

const API_URL = 'https://openrouter.ai/api/v1/chat/completions'
const EMBED_URL = 'https://openrouter.ai/api/v1/embeddings'

const args = process.argv.slice(2)

if (args.includes('--list')) {
  console.log('대화 모델 별칭:\n')
  for (const [name, m] of Object.entries(MODELS)) {
    const mark = name === DEFAULT_MODEL ? ' (기본값)' : ''
    console.log(`  ${name}${mark}`)
    console.log(`    ${m.id}  ${m.price}`)
    console.log(`    ${m.note}`)
    console.log(`    대체: ${m.fallbacks.join(', ')}\n`)
  }
  console.log('임베딩(벡터) 모델 별칭:\n')
  for (const [name, m] of Object.entries(EMBEDDING_MODELS)) {
    const mark = name === DEFAULT_EMBEDDING_MODEL ? ' (기본값)' : ''
    console.log(`  ${name}${mark}`)
    console.log(`    ${m.id}  ${m.price}  ${m.dimensions ? `${m.dimensions}차원` : '모델 기본 차원'}`)
    console.log(`    ${m.note}\n`)
  }
  process.exit(0)
}

const [alias = DEFAULT_MODEL, question = '배를 오래 보관하는 방법을 두 문장으로 알려줘.'] = args

const key = process.env.OPENROUTER_API_KEY
if (!key) {
  console.error('OPENROUTER_API_KEY가 없습니다.')
  console.error('.env.local에 키를 넣었는지 확인하세요. (.env.example 참고)')
  process.exit(1)
}

const { model, models } = resolveModel(alias)
if (!MODELS[alias]) {
  console.log(`'${alias}'는 등록된 별칭이 아니라 모델 ID로 보고 그대로 씁니다.`)
}
console.log(`모델: ${model}`)
console.log(`대체: ${models.slice(1).join(', ') || '없음'}`)
console.log(`질문: ${question}\n`)

async function call(stream) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      // 헤더에는 한글을 넣을 수 없습니다 (src/lib/ai/openrouter.js 참고)
      'X-Title': /^[\x20-\x7e]+$/.test(process.env.OPENROUTER_SITE_NAME ?? '') ? process.env.OPENROUTER_SITE_NAME : 'Yunju Farm',
    },
    body: JSON.stringify({
      model,
      ...(models.length > 1 && { models }),
      messages: [{ role: 'user', content: question }],
      ...(stream && { stream: true }),
    }),
  })
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`)
  return res
}

try {
  console.log('[1] 한 번에 받기')
  const started = Date.now()
  const data = await (await call(false)).json()
  console.log(`  응답(${Date.now() - started}ms, 실제 모델: ${data.model}):`)
  console.log(`  ${data.choices?.[0]?.message?.content?.trim()}\n`)

  console.log('[2] 한 글자씩 받기')
  process.stdout.write('  ')
  const res = await call(true)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let chunks = 0

  outer: while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const t = line.trim()
      if (!t.startsWith('data:')) continue
      const payload = t.slice(5).trim()
      if (payload === '[DONE]') break outer
      try {
        const piece = JSON.parse(payload).choices?.[0]?.delta?.content
        if (piece) {
          process.stdout.write(piece)
          chunks += 1
        }
      } catch {
        // 깨진 줄은 건너뜁니다.
      }
    }
  }
  console.log(`\n  (조각 ${chunks}개로 나뉘어 도착)\n`)

  console.log('[3] 임베딩(벡터)')
  const { model: embedModel, dimensions } = resolveEmbeddingModel()
  const samples = ['배는 신문지에 싸서 냉장 보관하세요.', '배 보관 방법 알려줘', '로그인 버튼이 안 눌려요']
  const embedRes = await fetch(EMBED_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: embedModel,
      input: samples,
      ...(dimensions > 0 && { dimensions }),
      encoding_format: 'float',
    }),
  })
  if (!embedRes.ok) throw new Error(`임베딩 ${embedRes.status} ${(await embedRes.text()).slice(0, 300)}`)
  const embedData = await embedRes.json()
  const vectors = [...embedData.data].sort((a, b) => a.index - b.index).map((d) => d.embedding)

  console.log(`  모델: ${embedModel}, ${vectors[0].length}차원`)
  // 뜻이 비슷한 쌍의 점수가 더 높아야 검색이 제대로 동작합니다.
  const related = cosineSimilarity(vectors[0], vectors[1])
  const unrelated = cosineSimilarity(vectors[0], vectors[2])
  console.log(`  "배 보관" ↔ "배 보관 질문"  : ${related.toFixed(3)}`)
  console.log(`  "배 보관" ↔ "로그인 오류"   : ${unrelated.toFixed(3)}`)
  if (related <= unrelated) {
    console.log('  ⚠ 관련 있는 쪽 점수가 더 높아야 합니다. 모델 설정을 확인하세요.')
  } else {
    console.log('  관련 있는 쪽이 더 높습니다. 정상.\n')
  }

  console.log('대화·스트리밍·임베딩 모두 정상입니다.')
} catch (error) {
  console.error('\n실패:', error.message)
  console.error('\n확인할 것:')
  console.error('  - OPENROUTER_API_KEY가 유효한지 (401이면 키 문제)')
  console.error('  - 크레딧이 남아 있는지 (402)')
  console.error('  - 무료 모델 요청 제한에 걸렸는지 (429) → npm run ai:check -- fast')
  process.exit(1)
}
