/** 时间与数值的展示格式。全站只在这里定，避免同一个时刻在两页长得不一样。 */

const pad = (n: number) => String(n).padStart(2, '0')

/** 兼容仍返回完整手机号的旧服务端。 */
export function formatMaskedPhone(phone: string): string {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')
}

/**
 * 本地时区的 `YYYY-MM-DD HH:mm:ss`。
 *
 * 刻意不用 toLocaleString：它在不同浏览器/语言下会给出不同分隔符，
 * 而时间戳是要用眼睛逐字符比对的内容（设计 §7）。
 */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

/**
 * 秒级 unix 时间戳（微信接口的时间字段都是这种）转展示格式。
 *
 * 0 与负值当"没有这个时刻"，返回破折号 —— 微信对没填的时间字段就是回 0。
 */
export function formatUnixTime(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '—'
  return formatTime(new Date(sec * 1000).toISOString())
}

/** 相对时刻，如「3 分钟前」「2 小时后」。用于 ticket 与令牌到期这类"还剩多久"。 */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '—'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '—'

  const deltaMs = t - Date.now()
  const future = deltaMs > 0
  const abs = Math.abs(deltaMs)
  const suffix = future ? '后' : '前'

  const min = Math.floor(abs / 60_000)
  if (min < 1) return future ? '即将' : '刚刚'
  if (min < 60) return `${min} 分钟${suffix}`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour} 小时${suffix}`
  return `${Math.floor(hour / 24)} 天${suffix}`
}

/** 时刻 + 相对量，如 `2026-08-16 10:02:11（3 分钟前）`。 */
export function formatTimeWithRelative(iso: string | null | undefined): string {
  if (!iso) return '—'
  return `${formatTime(iso)}（${formatRelative(iso)}）`
}

/** 判断一个到期时刻是否已过。 */
export function isExpired(iso: string | null | undefined): boolean {
  if (!iso) return true
  const t = new Date(iso).getTime()
  return Number.isNaN(t) || t <= Date.now()
}
