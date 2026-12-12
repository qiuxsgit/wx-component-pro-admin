import type { Tone } from '@/components/ui/badge'
import type { MPSlots, MPStage, MPVersion } from './types'

/** 四栏的可用操作矩阵。审核期间仍可提交新的体验版。 */
export interface SlotActions {
  /** 上传体验版：任何时候都可以，包括审核期间。 */
  canCommit: boolean
  /** 看体验版二维码：本地有 commit 记录才有意义。 */
  canViewQRCode: boolean
  /** 提交审核：有体验版，且当前没有进行中的审核（微信不允许并发提审）。 */
  canSubmitAudit: boolean
  /** 撤回审核：有进行中的审核。微信限制每天最多 3 次。 */
  canWithdrawAudit: boolean
  /** 发布：有待发布版本，且未在自动发布。 */
  canRelease: boolean
  /** 回退：有线上版才有"退回上一个"这回事。 */
  canRevert: boolean
}

export function slotActions(slots: MPSlots): SlotActions {
  const hasTrial = slots.trial !== null
  const hasAuditing = slots.auditing !== null
  return {
    canCommit: true,
    canViewQRCode: hasTrial,
    canSubmitAudit: hasTrial && !hasAuditing,
    canWithdrawAudit: hasAuditing,
    canRelease: slots.approved !== null && slots.approved.auto_release_status !== 'running',
    canRevert: slots.released !== null,
  }
}

/** 阶段的展示文案与状态色。 */
export function stageView(v: MPVersion, onlyAudited = false): { label: string; tone: Tone } {
  if (onlyAudited && (v.stage === 'audit_expired' || v.stage === 'released' || v.stage === 'superseded')) {
    return stageViewOf('audit_ok', v.audit_id)
  }
  return stageViewOf(v.stage, v.audit_id)
}

/** `committed` 带审核单号表示撤回后退回体验版。 */
export function stageViewOf(stage: MPStage, auditID: string): { label: string; tone: Tone } {
  switch (stage) {
    case 'committed':
      return auditID !== '0' && auditID !== ''
        ? { label: '已撤回审核', tone: 'idle' }
        : { label: '体验版', tone: 'idle' }
    case 'auditing':
      return { label: '审核中', tone: 'warn' }
    case 'audit_ok':
      return { label: '审核通过', tone: 'ok' }
    case 'audit_expired':
      return { label: '已被替代', tone: 'idle' }
    case 'audit_fail':
      return { label: '审核驳回', tone: 'bad' }
    case 'released':
      return { label: '线上运行中', tone: 'ok' }
    case 'superseded':
      return { label: '已被顶替', tone: 'idle' }
    default:
      return { label: stage, tone: 'idle' }
  }
}

/** 微信的驳回截图 media_id 用 | 分隔。 */
export function screenshotIDs(s: string): string[] {
  return s.split('|').filter((x) => x.trim() !== '')
}

/** 微信审核状态码 → 文案。**0 是成功不是未开始**，这套码与直觉相反。 */
export function auditStatusLabel(status: number): string {
  switch (status) {
    case 0:
      return '审核成功'
    case 1:
      return '审核驳回'
    case 2:
      return '审核中'
    case 3:
      return '已撤回'
    case 4:
      return '审核延后'
    default:
      return `未知(${status})`
  }
}
