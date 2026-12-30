import type { RegistrationAttempt } from '@/lib/types'

export const methods = { enterprise: '企业注册', personal: '个人注册', official: '复用公众号主体' }

export const statuses = {
  awaiting_confirmation: { label: '等待核验', tone: 'warn' },
  processing: { label: '微信处理中', tone: 'warn' },
  unknown: { label: '结果待核实', tone: 'warn' },
  authorize_existing: { label: '待授权', tone: 'warn' },
  contact_platform: { label: '归属待核对', tone: 'warn' },
  succeeded: { label: '已加入', tone: 'ok' },
  failed: { label: '注册失败', tone: 'bad' },
  expired: { label: '已过期', tone: 'idle' },
  cancelled: { label: '已取消', tone: 'idle' },
} as const

export function stage(attempt: RegistrationAttempt) {
  return attempt.status === 'partial' ? attempt.recovery ?? 'contact_platform' : attempt.status
}

export const selectClass = 'h-9 rounded-md border border-border-strong bg-bg px-2 text-[13px]'
