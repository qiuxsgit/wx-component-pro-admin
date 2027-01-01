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

import type { UploadForm, PublicSite } from './types'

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
  /** 禁止重定向重提写请求，HTTP 异常视为结果未知。 */
  redirect?: 'error'
  signal?: AbortSignal
  cache?: 'no-store'
}

type FetchOptions = RequestOptions & { credentials?: RequestCredentials }

function notifySessionError(envelope: Envelope<unknown>, opts: RequestOptions) {
  if (opts.silentSession) return
  if (envelope.code === 401) sessionHandlers.onUnauthorized?.()
  else if (envelope.code === 403 && envelope.subCode === 40304) sessionHandlers.onNotInitialized?.()
}

async function rawFetch(
  method: string,
  path: string,
  body: unknown,
  opts: FetchOptions,
): Promise<Response> {
  const form = body instanceof FormData ? body : undefined
  try {
    return await fetch(path, {
      method,
      // 会话是 HttpOnly Cookie，同源部署下带上即可；前端不持有任何令牌。
      credentials: opts.credentials ?? 'same-origin',
      headers: body === undefined || form ? undefined : { 'Content-Type': 'application/json' },
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: opts.signal,
      redirect: opts.redirect,
      cache: opts.cache,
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
  opts: FetchOptions = {},
): Promise<T> {
  const res = await rawFetch(method, path, body, opts)

  if (opts.redirect === 'error' && !res.ok) throw new ApiError(0, '请求结果无法确认')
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

  if (opts.redirect === 'error' && envelope.subCode === 50203) throw new ApiError(0, '请求结果无法确认')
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
  return request<T>('GET', API_BASE + path, undefined, opts)
}

export function apiPost<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('POST', API_BASE + path, body, opts)
}

export function apiPut<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('PUT', API_BASE + path, body, opts)
}

export function apiPatch<T>(path: string, body: unknown, opts?: RequestOptions): Promise<T> {
  return request<T>('PATCH', API_BASE + path, body, opts)
}

export function apiDelete<T>(path: string, opts?: RequestOptions): Promise<T> {
  return request<T>('DELETE', API_BASE + path, undefined, opts)
}

export function apiGetPublicSite(signal: AbortSignal): Promise<PublicSite> {
  return request('GET', '/api/public/v1/site', undefined, { credentials: 'omit', silentSession: true, signal })
}

export async function uploadFile(token: UploadForm, file: File, signal?: AbortSignal): Promise<string> {
  const timeout = AbortSignal.timeout(30_000)
  const media = file.type === 'video/mp4' ? '视频' : '图片'
  const form = new FormData()
  for (const [name, value] of Object.entries(token.fields)) form.append(name, value)
  form.append('file', file)

  let response: Response
  let body: string
  try {
    response = await fetch(token.url, {
      method: 'POST',
      credentials: 'omit',
      body: form,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    body = await response.text()
  } catch {
    throw new ApiError(0, `${media}上传连接失败或超时，请重试`)
  }
  if (!response.ok) throw new ApiError(0, `${media}上传失败，请重试`)

  if (token.provider === 'oss') return token.fields.key

  // JSON.parse 会舍入大整数。在解析前只给 val 的十进制数字加引号。
  // 先匹配完整的 JSON 字符串，避免误改消息文字里的内容。
  const withStringID = body.replace(
    /("(?:[^"\\]|\\.)*")(?:(\s*:\s*)(0|[1-9]\d*)(?=\s*[,}]))?/g,
    (match, property: string, separator?: string, digits?: string) =>
      property === '"val"' && digits !== undefined ? `${property}${separator}"${digits}"` : match,
  )
  let result: { code?: number; data?: { val?: unknown } } | null
  try {
    result = JSON.parse(withStringID)
  } catch {
    throw new ApiError(0, `${media}上传返回了无效响应，请重试`)
  }
  if (result?.code !== 0) throw new ApiError(0, '图床拒绝了这次上传，请重试')

  const fileID = result.data?.val
  if (typeof fileID !== 'string' || !/^[1-9]\d*$/.test(fileID)) {
    throw new ApiError(0, '图床没有返回有效的文件标识，请重试')
  }
  return fileID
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
  const res = await rawFetch('GET', API_BASE + path, undefined, opts)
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

/** 私有存储的签名地址不走管理端会话，也不跟随重定向。 */
export async function downloadImage(url: string, signal: AbortSignal): Promise<Blob> {
  const response = await rawFetch('GET', url, undefined, {
    credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
  })
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) {
    throw new ApiError(0, '图片下载失败')
  }
  return response.blob()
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
