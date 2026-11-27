// Next의 NextRequest처럼 request.cookies.get()이 되는 요청 (쿠키는 비어 있거나 주어진 값)
export function nextRequest(url, { cookies = {}, ...init } = {}) {
  const req = new Request(new URL(url, 'http://localhost'), init)
  Object.defineProperty(req, 'cookies', {
    value: { get: (name) => (name in cookies ? { name, value: cookies[name] } : undefined), getAll: () => [] },
  })
  return req
}

/** Next 16 라우트의 두 번째 인자 ({ params: Promise }) */
export const routeContext = (params = {}) => ({ params: Promise.resolve(params) })
