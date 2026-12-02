import type { Tone } from '@/components/ui/badge'

/** 账号类型：来自 wxopen 的判定 —— 有 MiniProgramInfo 即小程序，否则公众号。 */
export const ACCOUNT_TYPE_MP = 1
export const ACCOUNT_TYPE_MINI = 2

export function accountTypeLabel(t: number): string {
  if (t === ACCOUNT_TYPE_MINI) return '小程序'
  if (t === ACCOUNT_TYPE_MP) return '公众号'
  return `未知(${t})`
}

/** 授权状态。0 是要人动手的状态（商户须重新授权），故用红。 */
export function authStatusView(s: number): { label: string; tone: Tone } {
  return s === 1
    ? { label: '授权中', tone: 'ok' }
    : { label: '授权已失效', tone: 'bad' }
}

/** 回调来源。分类标签，不表达健康状态，故用 neutral。 */
export function callbackSourceLabel(s: number): string {
  if (s === 1) return '服务商全局'
  if (s === 2) return '授权方'
  return `未知(${s})`
}

export const PROCESS_RECEIVED = 0
export const PROCESS_SUCCEEDED = 1
export const PROCESS_FAILED = 2
export const PROCESS_SKIPPED = 3

export function processStatusView(s: number): { label: string; tone: Tone } {
  switch (s) {
    case PROCESS_SUCCEEDED:
      return { label: '成功', tone: 'ok' }
    case PROCESS_FAILED:
      return { label: '失败', tone: 'bad' }
    case PROCESS_RECEIVED:
      // 「刚收到、还没处理完」。停在这个状态的老行也可能是某实例崩了留下的残行 ——
      // 那种要靠 received_at 偏早筛出来走回放。
      return { label: '已接收', tone: 'idle' }
    case PROCESS_SKIPPED:
      // 「已落库，**明确决定不处理**」：未注册的回调类型、未配置下推地址、下推已停用。
      // 灰而不是橙：多数情况下它本来就不该被处理。**理由在 process_error 里**，
      // 那一格此时存的不是错误 —— 界面上不要染成红色。
      return { label: '跳过', tone: 'idle' }
    default:
      return { label: `未知(${s})`, tone: 'idle' }
  }
}

/**
 * 服务端已注册处理器的 InfoType（bootstrap/assemble.go 的 build）。
 * 列表筛选下拉只列这四个 —— 其余类型仍会落库，用 appid/状态筛即可。
 */
export const KNOWN_INFO_TYPES = [
  { value: 'component_verify_ticket', label: 'ticket 推送' },
  { value: 'authorized', label: '新增授权' },
  { value: 'updateauthorized', label: '更新授权' },
  { value: 'unauthorized', label: '取消授权' },
] as const

export function infoTypeLabel(t: string): string {
  return KNOWN_INFO_TYPES.find((x) => x.value === t)?.label ?? ''
}

/** 授权事件：这三类失败意味着该次授权可能永久丢失，是要盯的（设计 §12）。 */
export const AUTH_INFO_TYPES = ['authorized', 'updateauthorized']

/** 公众号服务类型（微信 service_type_info）。 */
export function serviceTypeLabel(t: number): string {
  switch (t) {
    case 0:
      return '订阅号'
    case 1:
      return '订阅号（由历史老帐号升级）'
    case 2:
      return '服务号'
    default:
      return `—`
  }
}

/** 认证类型（微信 verify_type_info）。-1 表示未认证。 */
export function verifyTypeLabel(t: number): string {
  switch (t) {
    case -1:
      return '未认证'
    case 0:
      return '微信认证'
    case 1:
      return '新浪微博认证'
    case 2:
      return '腾讯微博认证'
    case 3:
      return '已资质认证，名称未认证'
    case 4:
      return '已资质认证，名称未认证（新浪微博认证）'
    case 5:
      return '已资质认证，名称未认证（腾讯微博认证）'
    default:
      return `—`
  }
}

// ---------------------------------------------------------------- 代码模板

/** 代码模板类型：0 普通模板 / 1 标准模板。分类标签，不表达健康状态。 */
export function templateTypeLabel(t: number): string {
  if (t === 1) return '标准模板'
  if (t === 0) return '普通模板'
  return `未知(${t})`
}

// ---------------------------------------------------------------- 令牌申请审计

export const CALLER_DOWNSTREAM = 1
export const CALLER_ADMIN = 2
export const CALLER_SYSTEM = 3

/** 审计主体类型。分类标签，不表达健康状态。 */
export function callerKindLabel(k: number): string {
  switch (k) {
    case CALLER_DOWNSTREAM:
      return '下游服务'
    case CALLER_ADMIN:
      return '管理员'
    case CALLER_SYSTEM:
      return '本服务'
    default:
      return `未知(${k})`
  }
}

export const TOKEN_COMPONENT = 1
export const TOKEN_AUTHORIZER = 2

/** 令牌类型。 */
export function tokenKindLabel(k: number): string {
  if (k === TOKEN_COMPONENT) return '服务商令牌'
  if (k === TOKEN_AUTHORIZER) return '授权方令牌'
  return `未知(${k})`
}

export const AUDIT_ISSUE = 1
export const AUDIT_FORCE_REFRESH = 2
export const AUDIT_FETCH = 3

/**
 * 审计动作。
 *
 * [重要] 3 是「向微信取号」而非「自动刷新」：人工作废也走同一条取号路径，
 * 所以管理员点一次作废会落两行（一行 2 记「谁申请了作废」，一行 3 记
 * 「令牌确实重取了」），两者可能一成一败。叫「自动」会与前者对不上账。
 */
export function auditActionLabel(a: number): string {
  switch (a) {
    case AUDIT_ISSUE:
      return '取用'
    case AUDIT_FORCE_REFRESH:
      return '人工作废重取'
    case AUDIT_FETCH:
      return '向微信取号'
    default:
      return `未知(${a})`
  }
}

/**
 * 审计结果。
 *
 * [重要] 只分成败两档。result_code 分属三套命名空间（/inner 的 1001-1004、
 * 管理端的 HTTP 码、取号失败的 1、panic 的 -1），逐码翻译既做不对也没必要 ——
 * 具体原因在 fail_reason 里。
 */
export function auditResultView(code: number): { label: string; tone: Tone } {
  return code === 0 ? { label: '成功', tone: 'ok' } : { label: '失败', tone: 'bad' }
}

/** 下游没带 X-Caller 头时服务端记下的值。界面上要把它与真实服务名区分开。 */
export const CALLER_UNKNOWN = 'unknown'
