'use client'

import { useState } from 'react'
import { Badge, Drawer, Empty, Switch } from '../_ui/ui.jsx'
import { shrinkImage } from '@/app/seller/image.js'
import { send, uploadBannerImage } from './api.js'
import Arrows from './Arrows.jsx'
import EditorFooter, { DrawerError } from './EditorFooter.jsx'
import { byOrder, move } from './reorder.js'
import { Spinner } from '@/components/Progress.jsx'

// 관리자 → 콘텐츠 관리 → 팝업. 메인 화면에 뜨는 팝업을 만들고 고칩니다. (src/components/HomePopup.jsx)
// 제목은 꼭 넣고, 사진·본문은 둘 중 하나 이상. 링크는 고르는 대로입니다. 사진은 배너와 같은 저장소에 올립니다.
const POPUP_MAX_SIDE = 1200 // 팝업은 폭 400px 남짓이라 배너만큼 크게 올리지 않습니다

const EMPTY = { id: null, title: '', body: '', image: '', link: '', linkLabel: '', startsAt: '', endsAt: '' }
const FIELDS = ['title', 'body', 'image', 'link', 'linkLabel', 'startsAt', 'endsAt']

const periodLabel = (p) => (p.startsAt || p.endsAt ? `${p.startsAt || '처음부터'} ~ ${p.endsAt || '계속'}` : '기간 제한 없음')

export default function PopupsTab({ popups, setPopups, dbError, act, busy, error }) {
  const [editing, setEditing] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  // 고른 사진을 줄여 올리고, 받은 주소를 이미지 칸에 넣습니다. (저장 버튼을 눌러야 팝업에 반영)
  const upload = async (file) => {
    if (!file) return
    setUploading({ progress: null })
    setUploadError('')
    try {
      const url = await uploadBannerImage(await shrinkImage(file, POPUP_MAX_SIDE), (progress) => setUploading({ progress }))
      setEditing((e) => (e ? { ...e, image: url } : e))
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setUploading(false)
    }
  }

  const sorted = byOrder(popups)
  const activeIds = sorted.filter((p) => p.active).map((p) => p.id)
  const original = editing?.id ? popups.find((p) => p.id === editing.id) : null
  const changed = !original || FIELDS.some((f) => original[f] !== editing[f])
  const valid =
    editing &&
    editing.title.trim() &&
    (editing.body.trim() || editing.image.trim()) &&
    (!editing.linkLabel.trim() || editing.link.trim())

  const replace = (item) => setPopups((list) => list.map((p) => (p.id === item.id ? item : p)))

  const save = async () => {
    const body = Object.fromEntries(FIELDS.map((f) => [f, editing[f].trim()]))
    const ok = await act(async () => {
      if (editing.id) {
        const { item } = await send(`popups/${editing.id}`, 'PATCH', { action: 'edit', ...body })
        replace(item)
        return `'${item.title}' 팝업을 수정했습니다.`
      }
      // 새 팝업은 바로 띄우지 않고 꺼진 상태로 맨 뒤에 붙습니다.
      const { item } = await send('popups', 'POST', body)
      setPopups((list) => [...list, item])
      return `'${item.title}' 팝업을 추가했습니다. 확인 후 노출을 켜 주세요.`
    })
    if (ok) setEditing(null)
  }

  const remove = async () => {
    if (!window.confirm(`'${original.title}' 팝업을 삭제할까요?`)) return
    const ok = await act(async () => {
      await send(`popups/${original.id}`, 'DELETE')
      setPopups((list) => list.filter((p) => p.id !== original.id))
      return `'${original.title}' 팝업을 삭제했습니다.`
    })
    if (ok) setEditing(null)
  }

  const toggle = (p, on) =>
    act(async () => {
      replace((await send(`popups/${p.id}`, 'PATCH', { action: 'toggle', on })).item)
      return `'${p.title}' 팝업을 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`
    })

  const reorder = (p, dir) =>
    act(async () => {
      const ids = move(popups, p.id, dir).map((x) => x.id)
      setPopups((await send('popups', 'PATCH', { ids })).items)
      return '팝업 순서를 바꿨습니다.'
    })

  const closeEditor = () => {
    setEditing(null)
    setUploadError('')
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>메인 팝업</h2>
        <button type="button" className="admin-btn admin-btn--primary" disabled={Boolean(dbError)} onClick={() => setEditing({ ...EMPTY })}>
          + 팝업 추가
        </button>
      </div>
      <p className="content-note">
        이 순서대로 뜸 · 켜짐 {activeIds.length}개
      </p>

      {dbError ? (
        <p className="admin-mock" role="alert">
          <strong>팝업을 불러오지 못했습니다.</strong> DB에 팝업 표(supabase/migrations/0030_popups.sql)가 적용됐는지 확인해 주세요. ({dbError})
        </p>
      ) : sorted.length === 0 ? (
        <Empty>등록된 팝업이 없습니다.</Empty>
      ) : (
        <div className="content-banners">
          {sorted.map((p, i) => (
            <article key={p.id} className={`content-banner ${p.active ? '' : 'is-off'}`}>
              {p.image ? (
                <img className="content-banner__thumb content-popup__thumb" src={p.image} alt="" />
              ) : (
                <span className="content-banner__thumb content-popup__thumb content-popup__noimg" aria-hidden="true">
                  글만 있는 팝업
                </span>
              )}
              <div className="content-banner__body">
                <span>
                  <Badge tone={p.active ? 'green' : 'gray'}>{p.active ? `${activeIds.indexOf(p.id) + 1}번째 노출` : '숨김'}</Badge>
                </span>
                <strong>{p.title}</strong>
                {p.body && <span className="content-popup__text">{p.body}</span>}
                {p.link && <span>링크 {p.link}</span>}
                <span>기간 {periodLabel(p)}</span>
              </div>
              <div className="content-banner__foot">
                <span className="content-inline">
                  <Switch checked={p.active} label={`${p.title} 노출`} onChange={(on) => !busy && toggle(p, on)} />
                  노출
                </span>
                <span className="content-inline">
                  <Arrows label={p.title} first={i === 0 || busy} last={i === sorted.length - 1 || busy} onMove={(dir) => reorder(p, dir)} />
                  <button type="button" className="admin-btn" onClick={() => setEditing({ ...p })}>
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
        title={editing?.id ? '팝업 수정' : '팝업 추가'}
        onClose={closeEditor}
        footer={
          editing && (
            <EditorFooter
              onDelete={original && !busy && remove}
              onSave={save}
              canSave={valid && changed && !busy && !uploading}
              saveLabel={busy ? <Spinner size={16} label="저장 중" /> : '저장'}
            />
          )
        }
      >
        {editing && (
          <>
            <PopupPreview popup={editing} />

            <label className="admin-field">
              <span>제목 (필수)</span>
              <input className="admin-input" value={editing.title} maxLength={60} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </label>
            <label className="admin-field">
              <span>본문</span>
              <textarea
                className="admin-input"
                rows={5}
                maxLength={500}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                placeholder="예) 설 연휴 배송 안내: 2월 14일 주문분까지 연휴 전 발송합니다."
              />
              <small>사진·본문 중 하나 이상</small>
            </label>

            <div className="admin-field">
              <span>사진</span>
              <span className="content-inline">
                <label className={`admin-btn content-upload ${uploading ? 'is-busy' : ''}`}>
                  {uploading ? (
                    <span className="ui-inline-progress">
                      <Spinner size={16} label="사진 올리는 중" />
                      {uploading.progress == null ? '' : `${Math.round(uploading.progress * 100)}%`}
                    </span>
                  ) : (
                    '내 컴퓨터에서 사진 고르기'
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={Boolean(uploading)}
                    onChange={(e) => {
                      upload(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
                {editing.image && (
                  <button type="button" className="admin-btn" onClick={() => setEditing({ ...editing, image: '' })}>
                    사진 빼기
                  </button>
                )}
              </span>
              <input
                className="admin-input"
                value={editing.image}
                onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                placeholder="/images/harvest.jpg 또는 https://… (비워 두면 글만 있는 팝업)"
                aria-label="사진 주소"
              />
              <small>폭 약 400px · 너무 긴 사진은 아래가 잘림</small>
              {uploadError && (
                <small className="content-upload__error" role="alert">
                  {uploadError}
                </small>
              )}
            </div>

            <label className="admin-field">
              <span>링크</span>
              <input
                className="admin-input"
                value={editing.link}
                onChange={(e) => setEditing({ ...editing, link: e.target.value })}
                placeholder="/products?category=set 또는 https://… (비워 두면 버튼 없음)"
              />
            </label>
            <label className="admin-field">
              <span>링크 버튼 글자</span>
              <input
                className="admin-input"
                value={editing.linkLabel}
                maxLength={20}
                onChange={(e) => setEditing({ ...editing, linkLabel: e.target.value })}
                placeholder="자세히 보기"
                disabled={!editing.link.trim()}
              />
              <small>비우면 &lsquo;자세히 보기&rsquo;</small>
            </label>

            <div className="admin-field">
              <span>노출 기간</span>
              <span className="content-inline">
                <input
                  type="date"
                  className="admin-input"
                  value={editing.startsAt}
                  max={editing.endsAt || undefined}
                  onChange={(e) => setEditing({ ...editing, startsAt: e.target.value })}
                  aria-label="노출 시작일"
                />
                ~
                <input
                  type="date"
                  className="admin-input"
                  value={editing.endsAt}
                  min={editing.startsAt || undefined}
                  onChange={(e) => setEditing({ ...editing, endsAt: e.target.value })}
                  aria-label="노출 종료일"
                />
              </span>
              <small>비우면 기간 제한 없음 · 한국 시간</small>
            </div>
            <DrawerError message={error} />
          </>
        )}
      </Drawer>
    </section>
  )
}

// 손님 화면과 같은 모양(src/app/globals.css .popup)으로 작게 미리 보여 줍니다.
function PopupPreview({ popup }) {
  const empty = !popup.title.trim() && !popup.body.trim() && !popup.image.trim()
  return (
    <div className="admin-field">
      <span>미리보기</span>
      {empty ? (
        <p className="content-popup__empty">미리보기</p>
      ) : (
        <div className="popup content-popup__preview" aria-hidden="true">
          {popup.image && <img className="popup__image" src={popup.image} alt="" />}
          <div className="popup__body">
            <h2>{popup.title || '제목'}</h2>
            {popup.body && <p className="popup__text">{popup.body}</p>}
            {popup.link && <span className="popup__link">{popup.linkLabel || '자세히 보기'}</span>}
          </div>
          <div className="popup__foot">
            <span>오늘 하루 보지 않기</span>
            <span>닫기</span>
          </div>
        </div>
      )}
    </div>
  )
}
