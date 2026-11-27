// 사진 올리기. fetch는 올리는 진행률을 알 수 없어서 XMLHttpRequest를 씁니다.
// onProgress(0~1): 보낸 양 / 전체. 화면에 진행 막대를 그릴 때 씁니다.

/**
 * 폼을 보내고 JSON 응답을 돌려줍니다. 실패하면 서버 문구로 Error를 던집니다.
 * @param {{endpoint: string, form: FormData, onProgress?: (ratio: number) => void}} args
 * @returns {Promise<any>}
 */
export function sendForm({ endpoint, form, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', endpoint)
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
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) resolve(data)
      else reject(new Error(data?.error ?? '사진을 올리지 못했어요.'))
    }
    xhr.onerror = () => reject(new Error('인터넷 연결이 끊겨 사진을 올리지 못했어요.'))
    xhr.send(form)
  })
}

/**
 * 판매자 상품·농가 사진 (/api/products/images)
 * @param {{blob: Blob, farmerId: string|number, name?: string, onProgress?: (ratio: number) => void}} args
 * @returns {Promise<string>} 올린 사진 주소
 */
export async function uploadImage({ blob, farmerId, name = 'photo.jpg', onProgress }) {
  const form = new FormData()
  form.append('file', new File([blob], name, { type: 'image/jpeg' }))
  form.append('farmerId', String(farmerId))
  return (await sendForm({ endpoint: '/api/products/images', form, onProgress })).url
}
