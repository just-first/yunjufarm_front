// 아직 만들지 않은 관리자 메뉴에 보여주는 화면. 이 메뉴에서 할 수 있게 될 기능 목록을 보여줍니다.
export default function ComingSoon({ menu, children }) {
  return (
    <>
      <header className="admin-head">
        <h1>
          {menu.label} <span className="admin-badge">{menu.phase}차 오픈</span>
        </h1>
        <p>{menu.ready ? '일부 기능만 먼저 열려 있습니다.' : '준비 중인 메뉴입니다.'}</p>
      </header>
      {children}
      <section className="admin-panel">
        <h2>예정 기능</h2>
        <ul className="admin-feature-list">
          {menu.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
    </>
  )
}
