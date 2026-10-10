import { Link } from 'react-router-dom'
import { company } from '../data/company.js'

const YEAR = new Date().getFullYear()

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <Link to="/" className="logo logo--light">
            <span className="logo__leaf" aria-hidden="true">🌱</span>
            윤주
          </Link>
          <p>소비자에게 정직하게 전달하는 로컬푸드 전문기업</p>
        </div>
        <dl className="footer__info">
          <div><dt>상호</dt><dd>{company.name}</dd></div>
          <div><dt>대표</dt><dd>{company.ceo}</dd></div>
          <div><dt>주소</dt><dd>{company.address}</dd></div>
          <div><dt>대표전화</dt><dd><a href={`tel:${company.phone}`}>{company.phone}</a></dd></div>
          <div><dt>사업자등록번호</dt><dd>{company.bizNumber}</dd></div>
          <div><dt>통신판매업신고</dt><dd>{company.mailOrderNumber}</dd></div>
        </dl>
      </div>
      <p className="footer__copy">© {YEAR} {company.name}. All rights reserved.</p>
    </footer>
  )
}
