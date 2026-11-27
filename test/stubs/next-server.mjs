// next/server 가짜. after()에 넘긴 일은 globalThis.__after에 모아 두고, 시험이 직접 실행합니다.
globalThis.__after ??= []
export const after = (fn) => void globalThis.__after.push(fn)
export const connection = async () => {}

export class NextResponse extends Response {
  constructor(body, init) {
    super(body, init)
    const jar = new Map()
    this.cookies = { set: (name, value, options) => jar.set(name, { value, options }), get: (name) => jar.get(name), all: () => jar }
  }
  static json(data, init = {}) {
    const headers = new Headers(init.headers)
    headers.set('content-type', 'application/json')
    return new NextResponse(JSON.stringify(data), { ...init, headers })
  }
}
