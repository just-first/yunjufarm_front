import Link from 'next/link'
import { company } from '../data/company.js'
import { LeafMark } from './Icons.jsx'

const YEAR = new Date().getFullYear()

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <Link href="/" className="logo footer__logo">
            <LeafMark className="logo__mark" />
            <span className="logo__text">
              <strong>윤주 로컬마켓</strong>
              <small>{company.name}</small>
            </span>
          </Link>
          <p>천안 생산자가 직접 올리고 보내는 로컬푸드 마켓</p>
          <p className="footer__cs">
            고객센터 <a href={`tel:${company.phone}`}>{company.phone}</a>
            <small>
              {company.hours.weekday} · {company.hours.closed}
            </small>
          </p>
        </div>
        <dl className="footer__info">
          <div><dt>상호</dt><dd>{company.name}</dd></div>
          <div><dt>대표</dt><dd>{company.ceo}</dd></div>
          <div><dt>주소</dt><dd>{company.address}</dd></div>
          <div><dt>대표전화</dt><dd><a href={`tel:${company.phone}`}>{company.phone}</a></dd></div>
          <div><dt>업무시간</dt><dd>{company.hours.weekday} ({company.hours.lunch}) · {company.hours.closed}</dd></div>
          <div><dt>사업자등록번호</dt><dd>{company.bizNumber}</dd></div>
          <div><dt>통신판매업신고</dt><dd>{company.mailOrderNumber}</dd></div>
        </dl>
      </div>
      <div className="footer__bottom">
        <p>© {YEAR} {company.name}. All rights reserved.</p>
        <nav className="footer__links" aria-label="약관·방침">
          <Link href="/policy/terms">이용약관</Link>
          {/* 개인정보처리방침은 다른 링크와 구분되게(굵게) 표시합니다. 개인정보위 처리방침 작성지침 */}
          <Link href="/policy/privacy">
            <strong>개인정보처리방침</strong>
          </Link>
          <Link href="/policy/noemail">이메일무단수집거부</Link>
          <Link href="/credits">사진 출처</Link>
        </nav>
      </div>
    </footer>
  )
}
