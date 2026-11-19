'use client'

import { useState } from 'react'
import { Badge, Drawer, Empty, Switch } from '../_ui/ui.jsx'
import { shrinkImage } from '@/app/seller/image.js'
import { isGif } from '@/lib/content/media.js'
import { MAX_VIDEO_MB, send, uploadBannerImage, uploadBannerVideo } from './api.js'
import Arrows from './Arrows.jsx'
import EditorFooter, { DrawerError } from './EditorFooter.jsx'
import { byOrder, move } from './reorder.js'

// 배너 사진은 직접 올리거나(아래 '사진 올리기'), public/images에 있는 사진 중에서 고르거나, 주소를 넣습니다.
// 영상(mp4·webm)이나 GIF를 붙이면 메인에서 소리 없이 반복 재생하고, 사진은 영상이 뜨기 전에 보이는 대표 사진이 됩니다.
const BANNER_MAX_SIDE = 2400 // 화면 폭 전체에 깔리므로 크게 올립니다
const IMAGES = [
  'hero-apple.jpg',
  'hero-farmer.jpg',
  'hero-strawberry.jpg',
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

const EMPTY = { id: null, title: '', subtitle: '', image: IMAGES[0], video: '', link: '', startsAt: '', endsAt: '' }
const FIELDS = ['title', 'subtitle', 'image', 'video', 'link', 'startsAt', 'endsAt']

const periodLabel = (b) => (b.startsAt || b.endsAt ? `${b.startsAt || '처음부터'} ~ ${b.endsAt || '계속'}` : '-')

export default function BannersTab({ banners, setBanners, act, busy, error }) {
  const [editing, setEditing] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [videoUploading, setVideoUploading] = useState(false)
  const [videoError, setVideoError] = useState('')

  // 고른 사진을 2400px JPEG로 줄여 올리고, 받은 주소를 이미지 칸에 넣습니다. (저장 버튼을 눌러야 배너에 반영)
  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const url = await uploadBannerImage(await shrinkImage(file, BANNER_MAX_SIDE))
      setEditing((e) => (e ? { ...e, image: url } : e))
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setUploading(false)
    }
  }

  // 영상·GIF는 줄이지 않고 그대로 올립니다. (저장 버튼을 눌러야 배너에 반영)
  const uploadVideo = async (file) => {
    if (!file) return
    setVideoUploading(true)
    setVideoError('')
    try {
      const url = await uploadBannerVideo(file)
      setEditing((e) => (e ? { ...e, video: url } : e))
    } catch (err) {
      setVideoError(err.message)
    } finally {
      setVideoUploading(false)
    }
  }

  const sorted = byOrder(banners)
  const activeIds = sorted.filter((b) => b.active).map((b) => b.id)
  const original = editing?.id ? banners.find((b) => b.id === editing.id) : null
  const changed = !original || FIELDS.some((f) => (original[f] ?? '') !== (editing[f] ?? ''))
  const valid = editing && editing.title.trim() && editing.link.trim() && editing.image.trim()

  const replace = (item) => setBanners((list) => list.map((b) => (b.id === item.id ? item : b)))

  const save = async () => {
    const body = Object.fromEntries(FIELDS.map((f) => [f, (editing[f] ?? '').trim()]))
    const ok = await act(async () => {
      if (editing.id) {
        const { item } = await send(`banners/${editing.id}`, 'PATCH', { action: 'edit', ...body })
        replace(item)
        return `'${item.title}' 배너를 수정했습니다.`
      }
      // 새 배너는 바로 노출하지 않고 꺼진 상태로 맨 뒤에 붙습니다.
      const { item } = await send('banners', 'POST', body)
      setBanners((list) => [...list, item])
      return `'${item.title}' 배너를 추가했습니다. 확인 후 노출을 켜 주세요.`
    })
    if (ok) setEditing(null)
  }

  const remove = async () => {
    if (!window.confirm(`'${original.title}' 배너를 삭제할까요?`)) return
    const ok = await act(async () => {
      await send(`banners/${original.id}`, 'DELETE')
      setBanners((list) => list.filter((b) => b.id !== original.id))
      return `'${original.title}' 배너를 삭제했습니다.`
    })
    if (ok) setEditing(null)
  }

  const toggle = (b, on) =>
    act(async () => {
      replace((await send(`banners/${b.id}`, 'PATCH', { action: 'toggle', on })).item)
      return `'${b.title}' 배너를 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`
    })

  const reorder = (b, dir) =>
    act(async () => {
      const ids = move(banners, b.id, dir).map((x) => x.id)
      setBanners((await send('banners', 'PATCH', { ids })).items)
      return '배너 순서를 바꿨습니다.'
    })

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>메인 배너</h2>
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => setEditing({ ...EMPTY })}>
          + 배너 추가
        </button>
      </div>
      <p className="content-note">
        노출이 켜진 배너가 노출 기간 동안 메인 화면 맨 위 큰 화면에 이 순서대로 넘어갑니다. 켜진 배너가 없으면 오늘의 추천
        상품·레시피만 나옵니다. (켜짐 {activeIds.length}개)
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
                  {b.video && <Badge tone="gray">{isGif(b.video) ? 'GIF' : '영상'}</Badge>}
                </span>
                <strong>{b.title}</strong>
                <span>{b.subtitle}</span>
                <span>링크 {b.link}</span>
                <span>기간 {periodLabel(b)}</span>
              </div>
              <div className="content-banner__foot">
                <span className="content-inline">
                  <Switch checked={b.active} label={`${b.title} 노출`} onChange={(on) => !busy && toggle(b, on)} />
                  노출
                </span>
                <span className="content-inline">
                  <Arrows
                    label={b.title}
                    first={i === 0 || busy}
                    last={i === sorted.length - 1 || busy}
                    onMove={(dir) => reorder(b, dir)}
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
        onClose={() => {
          setEditing(null)
          setUploadError('')
          setVideoError('')
        }}
        footer={
          editing && (
            <EditorFooter
              onDelete={original && !busy && remove}
              onSave={save}
              canSave={valid && changed && !busy && !uploading && !videoUploading}
              saveLabel={busy ? '저장 중…' : '저장'}
            />
          )
        }
      >
        {editing && (
          <>
            <img className="content-thumb-preview" src={editing.image} alt="선택한 배너 이미지 미리보기" />
            <div className="admin-field">
              <span>사진 올리기</span>
              <label className={`admin-btn content-upload ${uploading ? 'is-busy' : ''}`}>
                {uploading ? '올리는 중…' : '내 컴퓨터에서 사진 고르기'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    upload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <small>가로로 긴 사진(가로 2400px 이상 권장)이 화면 폭 전체에 깔립니다. 왼쪽에 흰 글자가 올라가니 왼쪽이 너무 밝지 않은 사진이 좋아요.</small>
              {uploadError && <small className="content-upload__error" role="alert">{uploadError}</small>}
            </div>
            <label className="admin-field">
              <span>또는 준비된 사진·주소</span>
              <select
                className="admin-select"
                value={IMAGES.includes(editing.image) ? editing.image : ''}
                onChange={(e) => setEditing({ ...editing, image: e.target.value || editing.image })}
              >
                <option value="">직접 입력한 주소</option>
                {IMAGES.map((src) => (
                  <option key={src} value={src}>
                    {src.replace('/images/', '')}
                  </option>
                ))}
              </select>
              <input
                className="admin-input"
                value={editing.image}
                onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                placeholder="/images/farm-apple.jpg 또는 https://…"
                aria-label="이미지 주소"
              />
              <small>사진을 올리면 이 칸에 주소가 자동으로 들어갑니다.</small>
            </label>
            <div className="admin-field">
              <span>영상·GIF (선택)</span>
              {editing.video &&
                (isGif(editing.video) ? (
                  <img className="content-thumb-preview" src={editing.video} alt="선택한 배너 GIF 미리보기" />
                ) : (
                  <video className="content-thumb-preview" src={editing.video} poster={editing.image} muted loop playsInline controls />
                ))}
              <span className="content-inline">
                <label className={`admin-btn content-upload ${videoUploading ? 'is-busy' : ''}`}>
                  {videoUploading ? '올리는 중…' : '내 컴퓨터에서 영상 고르기'}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,image/gif"
                    disabled={videoUploading}
                    onChange={(e) => {
                      uploadVideo(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
                {editing.video && (
                  <button type="button" className="admin-btn" onClick={() => setEditing({ ...editing, video: '' })}>
                    영상 빼기
                  </button>
                )}
              </span>
              <input
                className="admin-input"
                value={editing.video ?? ''}
                onChange={(e) => setEditing({ ...editing, video: e.target.value })}
                placeholder="/videos/harvest.mp4 또는 https://…"
                aria-label="영상 주소"
              />
              <small>
                MP4·WEBM·GIF, {MAX_VIDEO_MB}MB까지. 소리 없이 반복 재생되니 10~15초 안팎 가로 영상(720p)이 좋아요. GIF는 같은 길이도
                영상보다 열 배쯤 무거우니 되도록 MP4로 올려 주세요. 위 사진은 영상이 뜨기 전과 움직임 줄이기를 켠 손님에게 보입니다.
              </small>
              {videoError && <small className="content-upload__error" role="alert">{videoError}</small>}
            </div>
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
              <small>비워 두면 기간 제한 없이 노출이 켜져 있는 동안 보입니다.</small>
            </div>
            <DrawerError message={error} />
          </>
        )}
      </Drawer>
    </section>
  )
}
