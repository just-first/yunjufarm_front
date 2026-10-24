'use client'

import { useState } from 'react'
import { Badge, Drawer, Empty, Switch } from '../_ui/ui.jsx'
import Arrows from './Arrows.jsx'
import EditorFooter from './EditorFooter.jsx'
import { byOrder, move, newId } from './reorder.js'

// public/images에 있는 사진 중 배너로 쓸 만한 것. 실제 연결 시에는 업로드로 바뀝니다.
const IMAGES = [
  'farm-apple.jpg',
  'farm-orchard.jpg',
  'farm-tomato.jpg',
  'farm-perilla.jpg',
  'farm-soil.jpg',
  'greenhouse.jpg',
  'harvest.jpg',
  'hero-field.jpg',
  'market.jpg',
].map((f) => `/images/${f}`)

const EMPTY = { id: null, title: '', subtitle: '', image: IMAGES[0], link: '', period: '' }

export default function BannersTab({ banners, setBanners, setFlash }) {
  const [editing, setEditing] = useState(null)

  const sorted = byOrder(banners)
  const activeIds = sorted.filter((b) => b.active).map((b) => b.id)
  const original = editing?.id ? banners.find((b) => b.id === editing.id) : null
  const fields = ['title', 'subtitle', 'image', 'link', 'period']
  const changed = !original || fields.some((f) => original[f] !== editing[f])
  const valid = editing && editing.title.trim() && editing.link.trim() && editing.image

  const patch = (id, p) => setBanners((list) => list.map((b) => (b.id === id ? { ...b, ...p } : b)))

  const save = () => {
    const p = Object.fromEntries(fields.map((f) => [f, editing[f].trim()]))
    if (editing.id) {
      patch(editing.id, p)
      setFlash(`'${p.title}' 배너를 수정했습니다.`)
    } else {
      // 새 배너는 바로 노출하지 않고 꺼진 상태로 맨 뒤에 붙입니다.
      setBanners((list) => [...list, { id: newId('b'), ...p, order: list.length + 1, active: false }])
      setFlash(`'${p.title}' 배너를 추가했습니다. 확인 후 노출을 켜 주세요.`)
    }
    setEditing(null)
  }

  const remove = () => {
    if (!window.confirm(`'${original.title}' 배너를 삭제할까요?`)) return
    setBanners((list) => byOrder(list.filter((b) => b.id !== original.id)).map((b, i) => ({ ...b, order: i + 1 })))
    setFlash(`'${original.title}' 배너를 삭제했습니다.`)
    setEditing(null)
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>메인 배너</h2>
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => setEditing({ ...EMPTY })}>
          + 배너 추가
        </button>
      </div>
      <p className="content-note">
        노출이 켜진 배너가 순서대로 메인 화면 맨 위에서 넘어갑니다. (켜짐 {activeIds.length}개)
      </p>

      {sorted.length === 0 ? (
        <Empty>등록된 배너가 없습니다.</Empty>
      ) : (
        <div className="content-banners">
          {sorted.map((b, i) => (
            <article key={b.id} className={`content-banner ${b.active ? '' : 'is-off'}`}>
              <img className="content-banner__thumb" src={b.image} alt="" />
              <div className="content-banner__body">
                <span>
                  <Badge tone={b.active ? 'green' : 'gray'}>{b.active ? `${activeIds.indexOf(b.id) + 1}번째 노출` : '숨김'}</Badge>
                </span>
                <strong>{b.title}</strong>
                <span>{b.subtitle}</span>
                <span>링크 {b.link}</span>
                <span>기간 {b.period || '-'}</span>
              </div>
              <div className="content-banner__foot">
                <span className="content-inline">
                  <Switch
                    checked={b.active}
                    label={`${b.title} 노출`}
                    onChange={(on) => {
                      patch(b.id, { active: on })
                      setFlash(`'${b.title}' 배너를 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`)
                    }}
                  />
                  노출
                </span>
                <span className="content-inline">
                  <Arrows
                    label={b.title}
                    first={i === 0}
                    last={i === sorted.length - 1}
                    onMove={(dir) => setBanners((list) => move(list, b.id, dir))}
                  />
                  <button type="button" className="admin-btn" onClick={() => setEditing({ ...b })}>
                    수정
                  </button>
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '배너 수정' : '배너 추가'}
        onClose={() => setEditing(null)}
        footer={
          editing && <EditorFooter onDelete={original && remove} onSave={save} canSave={valid && changed} />
        }
      >
        {editing && (
          <>
            <img className="content-thumb-preview" src={editing.image} alt="선택한 배너 이미지 미리보기" />
            <label className="admin-field">
              <span>이미지</span>
              <select
                className="admin-select"
                value={editing.image}
                onChange={(e) => setEditing({ ...editing, image: e.target.value })}
              >
                {[...new Set([editing.image, ...IMAGES])].map((src) => (
                  <option key={src} value={src}>
                    {src.replace('/images/', '')}
                  </option>
                ))}
              </select>
              <small>목데이터에서는 준비된 사진 중에서 고릅니다.</small>
            </label>
            <label className="admin-field">
              <span>제목</span>
              <input
                className="admin-input"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </label>
            <label className="admin-field">
              <span>부제목</span>
              <input
                className="admin-input"
                value={editing.subtitle}
                onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
              />
            </label>
            <label className="admin-field">
              <span>링크</span>
              <input
                className="admin-input"
                value={editing.link}
                onChange={(e) => setEditing({ ...editing, link: e.target.value })}
                placeholder="/products/apple"
              />
            </label>
            <label className="admin-field">
              <span>노출 기간</span>
              <input
                className="admin-input"
                value={editing.period}
                onChange={(e) => setEditing({ ...editing, period: e.target.value })}
                placeholder="2026-11-01 ~ 11-30"
              />
            </label>
          </>
        )}
      </Drawer>
    </section>
  )
}
