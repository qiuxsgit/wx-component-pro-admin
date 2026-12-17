import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MPSlots, MPSyncResult, MPVersion } from '@/lib/types'

import { AccountAuditsPage } from './AccountAuditsPage'
import { AccountVersionsPage } from './AccountVersionsPage'

const APPID = 'wxmini0001'
const VERSION_CHANGED = '版本或审核状态已变化，请刷新后重试'

function version(over: Partial<MPVersion> = {}): MPVersion {
  return {
    id: '1',
    authorizer_appid: APPID,
    template_id: '7',
    user_version: '1.0.0',
    user_desc: '',
    ext_json: '',
    stage: 'committed',
    audit_id: '0',
    audit_reason: '',
    audit_screenshot: '',
    auto_release: false,
    auto_release_status: 'none',
    auto_release_error: '',
    note: '',
    committed_at: '2026-08-16T00:00:00Z',
    audited_at: null,
    released_at: null,
    created_at: '2026-08-16T00:00:00Z',
    updated_at: '2026-08-16T00:00:00Z',
    ...over,
  }
}

function stubApi(slots: Partial<MPSlots>, items: MPVersion[] = []) {
  const json = (data: unknown, code = 200, message = '', subCode?: number) =>
    new Response(JSON.stringify({ code, subCode, message, data }), {
      headers: { 'Content-Type': 'application/json' },
    })

  const requests = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/auto-release') && init?.method === 'PUT') {
      const auditing = slots.auditing!
      const { auto_release } = JSON.parse(String(init.body)) as { auto_release: boolean }
      const updated = { ...auditing, auto_release }
      slots.auditing = updated
      items = items.map((item) => item.id === updated.id ? updated : item)
      return json(updated)
    }
    if (url.endsWith('/categories/audit')) return json([{ first_id: 1, second_id: 2, third_id: 3, first_class: '工具', second_class: '查询', third_class: '天气' }])
    if (url.endsWith('/slots')) {
      return json({ trial: null, auditing: null, released: null, approved: null, ...slots })
    }
    if (url.endsWith('/qrcode')) {
      const image = new Response(null, { headers: { 'Content-Type': 'image/jpeg' } })
      vi.spyOn(image, 'blob').mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }))
      return image
    }
    if (url.includes('/versions?') || url.includes('/audits?')) {
      const offset = Number(new URL(url, 'http://localhost').searchParams.get('offset'))
      return json({ items, total: offset + items.length, limit: 20, offset })
    }
    if (url.endsWith('/platform/templates')) {
      return json({ items: [] })
    }
    return json(null)
  })
  vi.stubGlobal('fetch', requests)
  return {
    calls: (path: string) => requests.mock.calls.filter(([url]) => String(url).includes(path)),
    failNext: (code: number, message: string, subCode?: number) =>
      requests.mockResolvedValueOnce(json(null, code, message, subCode)),
    completeSync: (data: MPSyncResult) => requests.mockResolvedValueOnce(json(data)),
  }
}

function renderPage(page: 'versions' | 'audits' = 'versions', offset = 0) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/accounts/${APPID}/${page}?offset=${offset}`]}>
        <Routes>
          <Route path="/accounts/:appid/versions" element={<AccountVersionsPage />} />
          <Route path="/accounts/:appid/audits" element={<AccountAuditsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('上传代码弹窗', () => {
  it('直接显示扩展配置与多行版本说明，并提示当前体验版', async () => {
    const user = userEvent.setup()
    stubApi({ trial: version({ user_version: '1.4.6' }) })
    renderPage()

    await user.click(await screen.findByRole('button', { name: '提交代码' }))
    const dialog = within(screen.getByRole('dialog'))

    expect(dialog.getByRole('textbox', { name: /扩展配置/ })).toBeVisible()
    expect(dialog.getByText(/上传将覆盖当前体验版/)).toHaveTextContent('1.4.6')
    const description = dialog.getByRole('textbox', { name: '版本说明' })
    await user.type(description, '第一行{Enter}第二行')
    expect(description).toHaveValue('第一行\n第二行')
  })

  it('首次上传不显示覆盖提示，空模板库时禁用上传', async () => {
    const user = userEvent.setup()
    stubApi({})
    renderPage()

    await user.click(await screen.findByRole('button', { name: '提交代码' }))
    const dialog = within(screen.getByRole('dialog'))

    expect(await dialog.findByText(/代码模板库是空的/)).toBeVisible()
    expect(dialog.queryByText(/上传将覆盖当前体验版/)).not.toBeInTheDocument()
    expect(dialog.getByRole('button', { name: '提交代码' })).toBeDisabled()
  })
})

/**
 * 设计 §13 点名要覆盖的第一件事，界面这一侧：
 * 每种槽位组合下哪些按钮该亮、该禁用。
 *
 * 纯逻辑在 lib/mpslots.test.ts 里已经钉死；这里验的是**接线**——
 * 把 canRelease 接到了「回退」按钮上这类错误，纯逻辑测试是发现不了的。
 */
describe('版本与发布页的操作矩阵接线', () => {
  it('空库：提审/撤回/发布/回退全部禁用，上传可用', async () => {
    stubApi({})
    renderPage()

    expect(await screen.findByText('体验版')).toBeInTheDocument()
    expect(button('提交代码')).not.toBeDisabled()
    expect(button('体验二维码')).toBeDisabled()
    expect(button('提交审核')).toBeDisabled()
    expect(button('撤回审核')).toBeDisabled()
    expect(button('发布版本')).toBeDisabled()
    expect(button('回退版本')).toBeDisabled()
  })

  it('只有体验版：可提审，其余仍禁用', async () => {
    stubApi({ trial: version() })
    renderPage()

    expect(await screen.findByRole('button', { name: '提交审核' })).not.toBeDisabled()
    expect(button('提交代码')).not.toBeDisabled()
    expect(button('撤回审核')).toBeDisabled()
    expect(button('发布版本')).toBeDisabled()
  })

  it('审核中：提审禁用，撤回和提交代码可用', async () => {
    stubApi({ trial: version(), auditing: version({ id: '2', stage: 'auditing', audit_id: '55' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '撤回审核' })).not.toBeDisabled()
    expect(button('提交审核')).toBeDisabled()
    expect(button('提交代码')).not.toBeDisabled()
  })

  it('有待发布版本：发布可用', async () => {
    stubApi({ trial: version(), approved: version({ id: '3', stage: 'audit_ok' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '发布版本' })).not.toBeDisabled()
    const cards = screen.getAllByRole('region')
    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual(['体验版', '审核中', '待发布', '线上版'])
    expect(within(cards[0]).getAllByRole('button').map((action) => action.textContent))
      .toEqual(['体验二维码', '提交代码', '提交审核'])
    expect(within(cards[2]).getByRole('button', { name: '发布版本' })).toBeEnabled()
    expect(button('提交审核')).toBeEnabled()
  })

  it('有线上版：回退可用', async () => {
    stubApi({ released: version({ id: '4', stage: 'released', released_at: '2026-08-16T01:00:00Z' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '回退版本' })).not.toBeDisabled()
    // 没有体验版就不能提审，哪怕线上版存在。
    expect(button('提交审核')).toBeDisabled()
  })

  // 驳回原因要直接出现在槽位里，不必点进审核记录页（设计 §8）。
  it('驳回原因直接显示在槽位上', async () => {
    stubApi({
      trial: version({ stage: 'audit_fail', audit_id: '9', audit_reason: '涉及未取得资质的内容' }),
    })
    renderPage()

    expect(await screen.findByText('涉及未取得资质的内容')).toBeInTheDocument()
  })
})

describe('体验二维码', () => {
  it('点击后才请求二维码，支持失败重试、刷新和关闭', async () => {
    const user = userEvent.setup()
    const api = stubApi({ trial: version() })
    renderPage()

    const trigger = await screen.findByRole('button', { name: '体验二维码' })
    expect(api.calls('/qrcode')).toHaveLength(0)
    api.failNext(500, '微信暂时无法生成二维码')
    await user.click(trigger)
    const dialog = within(screen.getByRole('dialog'))
    expect(await dialog.findByText('微信暂时无法生成二维码')).toBeVisible()
    await user.click(dialog.getByRole('button', { name: '重试' }))
    expect(await dialog.findByRole('img', { name: '体验版二维码' })).toBeVisible()
    await user.click(dialog.getByRole('button', { name: '刷新二维码' }))
    expect(api.calls('/qrcode')).toHaveLength(3)
    await user.click(dialog.getByRole('button', { name: '关闭' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('自动发布', () => {
  it('每次打开提审均默认关闭，启用时传入当前体验版 ID', async () => {
    const user = userEvent.setup()
    const api = stubApi({ trial: version({ id: '9007199254740993' }) })
    renderPage()

    const trigger = await screen.findByRole('button', { name: '提交审核' })
    await user.click(trigger)
    const checkbox = () => screen.getByRole('checkbox', { name: '审核通过后自动发布' })
    expect(checkbox()).not.toBeChecked()
    await user.click(checkbox())
    await user.click(screen.getByRole('button', { name: '取消' }))
    await user.click(trigger)
    expect(checkbox()).not.toBeChecked()
    await user.click(checkbox())
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '提交审核' }))

    const [, write] = api.calls('/audit').filter(([, init]) => init?.method === 'POST')[0]
    expect(write?.method).toBe('POST')
    expect(JSON.parse(String(write?.body))).toMatchObject({
      auto_release: true,
      version_id: '9007199254740993',
    })
  })

  it.each([false, true])('自动发布为 %s 时提审固定使用弹窗打开时的体验版', async (autoRelease) => {
    const user = userEvent.setup()
    const originalID = '9007199254740993'
    const slots = { trial: version({ id: originalID, user_desc: '原版说明' }) }
    const api = stubApi(slots)
    renderPage()

    const trigger = await screen.findByRole('button', { name: '提交审核' })
    await user.click(trigger)
    const dialog = within(screen.getByRole('dialog'))
    if (autoRelease) await user.click(dialog.getByRole('checkbox', { name: '审核通过后自动发布' }))
    slots.trial = version({ id: '2', user_version: '2.0.0', user_desc: '新版说明' })
    api.failNext(409, VERSION_CHANGED, 40900)
    await user.click(dialog.getByRole('button', { name: '提交审核' }))

    const [, write] = api.calls('/audit').filter(([, init]) => init?.method === 'POST')[0]
    expect(JSON.parse(String(write?.body))).toMatchObject({ auto_release: autoRelease, version_id: originalID })
    expect(await dialog.findByText(VERSION_CHANGED)).toBeVisible()
    expect(dialog.getByText('1.0.0')).toBeVisible()
    expect(api.calls('/slots')).toHaveLength(2)

    await user.click(dialog.getByRole('button', { name: '取消' }))
    await user.click(trigger)
    const reopened = within(screen.getByRole('dialog'))
    expect(reopened.getByText('2.0.0')).toBeVisible()
    expect(reopened.getByRole('textbox', { name: '版本说明' })).toHaveValue('新版说明')
  })

  it('在审开关保存后刷新卡片和版本记录', async () => {
    const user = userEvent.setup()
    const auditing = version({ id: '9007199254740993', stage: 'auditing', audit_id: '9007199254740995' })
    const api = stubApi({ auditing }, [auditing])
    renderPage()

    const switches = await screen.findAllByRole('switch', { name: '自动发布' })
    expect(switches).toHaveLength(2)
    await user.click(switches[0])
    await waitFor(() => {
      for (const control of switches) expect(control).toBeChecked()
    })
    const [url, write] = api.calls('/auto-release')[0]
    expect(String(url)).toContain('/versions/9007199254740993/auto-release')
    expect(write?.method).toBe('PUT')
    expect(JSON.parse(String(write?.body))).toEqual({ audit_id: '9007199254740995', auto_release: true })
    expect(api.calls('/slots')).toHaveLength(2)
    expect(api.calls('/versions?')).toHaveLength(2)
  })

  it('审核记录保存失败时显示原因并保留原值', async () => {
    const user = userEvent.setup()
    const auditing = version({ stage: 'auditing', audit_id: '55' })
    const api = stubApi({ auditing }, [auditing])
    renderPage('audits')

    const control = await screen.findByRole('switch', { name: '自动发布' })
    api.failNext(500, '自动发布设置保存失败，请重试')
    await user.click(control)
    expect(await screen.findByText('自动发布设置保存失败，请重试')).toBeVisible()
    expect(control).not.toBeChecked()
    expect(api.calls('/audits?')).toHaveLength(2)
  })

  it.each(['versions', 'audits'] as const)('%s 开关遇到审核结束时刷新为只读状态', async (page) => {
    const user = userEvent.setup()
    const auditing = version({ stage: 'auditing', audit_id: '55' })
    const slots: Partial<MPSlots> = { auditing }
    const items = [auditing]
    const api = stubApi(slots, items)
    renderPage(page)

    const records = within(await screen.findByRole('table'))
    const control = records.getByRole('switch', { name: '自动发布' })
    const approved: MPVersion = { ...auditing, stage: 'audit_ok' }
    slots.auditing = null
    slots.approved = approved
    items[0] = approved
    api.failNext(409, VERSION_CHANGED, 40900)

    await user.click(control)
    expect(await screen.findByText(VERSION_CHANGED)).toBeVisible()
    expect(records.getByText('审核通过')).toBeVisible()
    expect(records.getByText('未开启')).toBeVisible()
    expect(screen.queryByRole('switch', { name: '自动发布' })).not.toBeInTheDocument()
    expect(api.calls(`/${page}?`)).toHaveLength(2)
  })

  it('待发布卡片持续显示自动发布失败的原因，允许手动发布该审核单', async () => {
    const user = userEvent.setup()
    const approved = version({
      id: '9007199254740993',
      audit_id: '9007199254740995',
      stage: 'audit_ok',
      auto_release: true,
      auto_release_status: 'failed',
      auto_release_error: '发布请求被微信拒绝',
    })
    const api = stubApi({ approved })
    renderPage()

    expect(await screen.findByText('发布请求被微信拒绝')).toBeVisible()
    await user.click(button('发布版本'))
    const [, write] = api.calls('/release')[0]
    expect(JSON.parse(String(write?.body))).toEqual({
      version_id: '9007199254740993',
      audit_id: '9007199254740995',
    })
  })

  it('超过 60 秒仍在发布时禁用手动发布并提示同步核对', async () => {
    stubApi({
      approved: version({ stage: 'audit_ok', audit_id: '55', auto_release: true, auto_release_status: 'running' }),
    })
    renderPage()

    expect(await screen.findByRole('button', { name: '发布版本' })).toBeDisabled()
    expect(screen.getByText('发布中')).toBeVisible()
    expect(await screen.findByText(/请同步审核并核对微信侧线上版本/)).toBeVisible()
  })

  it.each([
    ['versions', '已被替代'],
    ['audits', '审核通过'],
  ] as const)('%s 对失效待发布版显示「%s」，序号跨页连续', async (page, label) => {
    stubApi({}, [version({
      stage: 'audit_expired',
      audit_id: '55',
      auto_release: true,
      auto_release_status: 'failed',
      auto_release_error: '发布请求被微信拒绝',
    })])
    renderPage(page, 20)

    const table = within(await screen.findByRole('table'))
    expect(table.getAllByRole('columnheader')[0]).toHaveTextContent('序号')
    expect(table.getAllByRole('cell')[0]).toHaveTextContent('21')
    expect(table.getByText(label)).toBeVisible()
    expect(table.getByText('自动发布失败')).toBeVisible()
    expect(table.getByText('发布请求被微信拒绝')).toBeVisible()
    expect(table.queryByRole('switch')).not.toBeInTheDocument()
  })
})

describe('同步审核', () => {
  it('同步后在线上版展示自动发布成功', async () => {
    const user = userEvent.setup()
    const auditing = version({ stage: 'auditing', audit_id: '55', auto_release: true })
    const slots: Partial<MPSlots> = { auditing }
    const api = stubApi(slots)
    renderPage()

    const trigger = await screen.findByRole('button', { name: '同步审核' })
    slots.auditing = null
    slots.released = { ...auditing, stage: 'released', auto_release_status: 'success' }
    api.completeSync({
      audit_applied: true,
      audit: { audit_id: '55', status: 0, reason: '', screenshot: '', user_version: '1.0.0' },
      history_versions: [],
    })

    await user.click(trigger)
    expect(await screen.findByText('已更新本地审核状态')).toBeVisible()
    const online = within(screen.getByRole('region', { name: '线上版' }))
    expect(online.getByText('自动发布成功')).toBeVisible()
    expect(api.calls('/slots')).toHaveLength(2)
  })

  it('审核状态未更新时仍显示自动发布失败', async () => {
    const user = userEvent.setup()
    const approved = version({ stage: 'audit_ok', audit_id: '55', auto_release: true, auto_release_status: 'running' })
    const slots: Partial<MPSlots> = { approved }
    const api = stubApi(slots)
    renderPage()

    const trigger = await screen.findByRole('button', { name: '同步审核' })
    slots.approved = {
      ...approved,
      auto_release_status: 'failed',
      auto_release_error: '发布结果未知，请先核对微信侧线上版本',
    }
    api.completeSync({
      audit_applied: false,
      audit: { audit_id: '55', status: 0, reason: '', screenshot: '', user_version: '1.0.0' },
      history_versions: [],
    })

    await user.click(trigger)
    expect(await screen.findByText('本地审核状态未更新')).toBeVisible()
    const pending = within(screen.getByRole('region', { name: '待发布' }))
    expect(pending.getByText('自动发布失败')).toBeVisible()
    expect(pending.getByText('发布结果未知，请先核对微信侧线上版本')).toBeVisible()
  })
})

it('选中三级提审类目时带上微信的 ID 和名称', async () => {
  const user = userEvent.setup()
  const api = stubApi({ trial: version() })
  renderPage()
  await user.click(await screen.findByRole('button', { name: '提交审核' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(await dialog.findByLabelText('工具 / 查询 / 天气'))
  await user.click(dialog.getByRole('button', { name: '提交审核' }))
  const write = api.calls('/audit').find(([, init]) => init?.method === 'POST')?.[1]
  expect(JSON.parse(String(write?.body)).item_list).toEqual([{
    first_id: 1, second_id: 2, third_id: 3, first_class: '工具', second_class: '查询', third_class: '天气',
  }])
})
