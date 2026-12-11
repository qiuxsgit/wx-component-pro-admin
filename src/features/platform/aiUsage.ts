import type { AIUsageFilter, AIUsageSource } from '@/lib/types'

const day = 24 * 60 * 60 * 1000
const currencyScale = 10n ** 14n

export function initialAIUsageFilter(): AIUsageFilter {
  const today = Date.now() + 8 * 60 * 60 * 1000
  return {
    start: new Date(today - 6 * day).toISOString().slice(0, 10),
    end: new Date(today).toISOString().slice(0, 10),
  }
}

export const usageSources: Record<AIUsageSource, string> = {
  official: '官方',
  estimated: '估算',
  reconciled: '人工核对',
  unknown: '未知',
}

export function countLabel(value: number | string | null): string {
  return value === null ? '—' : BigInt(value).toLocaleString('zh-CN')
}

export function costLabel(value: string | null): string {
  if (value === null) return '—'
  const [integer, fraction = ''] = value.split('.')
  return `¥${countLabel(integer)}.${fraction.replace(/0+$/, '').padEnd(2, '0')}`
}

export function costUnits(value: string): bigint {
  const [integer, fraction = ''] = value.split('.')
  return BigInt(integer) * currencyScale + BigInt(fraction.padEnd(14, '0'))
}

export function meanCost(value: string | null, calls: number): string | null {
  if (value === null || calls === 0) return null
  const divisor = BigInt(calls)
  const units = (costUnits(value) + divisor / 2n) / divisor
  return `${units / currencyScale}.${(units % currencyScale).toString().padStart(14, '0')}`
}

export function meanTokens(value: string | null, calls: number): string | null {
  if (value === null || calls === 0) return null
  const divisor = BigInt(calls)
  return ((BigInt(value) + divisor / 2n) / divisor).toString()
}
