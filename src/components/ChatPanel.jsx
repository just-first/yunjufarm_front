'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { company } from '@/data/company.js'
import { formatPrice } from '@/data/products.js'
import { QUESTIONS, RECOMMEND_START, fromSellerProduct, recommend } from '@/data/recommend.js'
import { LettuceIcon } from '@/components/Icons.jsx'
import { askAI, sendFeedback } from '@/lib/ai/client.js'
import RecipeDialog from '@/app/products/[id]/RecipeDialog.jsx'
import CartAddButton from '@/components/CartAddButton.jsx'
import { useSpeechInput } from '@/components/useSpeechInput.js'

// 빠른 버튼은 관리자 → 챗봇 관리 → 빠른 버튼에서 정합니다(/api/chatbot/quick-buttons).
// 등록한 버튼이 없거나 못 불러오면 아래 기본 버튼을 씁니다. 맞춤 상품 추천 버튼은 늘 맨 앞에 둡니다.
const toButton = (text) => ({ label: text, message: text })
const RECOMMEND_BUTTON = toButton(RECOMMEND_START)
const DEFAULT_QUICK = ['오늘 뭐 해먹지?', '배송 안내', '교환·환불', '고객센터 연결', '윤주는 어떤 회사?'].map(toButton)

const QUIZ_STOP = '그만하기'

// 레시피를 묻는 질문. 이런 질문은 AI 대신 저장된 레시피를 요리 버튼으로 보여 주고(/api/chatbot/recipes),
// 버튼을 누르면 상품 상세와 같은 레시피 창을 엽니다. 저장된 레시피가 없으면 평소처럼 AI가 답합니다.
const RECIPE_QUESTION = /레시피|요리|해\s*먹|만들어\s*먹|조리법|요리법|먹는\s*법|뭐\s*먹/

const questionText = (step) => `(${step + 1}/${QUESTIONS.length}) ${QUESTIONS[step].text}`

const GREETING = '안녕하세요! 윤주 상추봇이에요.\n상품, 배송, 교환·환불 등 궁금한 것을 물어보세요.'

const CONTACT_FALLBACK = `죄송해요, 지금 답변을 드리기 어려워요. 고객센터(${company.phone})로 전화 주시거나 1:1 문의 게시판(/support)에 남겨 주세요.`

// 상추봇은 답변 끝에 /products/perilla 같은 사이트 경로를 붙입니다(src/lib/ai/support/prompt.js 원칙 2).
// 글 속 경로는 누를 수 없으니 본문에서 떼어 내고, 이름을 붙인 링크 버튼으로 보여줍니다.
const PATH = /\/(?:products|people|support|mypage|cart|about|orders)(?:\/[\w-]+)?/g

const PAGE_LABELS = {
  '/products': '전체 상품 보기',
  '/people': '함께하는 사람들',
  '/support': '1:1 문의 남기기',
  '/mypage': '마이페이지',
  '/cart': '장바구니',
  '/about': '기업 소개 보기',
  '/orders': '주문 내역',
}

// 답변 속 /products/{slug} 링크에 붙일 상품 이름. 채팅창을 열 때 /api/products(DB)에서 받아 채웁니다.
const productNames = new Map()

function labelOf(path) {
  const [, section, id] = path.split('/')
  if (section === 'products' && id) {
    const name = productNames.get(id)
    return name ? `${name} 보러 가기` : '상품 보러 가기'
  }
  if (section === 'people' && id) return '생산자 보러 가기'
  return PAGE_LABELS[path] ?? '바로 가기'
}

function splitLinks(text) {
  const paths = [...new Set(text.match(PATH) ?? [])]
  const body = text
    .replace(PATH, '')
    // 경로를 떼고 남은 괄호·쉼표·빈 줄을 정리합니다.
    .replace(/\(\s*\)|（\s*）/g, '')
    .replace(/[ \t]+([.,])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { body, links: paths.map((to) => ({ to, label: labelOf(to) })) }
}

export default function ChatPanel({ onClose }) {
  // 봇 메시지: { from: 'bot', text, messageId?, feedback?: 'sent' }
  const [messages, setMessages] = useState([{ from: 'bot', text: GREETING }])
  const [input, setInput] = useState('')
  // typing: 첫 글자가 오기 전 "입력 중" 점 표시 / busy: 답변이 끝날 때까지 (전송 막기용)
  const [typing, setTyping] = useState(false)
  const [busy, setBusy] = useState(false)
  // 맞춤 상품 추천 진행 중이면 { step, answers }, 아니면 null. AI 없이 버튼으로만 진행합니다.
  const [quiz, setQuiz] = useState(null)
  const [quick, setQuick] = useState(DEFAULT_QUICK)
  // 요리 버튼을 눌러 연 레시피 { slug, title, productName }
  const [openRecipe, setOpenRecipe] = useState(null)
  const endRef = useRef(null)
  const abortRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, typing])

  // 창을 닫으면 답변 받던 것을 끊어 크레딧을 아낍니다.
  useEffect(() => () => abortRef.current?.abort(), [])

  const updateLast = (patch) =>
    setMessages((m) => [...m.slice(0, -1), { ...m.at(-1), ...patch }])

  const say = (...added) => setMessages((m) => [...m, ...added])

  // 생산자 센터에서 올린 판매 중 상품도 추천에 넣습니다. 질문에 답하는 동안 받아 두고,
  // 추천 후보는 판매 중인 DB 상품뿐입니다. 채팅창을 열 때 한 번 받아 둡니다.
  const sellerRef = useRef([])
  useEffect(() => {
    fetch('/api/products')
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then(({ products }) => {
        sellerRef.current = products.map(fromSellerProduct).filter(Boolean)
        for (const p of products) productNames.set(p.slug, p.name)
      })
      .catch(() => {})
    fetch('/api/chatbot/quick-buttons')
      .then((res) => (res.ok ? res.json() : { buttons: [] }))
      .then(({ buttons }) => {
        const list = (buttons ?? []).filter((b) => b.message !== RECOMMEND_START)
        if (list.length) setQuick(list.map(({ label, message }) => ({ label, message })))
      })
      .catch(() => {})
  }, [])

  const startQuiz = () => {
    setQuiz({ step: 0, answers: {} })
    say(
      { from: 'me', text: RECOMMEND_START },
      { from: 'bot', text: `${QUESTIONS.length}가지만 여쭤볼게요. 아래 버튼으로 골라 주세요!\n\n${questionText(0)}` },
    )
  }

  const answerQuiz = (option) => {
    const { step, answers } = quiz
    const next = { ...answers, [QUESTIONS[step].id]: option.value }
    if (step + 1 < QUESTIONS.length) {
      setQuiz({ step: step + 1, answers: next })
      say({ from: 'me', text: option.label }, { from: 'bot', text: questionText(step + 1) })
      return
    }
    setQuiz(null)
    const { products, exact } = recommend(next, { products: sellerRef.current })
    say(
      { from: 'me', text: option.label },
      {
        from: 'bot',
        text: !products.length
          ? '아직 추천할 수 있는 판매 중인 상품이 없어요. 상품이 올라오면 다시 찾아 드릴게요.'
          : exact
            ? '고르신 조건에 맞춰 이런 상품을 추천해요!'
            : '조건에 딱 맞는 상품이 없어서, 가장 가까운 상품을 골랐어요.',
        products,
      },
    )
  }

  const stopQuiz = () => {
    setQuiz(null)
    say({ from: 'me', text: QUIZ_STOP }, { from: 'bot', text: '추천을 멈췄어요. 궁금한 게 있으면 편하게 물어보세요.' })
  }

  // 저장된 레시피를 요리 버튼으로 답합니다. 보여 줄 레시피가 없거나 실패하면 false를 돌려 AI에게 넘깁니다.
  const answerRecipes = async (value) => {
    setMessages((m) => [...m, { from: 'me', text: value }])
    setInput('')
    setTyping(true)
    setBusy(true)
    try {
      const res = await fetch(`/api/chatbot/recipes?${new URLSearchParams({ q: value })}`)
      const { matched = [], missing = [], items = [], products = [] } = res.ok ? await res.json() : {}
      // 판매하지 않는 재료를 물었으면 다른 상품 레시피를 대신 보여 주지 않고 그렇다고 알려 줍니다.
      if (missing.length) {
        say({
          from: 'bot',
          text: `죄송해요, 지금은 ${missing.join(', ')}을(를) 판매하지 않아서 레시피를 보여 드릴 수 없어요.\n판매 중인 상품으로 만들 수 있는 요리가 궁금하면 '오늘 뭐 해먹지?'라고 물어봐 주세요.`,
        })
        return true
      }
      if (!items.length) {
        // AI 답변 흐름이 질문을 다시 넣으므로 방금 넣은 질문은 뺍니다.
        setMessages((m) => m.slice(0, -1))
        return false
      }
      const text = matched.length
        ? `${matched.join(', ')}(으)로 만들 수 있는 요리예요.\n요리를 누르면 재료와 만드는 법을 볼 수 있고, 아래에서 재료를 바로 담을 수 있어요.`
        : '지금 판매 중인 상품으로 만들 수 있는 요리예요.\n요리를 누르면 재료와 만드는 법을 볼 수 있고, 아래에서 재료를 바로 담을 수 있어요.'
      // ingredients: 요리 재료 상품. '재료 바로 담기' 줄과 레시피 창의 담기 버튼에 씁니다.
      say({ from: 'bot', text, recipes: items, ingredients: products })
      return true
    } catch {
      setMessages((m) => m.slice(0, -1))
      return false
    } finally {
      setTyping(false)
      setBusy(false)
    }
  }

  const send = async (text) => {
    const value = text.trim()
    if (!value || busy) return
    if (value === RECOMMEND_START) {
      setInput('')
      startQuiz()
      return
    }
    // 추천 중에 직접 입력하면 추천을 멈추고 그 질문에 답합니다.
    setQuiz(null)

    if (RECIPE_QUESTION.test(value) && (await answerRecipes(value))) return

    // 첫 인사는 화면용이라 빼고, 이전 대화를 함께 보내 "그건 얼마예요?" 같은 질문도 알아듣게 합니다.
    const history = messages
      .slice(1)
      .filter((m) => m.text)
      .map((m) => ({ role: m.from === 'me' ? 'user' : 'assistant', content: m.text }))

    setMessages((m) => [...m, { from: 'me', text: value }])
    setInput('')
    setTyping(true)
    setBusy(true)

    const controller = new AbortController()
    abortRef.current = controller
    let started = false
    try {
      await askAI([...history, { role: 'user', content: value }], {
        signal: controller.signal,
        onMeta: ({ messageId }) => {
          started = true
          setTyping(false)
          setMessages((m) => [...m, { from: 'bot', text: '', messageId }])
        },
        onToken: (_piece, sofar) => updateLast({ text: sofar }),
      })
    } catch (error) {
      if (controller.signal.aborted) return
      // 서버가 보내는 오류 문구에는 고객센터 번호와 문의 게시판이 들어 있어 그대로 보여줍니다.
      // 서버에 닿지도 못했을 때(네트워크 끊김 등)도 문의할 곳은 알려 줍니다.
      const text = error.message || CONTACT_FALLBACK
      if (started) updateLast({ text })
      else setMessages((m) => [...m, { from: 'bot', text }])
    } finally {
      setTyping(false)
      setBusy(false)
    }
  }

  // 음성 입력: 말하는 동안 입력칸을 채우고, 말을 마치면 그 글로 바로 질문합니다.
  const voice = useSpeechInput({ onText: setInput, onDone: (text) => send(text) })

  const unhelpful = async (index) => {
    const message = messages[index]
    setMessages((m) => m.map((x, i) => (i === index ? { ...x, feedback: 'sent' } : x)))
    await sendFeedback(message.messageId).catch(() => {})
  }

  return (
    <div className="chat-pop" role="dialog" aria-label="상추봇 상담">
      <div className="chat">
        <header className="chat__head">
          <span className="chat__avatar">
            <LettuceIcon />
          </span>
          <div>
            {/* 떠 있는 창이라 페이지 제목과 겹치지 않도록 h1 대신 일반 텍스트를 씁니다. */}
            <p className="chat__title">상추봇</p>
            <p>윤주 상추봇 상담</p>
          </div>
          <button type="button" className="chat__close" onClick={onClose} aria-label="상추봇 닫기">
            ✕
          </button>
        </header>

        <div className="chat__body" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`bubble-row bubble-row--${m.from}`}>
              {m.from === 'bot' && (
                <span className="bubble-row__avatar">
                  <LettuceIcon />
                </span>
              )}
              <Bubble
                message={m}
                // 답변이 다 들어온 뒤에만 "도움 안 됨"을 보여줍니다.
                canRate={Boolean(m.messageId) && !(busy && i === messages.length - 1)}
                onUnhelpful={() => unhelpful(i)}
                onRecipe={setOpenRecipe}
              />
            </div>
          ))}
          {typing && (
            <div className="bubble-row bubble-row--bot">
              <span className="bubble-row__avatar">
                <LettuceIcon />
              </span>
              <div className="bubble bubble--bot bubble--typing" aria-label="입력 중">
                <i /><i /><i />
              </div>
            </div>
          )}
          {quiz && (
            <div className="chat__choices" role="group" aria-label={QUESTIONS[quiz.step].text}>
              {QUESTIONS[quiz.step].options.map((o) => (
                <button key={o.value} type="button" className="chat__choice" onClick={() => answerQuiz(o)}>
                  {o.label}
                </button>
              ))}
              <button type="button" className="chat__choice chat__choice--stop" onClick={stopQuiz}>
                {QUIZ_STOP}
              </button>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* 추천 중에는 답 버튼을 질문 바로 아래에 보여주므로 빠른 버튼은 숨깁니다. */}
        {!quiz && (
          <div className="chat__quick">
            {[RECOMMEND_BUTTON, ...quick].map((q) => (
              <button key={q.label} type="button" className="chip" disabled={busy} onClick={() => send(q.message)}>
                {q.label}
              </button>
            ))}
          </div>
        )}

        {(voice.listening || voice.error) && (
          <p className={`chat__voice ${voice.error ? 'is-error' : ''}`} role={voice.error ? 'alert' : 'status'}>
            {voice.error || '듣고 있어요. 말씀을 마치면 글자로 바꿔 바로 보내 드려요.'}
          </p>
        )}

        <form
          className="chat__input"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <input
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              voice.clearError()
            }}
            placeholder={voice.supported ? '글자로 쓰거나 말하기를 눌러 주세요' : '메시지를 입력하세요 (예: 감자 가격)'}
            aria-label="메시지"
          />
          {/* 음성 입력: 지원하는 브라우저에서만 보입니다. 말을 마치면 글자로 바꿔 바로 보냅니다. (useSpeechInput.js) */}
          {voice.supported && (
            <button
              type="button"
              className={`chat__mic ${voice.listening ? 'is-on' : ''}`}
              aria-pressed={voice.listening}
              aria-label={voice.listening ? '말하기 끝내기' : '말로 질문하기'}
              disabled={busy && !voice.listening}
              onClick={voice.listening ? voice.stop : voice.start}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              <span>{voice.listening ? '끝내기' : '말하기'}</span>
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={!input.trim() || busy || voice.listening}>
            전송
          </button>
        </form>
      </div>
      {openRecipe && (
        <RecipeDialog
          slug={openRecipe.slug}
          title={openRecipe.title}
          productName={openRecipe.productName}
          product={openRecipe.product}
          onClose={() => setOpenRecipe(null)}
        />
      )}
    </div>
  )
}

function Bubble({ message, canRate, onUnhelpful, onRecipe }) {
  if (message.from === 'me') return <div className="bubble bubble--me">{message.text}</div>

  const { body, links } = splitLinks(message.text)
  return (
    <div className="bubble bubble--bot">
      {body}
      {message.recipes?.length > 0 && (
        <div className="bubble__recipes">
          {message.recipes.map((r) => (
            <button
              key={`${r.slug}-${r.title}`}
              type="button"
              className="bubble__recipe"
              onClick={() =>
                onRecipe({
                  slug: r.slug,
                  title: r.title,
                  productName: r.productName,
                  product: message.ingredients?.find((p) => p.id === r.slug),
                })
              }
            >
              <strong>{r.title}</strong>
              <small>{[r.productName, r.minutes && `약 ${r.minutes}분`, r.difficulty].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
        </div>
      )}
      {message.ingredients?.length > 0 && (
        <div className="bubble__cart">
          <p className="bubble__cart-title">재료 바로 담기</p>
          <ul>
            {message.ingredients.map((p) => (
              <li key={p.id}>
                {p.image && <img src={p.image} alt="" />}
                <span className="bubble__cart-name">
                  <strong>{p.name}</strong>
                  <small>
                    {formatPrice(p.price)} / {p.unit}
                    {p.options?.length > 1 && ' · 단위 선택'}
                  </small>
                </span>
                <CartAddButton product={p} />
              </li>
            ))}
          </ul>
          <Link href="/cart" className="bubble__link">
            장바구니 보기 →
          </Link>
        </div>
      )}
      {message.products?.length > 0 && (
        <div className="bubble__links">
          {message.products.map((p) => (
            <Link key={p.id} href={p.href ?? `/products/${p.id}`} className="bubble__link">
              {p.name} · {formatPrice(p.price)} →
            </Link>
          ))}
        </div>
      )}
      {links.length > 0 && (
        <div className="bubble__links">
          {links.map((l) => (
            <Link key={l.to} href={l.to} className="bubble__link">
              {l.label} →
            </Link>
          ))}
        </div>
      )}
      {canRate && (
        <div className="bubble__feedback">
          {message.feedback === 'sent' ? (
            <span>알려 주셔서 고마워요. 담당자가 확인해서 답변을 보완할게요.</span>
          ) : (
            <button type="button" onClick={onUnhelpful}>
              도움이 안 됐어요
            </button>
          )}
        </div>
      )}
    </div>
  )
}
