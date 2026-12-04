/**
 * [重要] 本模块是整个前端**唯一**碰 fetch 的地方（设计 §11）。
 *
 * 它负责三件别处不该再做一遍的事：
 *   1. 解标准信封 —— 服务端 HTTP 状态恒 200，真实语义码在 body.code 里
 *   2. 把 code != 200/201 统一转成 ApiError
 *   3. 401 跳登录、40304 跳初始化向导
 *
 * ESLint 用 no-restricted-globals 挡住业务代码里的裸 fetch，只有本文件与测试豁免。
 */

export const API_BASE = '/api/admin/v1'

/** 服务端标准信封。成功与失败是两种形状，用 code 分辨。 */
interface Envelope<T> {
  code: number
  subCode?: number
  data?: T
  message?: string
  requestId?: string
}

/**
 * ApiError 是本层唯一的失败类型。
 * code 语义：0=网络/协议层失败（没拿到信封），其余为服务端信封里的码。
 */
export class ApiError extends Error {
  readonly code: number
  readonly requestId: string
  readonly subCode?: number

  constructor(code: number, message: string, requestId = '', subCode?: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.requestId = requestId
    this.subCode = subCode
  }

  /** 没拿到信封（服务没起、Nginx 502、返回了 HTML）。 */
  get isTransport() {
    return this.code === 0
  }
}

export interface SessionHandlers {
  /** 401：会话失效或未登录。 */
  onUnauthorized?: () => void
  /** 40304：系统尚未初始化。 */
  onNotInitialized?: () => void
}

let sessionHandlers: SessionHandlers = {}

/** 由 App 在挂载时注入路由跳转。api 层不 import 路由，避免反向依赖。 */
export function setSessionHandlers(h: SessionHandlers) {
  sessionHandlers = h
}

export interface RequestOptions {
  /**
   * 跳过 401/403 的全局跳转。
   *
   * [重要] 引导探测（/setup/status、/auth/me）与登录页必须打开它：
   * 那些请求本来就预期会 401，让全局跳转接手会变成"跳登录页 → 登录页探测 →
   * 又 401 → 又跳"的自循环。
   */
  silentSession?: boolean
  signal?: AbortSignal
}

function notifySessionError(envelope: Envelope<unknown>, opts: RequestOptions) {
  if (opts.silentSession) return
  if (envelope.code === 401) sessionHandlers.onUnauthorized?.()
  else if (envelope.code === 403 && envelope.subCode === 40304) sessionHandlers.onNotInitialized?.()
}

async function rawFetch(
  method: string,
  path: string,
  body: unknown,
  opts: RequestOptions,
): Promise<Response> {
  try {
    return await fetch(API_BASE + path, {
      method,
      // 会话是 HttpOnly Cookie，同源部署下带上即可；前端不持有任何令牌。
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: opts.signal,
    })
  } catch (err) {
    // 取消不是失败，原样抛出交给调用方（TanStack Query 会识别它）。
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, '网络或服务不可达，请确认服务端正在运行')
  }
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const res = await rawFetch(method, path, body, opts)

  const text = await res.text()
  let envelope: Envelope<T>
  try {
    envelope = JSON.parse(text) as Envelope<T>
  } catch {
    // 典型场景：Nginx 502 的 HTML 错误页、路由没挂上的 gin 404。
    throw new ApiError(0, `服务返回了非预期的响应（HTTP ${res.status}）`)
  }
  if (typeof envelope?.code !== 'number') {
    throw new ApiError(0, '响应信封格式不正确')
  }

  if (envelope.code === 200 || envelope.code === 201) {
    return envelope.data as T
  }

  notifySessionError(envelope, opts)

  throw new ApiError(
    envelope.code,
    envelope.message || `请求失败（code ${envelope.code}）`,
    envelope.requestId ?? '',
    envelope.subCode,
  )
}

export function apiGet<T>(path: string, opts?: RequestOptions): Promise<T> {
  return request<T>('GET', path, undefined, opts)
}

export function apiPost<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('POST', path, body, opts)
}

export function apiPut<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('PUT', path, body, opts)
}

export function apiPatch<T>(path: string, body: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('PATCH', path, body, opts)
}

export function apiDelete<T>(path: string, opts?: RequestOptions): Promise<T> {
  return request<T>('DELETE', path, undefined, opts)
}

/**
 * 取一张图片并转成 data URL。
 *
 * 只有体验版二维码走这条路：它是服务端唯一不套信封的成功响应。
 * **失败时服务端仍回 JSON 信封**，所以这里必须先看 Content-Type 再决定怎么读 ——
 * 直接当图片用的话，一次失败在 <img> 里只是一张破图，什么线索都没有。
 *
 * 用 data URL 而不是 URL.createObjectURL：后者要手动 revoke，
 * 一个二维码几十 KB，省掉那条生命周期比省那点内存值。
 */
export async function apiGetImage(path: string, opts: RequestOptions = {}): Promise<string> {
  const res = await rawFetch('GET', path, undefined, opts)
  const contentType = res.headers.get('Content-Type') ?? ''

  if (contentType.includes('application/json')) {
    const envelope = (await res.json()) as Envelope<unknown>
    notifySessionError(envelope, opts)
    throw new ApiError(
      envelope.code ?? 0,
      envelope.message || '获取图片失败',
      envelope.requestId ?? '',
      envelope.subCode,
    )
  }

  const blob = await res.blob()
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new ApiError(0, '图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

/** 把 unknown 的异常收成一句可展示的话。组件里不要各自 try/catch 再猜类型。 */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return '未知错误'
}

/** 把查询参数拼成 query string，跳过 undefined 与空串。 */
export function toQuery(params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue
    usp.set(k, String(v))
  }
  const s = usp.toString()
  return s ? `?${s}` : ''
}
