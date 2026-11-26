// 상품·농가 사진 올리기 (/api/products/images). fetch는 올리는 진행률을 알 수 없어서 XMLHttpRequest를 씁니다.
// onProgress(0~1): 보낸 양 / 전체. 화면에 진행 막대를 그릴 때 씁니다.

/**
 * @param {{blob: Blob, farmerId: string|number, name?: string, onProgress?: (ratio: number) => void}} args
 * @returns {Promise<string>} 올린 사진 주소
 */
export function uploadImage({ blob, farmerId, name = 'photo.jpg', onProgress }) {
  const body = new FormData()
  body.append('file', new File([blob], name, { type: 'image/jpeg' }))
  body.append('farmerId', String(farmerId))
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/products/images')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      let data = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        // 응답이 JSON이 아니면 아래에서 실패로 처리합니다.
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) resolve(data.url)
      else reject(new Error(data?.error ?? '사진을 올리지 못했어요.'))
    }
    xhr.onerror = () => reject(new Error('인터넷 연결이 끊겨 사진을 올리지 못했어요.'))
    xhr.send(body)
  })
}
