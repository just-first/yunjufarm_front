import { Link, useLocation } from 'react-router-dom'
import { HeadsetIcon, LettuceIcon } from './Icons.jsx'

export default function FloatingButtons() {
  const { pathname } = useLocation()

  return (
    <div className="floating">
      <Link
        to="/support"
        className={`fab fab--support ${pathname === '/support' ? 'is-current' : ''}`}
        aria-label="고객센터"
      >
        <HeadsetIcon />
        <span className="fab__tip">고객센터</span>
      </Link>
      <Link
        to="/chatbot"
        className={`fab fab--chat ${pathname === '/chatbot' ? 'is-current' : ''}`}
        aria-label="챗봇 상담"
      >
        <LettuceIcon />
        <span className="fab__tip">챗봇 상담</span>
      </Link>
    </div>
  )
}
