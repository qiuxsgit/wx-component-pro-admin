import type { Tone } from '@/components/ui/badge'
import type { MPSlots, MPStage, MPVersion } from './types'

/**
 * 三槽位的可用操作矩阵（设计 §8）。
 *
 * [重要] 抽成纯函数是为了能被单测钉死。这套判断散进 JSX 里之后，
 * 「审核期间还能不能再传体验版」这类问题就只能靠一个个手点去验证 ——
 * 而三个槽位各有空/非空两态，组合有十几种。
 *
 * [重要] 三个槽位是**并行**的：审核期间可以再传体验版，线上版与体验版可以
 * 长期不同步。所以这里没有任何"上一步没做完就不让做下一步"的判断。
 */
export interface SlotActions {
  /** 上传体验版：任何时候都可以，包括审核期间。 */
  canCommit: boolean
  /** 看体验版二维码：本地有 commit 记录才有意义。 */
  canViewQRCode: boolean
  /** 提交审核：有体验版，且当前没有进行中的审核（微信不允许并发提审）。 */
  canSubmitAudit: boolean
  /** 撤回审核：有进行中的审核。微信限制每天最多 3 次。 */
  canWithdrawAudit: boolean
  /** 发布：有审核通过待发布的版本。 */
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
    canRelease: slots.approved !== null,
    canRevert: slots.released !== null,
  }
}

/** 阶段的展示文案与状态色。 */
export function stageView(v: MPVersion): { label: string; tone: Tone } {
  return stageViewOf(v.stage, v.audit_id)
}

/**
 * auditID 参数不是多余的：`committed` 且 audit_id 非 '0' 表示**审核被撤回后
 * 退回体验版**。服务端刻意没有第七个 stage，撤回的证据就是这个组合。
 */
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
