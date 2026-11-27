// 글자 크기 단계. 크기 값(%)은 globals.css의 html[data-font-size] 규칙에 있습니다.
export const FONT_SIZE_KEY = 'yunju-font-size'
// 글자 크기가 바뀌었다고 알리는 브라우저 이벤트 이름 (FontSizeFab이 듣습니다)
export const FONT_SIZE_EVENT = 'yunju-font-size'

export const FONT_SIZES = [
  { value: 'normal', label: '보통' },
  { value: 'large', label: '크게' },
  { value: 'xlarge', label: '아주 크게' },
]

// 화면을 그리기 전에 실행되는 짧은 스크립트(layout.jsx <head>).
// 저장된 값이 정해진 값일 때만 붙여, localStorage를 누가 바꿔도 이상한 값이 들어가지 않습니다.
export const FONT_SIZE_BOOT = `try{var s=localStorage.getItem('${FONT_SIZE_KEY}');if(s==='large'||s==='xlarge')document.documentElement.dataset.fontSize=s}catch(e){}`
