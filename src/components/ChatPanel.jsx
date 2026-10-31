'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { company } from '@/data/company.js'
import { formatPrice, products } from '@/data/products.js'
import { recipesOf } from '@/data/recipes.js'
import { currentMonth, isInSeason } from '@/data/season.js'
import { LettuceIcon } from '@/components/Icons.jsx'

const QUICK = ['제철 상품 추천', '오늘 뭐 해먹지?', '배송 안내', '교환·환불', '고객센터 연결', '윤주는 어떤 회사?']

// 서버 연동 전까지 키워드 기반으로 응답합니다.
function reply(text) {
  const t = text.replace(/\s/g, '')

  // '배'처럼 한 글자 이름은 '배송' 등과 겹치므로 두 글자 이상일 때만 짧은 이름으로 찾습니다.
  const product = products.find((p) => {
    const short = p.name.split(' ').pop()
    return t.includes(p.name.replace(/\s/g, '')) || (short.length > 1 && t.includes(short))
  })

  if (/레시피|요리|해먹|먹는법|먹을까|반찬|메뉴/.test(t)) {
    if (product) {
      const dishes = recipesOf(product)
      if (dishes.length > 0) {
        return {
          text: `${product.name}(으)로는 ${dishes.join(', ')}을(를) 만들어 보세요! 자세한 레시피는 상품 상세에서 곧 볼 수 있어요.`,
          link: { to: `/products/${product.id}`, label: `${product.name} 보러 가기` },
        }
      }
    }
    const month = currentMonth()
    const picks = products.filter((p) => isInSeason(p, month) && recipesOf(p).length > 0).slice(0, 3)
    return {
      text: `${month}월 제철 재료로 이런 요리는 어때요? ${picks.map((p) => `${p.name} → ${recipesOf(p).join('·')}`).join(' / ')}. 재료 이름과 함께 물어보시면 더 알려드릴게요!`,
      link: { to: '/#season', label: '이달의 제철상품 보기' },
    }
  }

  if (product) {
    return {
      text: `${product.name}은(는) ${product.origin}에서 왔어요. ${product.summary}! ${product.unit} 기준 ${formatPrice(product.price)}입니다.`,
      link: { to: `/products/${product.id}`, label: `${product.name} 상세 보기` },
    }
  }
  if (/추천|제철|뭐|인기/.test(t)) {
    const picks = products.slice(4, 7)
    return {
      text: `요즘은 ${picks.map((p) => p.name).join(', ')}이(가) 인기가 많아요. 궁금한 상품 이름을 말씀해 주세요!`,
      link: { to: '/products', label: '전체 상품 보기' },
    }
  }
  if (/배송|언제|도착/.test(t)) {
    return { text: '산지에서 수확·선별 후 바로 발송해요. 보통 결제 완료 후 2~3일 이내 받아보실 수 있습니다.' }
  }
  if (/교환|환불|반품|불량|상했/.test(t)) {
    return {
      text: '상품 수령 후 24시간 이내에 사진과 함께 문의를 남겨주시면 확인 후 교환·환불을 도와드려요.',
      link: { to: '/support', label: '1:1 문의 남기기' },
    }
  }
  if (/고객센터|상담|전화|연결|사람/.test(t)) {
    return {
      text: `상담원과 이야기하고 싶으시면 고객센터 ${company.phone}로 연락 주세요. 상담 시간은 ${company.hours.weekday}(${company.hours.lunch})이고, ${company.hours.closed}입니다.`,
      link: { to: '/support', label: '고객센터 게시판' },
    }
  }
  if (/회사|윤주|소개|어떤/.test(t)) {
    return {
      text: '윤주는 천안 지역 생산자가 직접 올린 로컬푸드를 소비자와 이어 주는 로컬마켓을 운영해요. 성환 배즙·과일 농축액 같은 가공품도 직접 만들고 있답니다.',
      link: { to: '/about', label: '기업 소개 보기' },
    }
  }
  if (/농부|농가|사람/.test(t)) {
    return { text: '윤주 로컬마켓에 상품을 올리는 천안 지역 생산자들을 소개해 드릴게요!', link: { to: '/people', label: '함께하는 사람들' } }
  }
  if (/안녕|하이|hello/i.test(t)) {
    return { text: '안녕하세요! 상추봇이에요. 무엇을 도와드릴까요?' }
  }
  return { text: '죄송해요, 아직 배우는 중이라 잘 모르겠어요. 아래 버튼을 눌러보시거나 고객센터에 문의해 주세요.' }
}

export default function ChatPanel({ onClose }) {
  const [messages, setMessages] = useState([
    { from: 'bot', text: '안녕하세요! 윤주 상추봇이에요.\n상품, 배송, 교환·환불 등 궁금한 것을 물어보세요.' },
  ])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, typing])

  const send = (text) => {
    const value = text.trim()
    if (!value || typing) return
    setMessages((m) => [...m, { from: 'me', text: value }])
    setInput('')
    setTyping(true)
    setTimeout(() => {
      setMessages((m) => [...m, { from: 'bot', ...reply(value) }])
      setTyping(false)
    }, 600)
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
              <div className={`bubble bubble--${m.from}`}>
                {m.text}
                {m.link && (
                  <Link href={m.link.to} className="bubble__link">
                    {m.link.label} →
                  </Link>
                )}
              </div>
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
          <button type="submit" className="btn btn--primary" disabled={!input.trim() || typing}>
            전송
          </button>
        </form>
      </div>
    </div>
  )
}
