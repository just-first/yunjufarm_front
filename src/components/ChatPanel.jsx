'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { allProducts } from '@/data/products.js'
import { farmers } from '@/data/farmers.js'
import { LettuceIcon } from '@/components/Icons.jsx'
import { askAI, sendFeedback } from '@/lib/ai/client.js'

const QUICK = ['제철 상품 추천', '오늘 뭐 해먹지?', '배송 안내', '교환·환불', '고객센터 연결', '윤주는 어떤 회사?']

const GREETING = '안녕하세요! 윤주 상추봇이에요.\n상품, 배송, 교환·환불 등 궁금한 것을 물어보세요.'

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

function labelOf(path) {
  const [, section, id] = path.split('/')
  if (section === 'products' && id) {
    const product = allProducts.find((p) => p.id === id)
    return product ? `${product.name} 보러 가기` : '상품 보러 가기'
  }
  if (section === 'people' && id) {
    const farmer = farmers.find((f) => String(f.id) === id)
    return farmer ? `${farmer.name} 보러 가기` : '생산자 보러 가기'
  }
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
  const endRef = useRef(null)
  const abortRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, typing])

  // 창을 닫으면 답변 받던 것을 끊어 크레딧을 아낍니다.
  useEffect(() => () => abortRef.current?.abort(), [])

  const updateLast = (patch) =>
    setMessages((m) => [...m.slice(0, -1), { ...m.at(-1), ...patch }])

  const send = async (text) => {
    const value = text.trim()
    if (!value || busy) return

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
      // 서버가 보내는 오류 문구에는 고객센터 번호가 들어 있어 그대로 보여줍니다.
      const text = error.message || '죄송해요, 지금 답변을 드리기 어려워요.'
      if (started) updateLast({ text })
      else setMessages((m) => [...m, { from: 'bot', text }])
    } finally {
      setTyping(false)
      setBusy(false)
    }
  }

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
          <div ref={endRef} />
        </div>

        <div className="chat__quick">
          {QUICK.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>

        <form
          className="chat__input"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="메시지를 입력하세요 (예: 감자 가격)" aria-label="메시지" />
          <button type="submit" className="btn btn--primary" disabled={!input.trim() || busy}>
            전송
          </button>
        </form>
      </div>
    </div>
  )
}

function Bubble({ message, canRate, onUnhelpful }) {
  if (message.from === 'me') return <div className="bubble bubble--me">{message.text}</div>

  const { body, links } = splitLinks(message.text)
  return (
    <div className="bubble bubble--bot">
      {body}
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
