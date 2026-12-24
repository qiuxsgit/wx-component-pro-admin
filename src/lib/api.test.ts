import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { API_BASE, ApiError, apiGet, apiGetImage, apiPost, setSessionHandlers, toQuery, uploadFile } from './api'

/** 造一个 fetch 桩，返回给定信封。服务端 HTTP 状态恒 200，这里默认也如此。 */
function stubEnvelope(envelope: unknown, httpStatus = 200) {
  const spy = vi.fn(async () => new Response(JSON.stringify(envelope), { status: httpStatus }))
  vi.stubGlobal('fetch', spy)
  return spy
}

beforeEach(() => {
  setSessionHandlers({})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('信封解包', () => {
  it('code 200 时返回 data', async () => {
    stubEnvelope({ code: 200, data: { initialized: true } })

    await expect(apiGet('/setup/status')).resolves.toEqual({ initialized: true })
  })

  it('code 201 也算成功', async () => {
    stubEnvelope({ code: 201, data: { id: '7' } })

    await expect(apiPost('/whatever')).resolves.toEqual({ id: '7' })
  })

  it('NoData 的 data:null 原样返回，不当成失败', async () => {
    stubEnvelope({ code: 200, data: null })

    await expect(apiPost('/auth/logout')).resolves.toBeNull()
  })

  it('请求打在 /api/admin/v1 前缀上并带同源 Cookie', async () => {
    const spy = stubEnvelope({ code: 200, data: {} })

    await apiPost('/auth/login', { username: 'a' })

    expect(spy).toHaveBeenCalledTimes(1)
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${API_BASE}/auth/login`)
    expect(init.credentials).toBe('same-origin')
    expect(init.body).toBe('{"username":"a"}')
  })
})

describe('失败映射', () => {
  it('4xx 信封转成带 message 与 requestId 的 ApiError', async () => {
    stubEnvelope({ code: 400, message: 'appid 格式不合法', requestId: 'rid-1' })

    const err = await apiGet('/authorizers/!!').catch((e: unknown) => e)

    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe(400)
    expect((err as ApiError).message).toBe('appid 格式不合法')
    expect((err as ApiError).requestId).toBe('rid-1')
  })

  it('fetch 抛错转成 code 0 的传输层错误', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    const err = (await apiGet('/auth/me').catch((e: unknown) => e)) as ApiError

    expect(err).toBeInstanceOf(ApiError)
    expect(err.isTransport).toBe(true)
  })

  it('非 JSON 响应（Nginx 错误页）也转成传输层错误而不是崩掉', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>502</html>', { status: 502 })),
    )

    const err = (await apiGet('/auth/me').catch((e: unknown) => e)) as ApiError

    expect(err.isTransport).toBe(true)
    expect(err.message).toContain('502')
  })

  it('信封缺 code 时报格式错误，不把 undefined 当成功', async () => {
    stubEnvelope({ hello: 'world' })

    await expect(apiGet('/auth/me')).rejects.toBeInstanceOf(ApiError)
  })

  it('AbortError 原样抛出，不伪装成传输层失败', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('aborted', 'AbortError')
      }),
    )

    const err = await apiGet('/auth/me').catch((e: unknown) => e)

    expect(err).toBeInstanceOf(DOMException)
  })
})

describe('会话分流', () => {
  it('401 触发 onUnauthorized（跳登录）', async () => {
    const onUnauthorized = vi.fn()
    const onNotInitialized = vi.fn()
    setSessionHandlers({ onUnauthorized, onNotInitialized })
    stubEnvelope({ code: 401, message: '未登录' })

    await expect(apiGet('/authorizers')).rejects.toBeInstanceOf(ApiError)

    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(onNotInitialized).not.toHaveBeenCalled()
  })

  // 403 与 401 必须分开：未初始化时库里根本没有管理员账号，
  // 跳登录页等于把人送到一个永远登不进去的地方（设计 §5.1）。
  it('40304 触发 onNotInitialized（跳 setup 向导）', async () => {
    const onUnauthorized = vi.fn()
    const onNotInitialized = vi.fn()
    setSessionHandlers({ onUnauthorized, onNotInitialized })
    stubEnvelope({ code: 403, subCode: 40304, message: '系统尚未初始化，请先完成初始化' })

    await expect(apiGet('/platform/status')).rejects.toBeInstanceOf(ApiError)

    expect(onNotInitialized).toHaveBeenCalledTimes(1)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it.each([apiGet, apiGetImage])('权限不足保留 40301 且不跳初始化向导', async (request) => {
    const onNotInitialized = vi.fn()
    setSessionHandlers({ onNotInitialized })
    vi.stubGlobal('fetch', vi.fn(async () =>
      Response.json({ code: 403, subCode: 40301, message: '没有权限' }),
    ))

    await expect(request('/admin-users')).rejects.toMatchObject({ code: 403, subCode: 40301 })
    expect(onNotInitialized).not.toHaveBeenCalled()
  })

  it('silentSession 时两个回调都不触发（否则引导探测会自跳成死循环）', async () => {
    const onUnauthorized = vi.fn()
    const onNotInitialized = vi.fn()
    setSessionHandlers({ onUnauthorized, onNotInitialized })
    stubEnvelope({ code: 401, message: '未登录' })

    await expect(apiGet('/auth/me', { silentSession: true })).rejects.toBeInstanceOf(ApiError)

    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(onNotInitialized).not.toHaveBeenCalled()
  })

  it('其它错误码不触发任何会话回调', async () => {
    const onUnauthorized = vi.fn()
    const onNotInitialized = vi.fn()
    setSessionHandlers({ onUnauthorized, onNotInitialized })
    stubEnvelope({ code: 429, message: '尝试过于频繁，请稍后再试' })

    await expect(apiPost('/auth/login', {})).rejects.toBeInstanceOf(ApiError)

    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(onNotInitialized).not.toHaveBeenCalled()
  })
})

describe('toQuery', () => {
  it('跳过 undefined 与空串，无参数时返回空串', () => {
    expect(toQuery({ a: undefined, b: '' })).toBe('')
    expect(toQuery({ limit: 50, offset: 0, info_type: '' })).toBe('?limit=50&offset=0')
  })
})

describe('文件直传', () => {
  const token = {
    provider: 'gfs' as const, url: 'https://gfs.example.com/v1/upload', ticket: 'fixture',
    fields: { appId: 'wxcp', policy: 'policy', signature: 'signature', timestamp: '10', expire: '20', nonce: 'nonce' },
  }

  it.each(['9007199254740993', '"9007199254740993"'])('无损读取 GFS 文件标识 %s', async (literal) => {
    const spy = vi.fn(async (_url: string, _init: RequestInit) => new Response(
      `{"code":0,"msg":"描述包含 \\"val\\": 123","data":{"val":${literal}}}`,
    ))
    vi.stubGlobal('fetch', spy)
    const file = new File(['png'], 'brand.png', { type: 'image/png' })

    await expect(uploadFile(token, file)).resolves.toBe('9007199254740993')

    const [url, init] = spy.mock.calls[0]
    expect(url).toBe('https://gfs.example.com/v1/upload')
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit' })
    expect(init.headers).toBeUndefined()
    expect(Object.fromEntries((init.body as FormData).entries())).toEqual({
      file, appId: 'wxcp', policy: 'policy', signature: 'signature', timestamp: '10', expire: '20', nonce: 'nonce',
    })
  })
})

it('OSS 直传使用签发字段，文件最后提交，204 空响应返回对象键', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetch)
  const file = new File(['png'], 'brand.png', { type: 'image/png' })
  const fields = { key: 'wxcp/icon.png', policy: 'policy', 'x-oss-signature': 'signed' }
  const result = await uploadFile({ provider: 'oss', url: 'https://files.example.com', ticket: 'test', fields }, file)
  expect(result).toBe(fields.key)
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('https://files.example.com')
  expect(init.credentials).toBe('omit')
  expect([...(init.body as FormData).keys()]).toEqual([...Object.keys(fields), 'file'])
})
