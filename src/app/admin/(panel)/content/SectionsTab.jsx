'use client'

import { Empty, Switch } from '../_ui/ui.jsx'
import { send } from './api.js'
import Arrows from './Arrows.jsx'
import { byOrder, move } from './reorder.js'

export default function SectionsTab({ sections, setSections, act, busy }) {
  const sorted = byOrder(sections)

  const toggle = (s, on) =>
    act(async () => {
      const { item } = await send(`sections/${s.id}`, 'PATCH', { action: 'toggle', on })
      setSections((list) => list.map((x) => (x.id === item.id ? item : x)))
      return `'${s.title}' 섹션을 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`
    })

  const reorder = (s, dir) =>
    act(async () => {
      const ids = move(sections, s.id, dir).map((x) => x.id)
      setSections((await send('sections', 'PATCH', { ids })).items)
      return '섹션 순서를 바꿨습니다.'
    })

  return (
    <section className="admin-panel">
      <h2>메인 섹션</h2>
      <p className="content-note">배너 아래에 보이는 영역입니다. 순서를 바꾸거나 잠시 숨길 수 있습니다. 보여 줄 상품·농가가 없는 섹션은 켜져 있어도 나오지 않습니다.</p>
      {sorted.length === 0 ? (
        <Empty>등록된 섹션이 없습니다.</Empty>
      ) : (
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
                    <Switch checked={s.visible} label={`${s.title} 노출`} onChange={(on) => !busy && toggle(s, on)} />
                  </td>
                  <td>
                    <Arrows
                      label={s.title}
                      first={i === 0 || busy}
                      last={i === sorted.length - 1 || busy}
                      onMove={(dir) => reorder(s, dir)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
