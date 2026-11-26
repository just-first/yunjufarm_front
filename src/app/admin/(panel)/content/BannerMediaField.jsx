'use client'

import { useEffect, useRef, useState } from 'react'
import { shrinkImage } from '@/app/seller/image.js'
import { isGif } from '@/lib/content/media.js'
import { MAX_VIDEO_MB, uploadBannerImage, uploadBannerVideo } from './api.js'
import { captureFrame, defaultFrameTime, formatDuration, formatSize, loadVideo, seekAndCapture } from './videoFrame.js'
import { UploadProgress } from '@/components/Progress.jsx'

// 메인 배너의 사진·영상 칸. 파일 하나만 고르면 됩니다.
// - 사진: 2400px JPEG로 줄여 image에 넣고, 붙어 있던 영상은 뺍니다.
// - 영상(MP4·WEBM): 1초 지점 장면을 대표 사진으로 뽑아 함께 올립니다. (image = 대표 사진, video = 영상)
// - GIF: 첫 장면을 대표 사진으로 함께 올립니다.
// 대표 사진은 영상이 뜨기 전과 움직임 줄이기·데이터 절약 손님에게 보이고, 배너 목록 썸네일로도 씁니다.

const BANNER_MAX_SIDE = 2400
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MOTION_TYPES = ['video/mp4', 'video/webm', 'image/gif']
const ACCEPT = [...IMAGE_TYPES, ...MOTION_TYPES].join(',')
const LONG_VIDEO_SEC = 30

// 진행 막대 아래 짧은 설명. 사진은 비워 두면 %가 나옵니다. (영상은 진행률을 알 수 없어 막대가 오갑니다)
const STEP_CAPTION = {
  image: undefined,
  frame: '대표 장면 뽑기',
  video: '영상 올리기 · 용량에 따라 몇십 초',
  poster: undefined,
}

export default function BannerMediaField({ editing, setEditing, images, onBusyChange }) {
  const [step, setStep] = useState('') // 진행 중인 작업 (STEP_CAPTION 키)
  const [progress, setProgress] = useState(null) // 사진 올리는 양 0~1 (모르면 null)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [duration, setDuration] = useState(NaN)
  const [sizes, setSizes] = useState({}) // 이번에 올린 영상 주소 → 바이트 (저장된 영상은 크기를 모름)
  const [localSrc, setLocalSrc] = useState({}) // 이번에 올린 영상 주소 → 내 컴퓨터 파일 주소(blob:). 장면 고르기에 씀
  const [picking, setPicking] = useState(false)
  const [frameTime, setFrameTime] = useState(0)
  const pickerRef = useRef(null)
  const fileRef = useRef(null)
  const posterRef = useRef(null)

  const video = editing.video ?? ''
  const kind = !video ? 'image' : isGif(video) ? 'gif' : 'video'
  const busy = Boolean(step)

  useEffect(() => onBusyChange(busy), [busy, onBusyChange])
  // 내 컴퓨터 파일 주소(blob:)는 편집 창을 닫을 때 풀어 줍니다.
  const blobUrls = useRef([])
  useEffect(() => () => blobUrls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const run = async (first, task) => {
    setStep(first)
    setProgress(null)
    setError('')
    try {
      await task()
    } catch (err) {
      setError(err.message)
    } finally {
      setStep('')
    }
  }

  const pick = (file) => {
    if (!file || busy) return
    if (IMAGE_TYPES.includes(file.type)) {
      return run('image', async () => {
        const url = await uploadBannerImage(await shrinkImage(file, BANNER_MAX_SIDE), setProgress)
        setPicking(false)
        setEditing((e) => ({ ...e, image: url, video: '' }))
      })
    }
    if (!MOTION_TYPES.includes(file.type)) {
      setError('JPG·PNG·WEBP 사진이나 MP4·WEBM 영상, GIF만 올릴 수 있어요.')
      return
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setError(`${formatSize(file.size)}라 너무 커요. ${MAX_VIDEO_MB}MB 이하로 줄여 주세요. (15초 안팎 720p면 보통 3~5MB)`)
      return
    }
    return run('frame', async () => {
      let poster
      let blobUrl = null
      if (file.type === 'image/gif') {
        poster = await shrinkImage(file, BANNER_MAX_SIDE) // GIF의 첫 장면
      } else {
        blobUrl = URL.createObjectURL(file)
        blobUrls.current.push(blobUrl)
        const v = await loadVideo(blobUrl)
        poster = await seekAndCapture(v, defaultFrameTime(v.duration))
      }
      setStep('video')
      const [videoUrl, imageUrl] = await Promise.all([uploadBannerVideo(file), uploadBannerImage(poster)])
      setSizes((s) => ({ ...s, [videoUrl]: file.size }))
      if (blobUrl) setLocalSrc((m) => ({ ...m, [videoUrl]: blobUrl }))
      setPicking(false)
      setEditing((e) => ({ ...e, image: imageUrl, video: videoUrl }))
    })
  }

  // 장면 고르기: 미끄럼 막대로 옮긴 장면을 대표 사진으로
  const openPicker = () => {
    setFrameTime(defaultFrameTime(duration))
    setError('')
    setPicking(true)
  }
  const savePickedFrame = () =>
    run('poster', async () => {
      const url = await uploadBannerImage(await captureFrame(pickerRef.current), setProgress)
      setEditing((e) => ({ ...e, image: url }))
      setPicking(false)
    })

  // 대표 사진만 따로 올리기 (영상은 그대로)
  const pickPoster = (file) => {
    if (!file || busy) return
    if (!IMAGE_TYPES.includes(file.type)) return setError('대표 사진은 JPG·PNG·WEBP로 올려 주세요.')
    run('poster', async () => {
      const url = await uploadBannerImage(await shrinkImage(file, BANNER_MAX_SIDE), setProgress)
      setEditing((e) => ({ ...e, image: url }))
      setPicking(false)
    })
  }

  const meta =
    kind === 'image'
      ? '사진'
      : [kind === 'gif' ? 'GIF' : '영상', kind === 'video' && formatDuration(duration), sizes[video] && formatSize(sizes[video])]
          .filter(Boolean)
          .join(' · ')
  const tooLong = kind === 'video' && duration > LONG_VIDEO_SEC

  return (
    <div className="admin-field bmedia">
      <span>배너 사진·영상</span>

      {/* 미리보기: 메인 큰 화면처럼 제목·부제목을 얹어 보여 줍니다. 파일을 끌어다 놓아도 바뀝니다. */}
      <div
        className={`bmedia__stage ${dragging ? 'is-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          pick(e.dataTransfer.files?.[0])
        }}
      >
        {kind === 'video' ? (
          <video
            key={video}
            className="bmedia__media"
            src={video}
            poster={editing.image}
            muted
            loop
            autoPlay
            playsInline
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          />
        ) : (
          <img className="bmedia__media" src={kind === 'gif' ? video : editing.image} alt="" />
        )}
        <div className="bmedia__copy" aria-hidden="true">
          <strong>{editing.title || '제목을 넣으면 여기에 보여요'}</strong>
          {editing.subtitle && <span>{editing.subtitle}</span>}
          {editing.link && <em>자세히 보기</em>}
        </div>
        <span className={`bmedia__chip bmedia__chip--${kind}`}>{meta}</span>
        {(busy || dragging) && (
          <div className="bmedia__overlay" role="status">
            {busy ? (
              <UploadProgress
                progress={step === 'video' || step === 'frame' ? null : progress}
                caption={STEP_CAPTION[step]}
                label={step === 'video' ? '영상 올리는 중' : '사진 올리는 중'}
              />
            ) : (
              '여기에 놓으면 바뀌어요'
            )}
          </div>
        )}
      </div>

      <div className="bmedia__actions">
        <button type="button" className="admin-btn admin-btn--primary" disabled={busy} onClick={() => fileRef.current?.click()}>
          사진·영상 바꾸기
        </button>
        {kind === 'video' && (
          <button type="button" className="admin-btn" disabled={busy} aria-expanded={picking} onClick={() => (picking ? setPicking(false) : openPicker())}>
            대표 장면 고르기
          </button>
        )}
        {kind !== 'image' && (
          <button type="button" className="admin-btn" disabled={busy} onClick={() => setEditing((e) => ({ ...e, video: '' }))}>
            영상 빼고 사진만
          </button>
        )}
        <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
      </div>

      {tooLong && <small className="bmedia__warn">{formatDuration(duration)}짜리 영상이에요. 손님은 앞부분만 보고 넘기니 15초 안팎으로 잘라 올리면 좋아요.</small>}
      {error && <small className="content-upload__error" role="alert">{error}</small>}

      {/* 영상·GIF의 대표 사진 */}
      {kind !== 'image' && (
        <div className="bmedia__poster">
          <img src={editing.image} alt="대표 사진" />
          <div>
            <b>대표 사진</b>
            <small>영상 로딩 전·동작 줄이기 손님·목록 썸네일에 표시</small>
            <button type="button" className="bmedia__link" disabled={busy} onClick={() => posterRef.current?.click()}>
              사진 직접 올리기
            </button>
            <input ref={posterRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={(e) => (pickPoster(e.target.files?.[0]), (e.target.value = ''))} />
          </div>
        </div>
      )}

      {picking && kind === 'video' && (
        <div className="bmedia__picker">
          <video
            ref={pickerRef}
            src={localSrc[video] ?? video}
            crossOrigin="anonymous"
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime = frameTime
            }}
          />
          <label className="bmedia__range">
            <span>{formatDuration(frameTime)}</span>
            <input
              type="range"
              min="0"
              max={Number.isFinite(duration) ? duration : 0}
              step="0.1"
              value={frameTime}
              aria-label="대표 장면 위치"
              onChange={(e) => {
                const t = Number(e.target.value)
                setFrameTime(t)
                if (pickerRef.current) pickerRef.current.currentTime = t
              }}
            />
            <span>{formatDuration(duration)}</span>
          </label>
          <div className="bmedia__actions">
            <button type="button" className="admin-btn admin-btn--primary" disabled={busy} onClick={savePickedFrame}>
              이 장면으로 정하기
            </button>
            <button type="button" className="admin-btn" disabled={busy} onClick={() => setPicking(false)}>
              닫기
            </button>
          </div>
        </div>
      )}

      <small>
        사진·영상·GIF {MAX_VIDEO_MB}MB까지 · 영상은 10~15초 가로 720p 추천
      </small>

      {/* 자주 안 쓰는 방법은 접어 둡니다. */}
      <details className="bmedia__more">
        <summary>준비된 사진 고르기 · 주소로 넣기</summary>
        <label className="admin-field">
          <span>준비된 사진</span>
          <select
            className="admin-select"
            value={images.includes(editing.image) ? editing.image : ''}
            onChange={(e) => e.target.value && setEditing((x) => ({ ...x, image: e.target.value, video: '' }))}
          >
            <option value="">고르기</option>
            {images.map((src) => (
              <option key={src} value={src}>
                {src.replace('/images/', '')}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>사진(대표 사진) 주소</span>
          <input
            className="admin-input"
            value={editing.image}
            onChange={(e) => setEditing((x) => ({ ...x, image: e.target.value }))}
            placeholder="/images/farm-apple.jpg 또는 https://…"
          />
        </label>
        <label className="admin-field">
          <span>영상·GIF 주소 (선택)</span>
          <input
            className="admin-input"
            value={video}
            onChange={(e) => setEditing((x) => ({ ...x, video: e.target.value }))}
            placeholder="/videos/harvest.mp4 또는 https://…"
          />
          <small>외부 영상은 위 사진 주소도 함께</small>
        </label>
      </details>
    </div>
  )
}
