import { useEffect, useState } from 'react'

// 부가세 자료 화면(관리자·판매자)이 같이 쓰는 불러오기.

/** endpoint?period=... 를 읽습니다. 기간을 바꾸면 다시 읽고, 늦게 온 이전 응답은 버립니다. */
export function useVatReport(endpoint, period) {
  const [state, setState] = useState({ period: null, data: null, error: '' })
  useEffect(() => {
    let alive = true
    fetch(`${endpoint}?period=${encodeURIComponent(period)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? `불러오지 못했어요. (${res.status})`)
        return body
      })
      .then((data) => alive && setState({ period, data, error: '' }))
      .catch((e) => alive && setState({ period, data: null, error: e.message }))
    return () => {
      alive = false
    }
  }, [endpoint, period])
  return { ...state, loading: state.period !== period }
}

/** 과세 + 면세 + 미지정 */
export const vatSum = (b) => b.taxable + b.taxFree + b.unknown
