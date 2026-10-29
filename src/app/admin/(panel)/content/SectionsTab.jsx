'use client'

import { Switch } from '../_ui/ui.jsx'
import Arrows from './Arrows.jsx'
import { byOrder, move } from './reorder.js'

export default function SectionsTab({ sections, setSections, setFlash }) {
  const sorted = byOrder(sections)

  return (
    <section className="admin-panel">
      <h2>메인 섹션</h2>
      <p className="content-note">배너 아래에 보이는 영역입니다. 순서를 바꾸거나 잠시 숨길 수 있습니다.</p>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="admin-table__num">순서</th>
              <th>섹션</th>
              <th>종류</th>
              <th>노출</th>
              <th>순서 변경</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s, i) => (
              <tr key={s.id}>
                <td className="admin-table__num">{s.order}</td>
                <td>
                  <strong>{s.title}</strong>
                </td>
                <td>{s.type}</td>
                <td>
                  <Switch
                    checked={s.visible}
                    label={`${s.title} 노출`}
                    onChange={(on) => {
                      setSections((list) => list.map((x) => (x.id === s.id ? { ...x, visible: on } : x)))
                      setFlash(`'${s.title}' 섹션을 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`)
                    }}
                  />
                </td>
                <td>
                  <Arrows
                    label={s.title}
                    first={i === 0}
                    last={i === sorted.length - 1}
                    onMove={(dir) => setSections((list) => move(list, s.id, dir))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
