// 메인 배너 영상 칸에는 mp4·webm 영상이나 GIF가 들어옵니다. GIF는 <video>로 못 틀어서 <img>로 그립니다.
export const isGif = (url) => /\.gif($|[?#])/i.test(url ?? '')
