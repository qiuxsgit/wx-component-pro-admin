import { describe, expect, it } from 'vitest'

import { auditStatusLabel, screenshotIDs, slotActions, stageViewOf } from './mpslots'
import type { MPSlots, MPVersion } from './types'

function version(over: Partial<MPVersion> = {}): MPVersion {
  return {
    id: '1',
    authorizer_appid: 'wxmini0001',
    template_id: '7',
    user_version: '1.0.0',
    user_desc: '',
    ext_json: '',
    stage: 'committed',
    audit_id: '0',
    audit_reason: '',
    audit_screenshot: '',
    note: '',
    committed_at: null,
    audited_at: null,
    released_at: null,
    created_at: '2026-08-16T00:00:00Z',
    updated_at: '2026-08-16T00:00:00Z',
    ...over,
  }
}

function slots(over: Partial<MPSlots> = {}): MPSlots {
  return { trial: null, auditing: null, released: null, approved: null, ...over }
}

/**
 * 设计 §13 点名要覆盖的第一件事：三槽位的可用操作矩阵 ——
 * 每种状态组合下哪些按钮该亮、该禁用。
 */
describe('三槽位操作矩阵', () => {
  it('空库：只能上传体验版', () => {
    const a = slotActions(slots())
    expect(a).toEqual({
      canCommit: true,
      canViewQRCode: false,
      canSubmitAudit: false,
      canWithdrawAudit: false,
      canRelease: false,
      canRevert: false,
    })
  })

  it('只有体验版：可看二维码、可提审，不能撤回/发布/回退', () => {
    const a = slotActions(slots({ trial: version() }))
    expect(a.canViewQRCode).toBe(true)
    expect(a.canSubmitAudit).toBe(true)
    expect(a.canWithdrawAudit).toBe(false)
    expect(a.canRelease).toBe(false)
    expect(a.canRevert).toBe(false)
  })

  // 微信不允许并发提审：有进行中的审核时"提交审核"必须不可用。
  it('审核中：不能再提审，但能撤回', () => {
    const a = slotActions(slots({ trial: version(), auditing: version({ stage: 'auditing' }) }))
    expect(a.canSubmitAudit).toBe(false)
    expect(a.canWithdrawAudit).toBe(true)
  })

  // [重要] 三槽位是并行的：审核期间**仍然可以**再传体验版。
  // 这条最容易被写成"审核中就锁死一切"，那是把现实里不存在的顺序强加上去。
  it('审核中仍可上传新的体验版', () => {
    const a = slotActions(slots({ trial: version(), auditing: version({ stage: 'auditing' }) }))
    expect(a.canCommit).toBe(true)
  })

  it('有审核通过待发布：可发布', () => {
    const a = slotActions(slots({ trial: version(), approved: version({ stage: 'audit_ok' }) }))
    expect(a.canRelease).toBe(true)
  })

  it('有线上版：可回退', () => {
    const a = slotActions(slots({ released: version({ stage: 'released' }) }))
    expect(a.canRevert).toBe(true)
    // 线上版存在不代表有体验版可提审。
    expect(a.canSubmitAudit).toBe(false)
  })

  it('三格都满：除提审外全部可用', () => {
    const a = slotActions(
      slots({
        trial: version(),
        auditing: version({ stage: 'auditing' }),
        released: version({ stage: 'released' }),
        approved: version({ stage: 'audit_ok' }),
      }),
    )
    expect(a.canSubmitAudit).toBe(false)
    expect(a.canWithdrawAudit).toBe(true)
    expect(a.canRelease).toBe(true)
    expect(a.canRevert).toBe(true)
    expect(a.canViewQRCode).toBe(true)
  })
})

describe('阶段展示', () => {
  // 服务端没有第七个 stage：撤回的证据是 committed + audit_id 非零。
  it('committed 带审核单号表示撤回过', () => {
    expect(stageViewOf('committed', '0').label).toBe('体验版')
    expect(stageViewOf('committed', '').label).toBe('体验版')
    expect(stageViewOf('committed', '4242').label).toBe('已撤回审核')
  })

  it('审核中是橙、驳回是红、线上是绿', () => {
    expect(stageViewOf('auditing', '1').tone).toBe('warn')
    expect(stageViewOf('audit_fail', '1').tone).toBe('bad')
    expect(stageViewOf('released', '1').tone).toBe('ok')
  })
})

// [重要] 微信这套码里 0 是成功不是"未开始"。映射反了会把通过说成未提交。
describe('微信审核状态码', () => {
  it('0 是成功', () => {
    expect(auditStatusLabel(0)).toBe('审核成功')
  })

  it('其余各码', () => {
    expect(auditStatusLabel(1)).toBe('审核驳回')
    expect(auditStatusLabel(2)).toBe('审核中')
    expect(auditStatusLabel(3)).toBe('已撤回')
    expect(auditStatusLabel(4)).toBe('审核延后')
  })
})

describe('驳回截图', () => {
  it('按 | 切分并丢掉空项', () => {
    expect(screenshotIDs('m1|m2|m3')).toEqual(['m1', 'm2', 'm3'])
    expect(screenshotIDs('')).toEqual([])
    expect(screenshotIDs('m1||')).toEqual(['m1'])
  })
})
