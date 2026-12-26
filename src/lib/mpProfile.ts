import type { MPQuota } from './types'

export function remaining(info?: MPQuota) {
  if (info?.modify_quota == null || info.modify_used_count == null) return
  return Math.max(0, info.modify_quota - info.modify_used_count)
}

export function validSignature(value: string) {
  const length = [...value].length
  return length >= 4 && length <= 120 && (value.match(/\p{Script=Han}/gu)?.length ?? 0) >= 4
}
