'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { HeadsetIcon, LettuceIcon } from './Icons.jsx'

export default function FloatingButtons() {
  const pathname = usePathname()

  return (
    <div className="floating">
      <Link
        href="/support"
        className={`fab fab--support ${pathname === '/support' ? 'is-current' : ''}`}
        aria-label="고객센터"
      >
        <HeadsetIcon />
        <span className="fab__tip">고객센터</span>
      </Link>
      <Link
        href="/chatbot"
        className={`fab fab--chat ${pathname === '/chatbot' ? 'is-current' : ''}`}
        aria-label="챗봇 상담"
      >
        <LettuceIcon />
        <span className="fab__tip">챗봇 상담</span>
      </Link>
    </div>
  )
}
