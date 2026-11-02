// 없는 API 주소로 오면 HTML 404 페이지 대신 JSON으로 답합니다.
// 화면 코드는 JSON의 error를 읽으므로 형식을 맞추고, 실제 라우트는 이 파일보다 먼저 잡힙니다.

const notFound = () => Response.json({ error: '없는 API 주소입니다.' }, { status: 404 })

export const GET = notFound
export const POST = notFound
export const PUT = notFound
export const PATCH = notFound
export const DELETE = notFound
