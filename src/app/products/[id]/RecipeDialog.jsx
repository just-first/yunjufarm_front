'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from '@/components/Icons.jsx'

// 상품 상세의 요리를 누르면 뜨는 레시피 창. /api/recipes에서 받아 옵니다.
// 처음 여는 요리는 AI가 쓰고 저장하느라 10초쯤 걸리고, 다음부터는 저장된 레시피가 바로 뜹니다.

export default function RecipeDialog({ slug, title, onClose }) {
  const [state, setState] = useState({ loading: true, recipe: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/recipes?${new URLSearchParams({ product: slug, title })}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null)
        if (!res.ok || !data?.recipe) throw new Error(data?.error ?? '레시피를 불러오지 못했어요.')
        setState({ loading: false, recipe: data.recipe, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ loading: false, recipe: null, error: error.message })
      })
    return () => controller.abort()
  }, [slug, title])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const { loading, recipe, error } = state
  const meta = recipe && [recipe.cook_minutes && `약 ${recipe.cook_minutes}분`, recipe.difficulty].filter(Boolean).join(' · ')

  // 상단바의 backdrop-filter가 fixed 요소의 기준이 되어 창이 잘리므로 body에 직접 그립니다. (LoginModal과 같음)
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal--wide recipe" role="dialog" aria-modal="true" aria-labelledby="recipe-title" aria-busy={loading}>
        <button type="button" className="modal__close" onClick={onClose} aria-label="닫기">
          <CloseIcon />
        </button>
        <h2 id="recipe-title">{title}</h2>

        {loading && (
          <p className="recipe__loading" role="status">
            레시피를 불러오고 있어요… 처음 여는 레시피는 10초쯤 걸려요.
          </p>
        )}
        {error && (
          <p className="recipe__error" role="alert">
            {error}
          </p>
        )}

        {recipe && (
          <>
            {recipe.summary && <p className="recipe__summary">{recipe.summary}</p>}
            {meta && <p className="recipe__meta">{meta}</p>}
            {recipe.image_url && <img className="recipe__image" src={recipe.image_url} alt={`${title} 완성 사진`} />}

            {recipe.ingredients?.length > 0 && (
              <>
                <h3>재료 (2인분)</h3>
                <ul className="recipe__ingredients">
                  {recipe.ingredients.map((i) => (
                    <li key={`${i.name}-${i.amount}`}>
                      <span>{i.name}</span>
                      <span>{i.amount}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h3>만드는 법</h3>
            <ol className="recipe__steps">
              {recipe.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>

            {recipe.source === 'ai' && <p className="recipe__source">AI가 쓴 참고 레시피예요. 입맛에 맞게 조절해 주세요.</p>}
            {recipe.source === 'public' && recipe.source_note && <p className="recipe__source">출처: {recipe.source_note}</p>}
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
