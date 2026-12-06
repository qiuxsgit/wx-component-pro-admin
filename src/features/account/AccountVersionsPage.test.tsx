import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MPSlots, MPVersion } from '@/lib/types'

import { AccountVersionsPage } from './AccountVersionsPage'

const APPID = 'wxmini0001'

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
    note: '',
    committed_at: '2026-08-16T00:00:00Z',
    audited_at: null,
    released_at: null,
    created_at: '2026-08-16T00:00:00Z',
    updated_at: '2026-08-16T00:00:00Z',
    ...over,
  }
}

/** 只桩这一页要的三个 GET；二维码接口返回图片二进制。 */
function stubApi(slots: Partial<MPSlots>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      const json = (data: unknown) =>
        new Response(JSON.stringify({ code: 200, data }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })

      if (url.includes('/slots')) {
        return json({ trial: null, auditing: null, released: null, approved: null, ...slots })
      }
      if (url.includes('/qrcode')) {
        return new Response(new Blob([new Uint8Array([1, 2, 3])]), {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
        })
      }
      if (url.includes('/versions')) {
        return json({ items: [], total: 0, limit: 20, offset: 0 })
      }
      if (url.endsWith('/platform/templates')) {
        return json({ items: [] })
      }
      return json(null)
    }),
  )
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/accounts/${APPID}/versions`]}>
        <Routes>
          <Route path="/accounts/:appid/versions" element={<AccountVersionsPage />} />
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

    await user.click(await screen.findByRole('button', { name: '重新上传' }))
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

    await user.click(await screen.findByRole('button', { name: '上传代码' }))
    const dialog = within(screen.getByRole('dialog'))

    expect(await dialog.findByText(/代码模板库是空的/)).toBeVisible()
    expect(dialog.queryByText(/上传将覆盖当前体验版/)).not.toBeInTheDocument()
    expect(dialog.getByRole('button', { name: '上传为体验版' })).toBeDisabled()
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
    expect(button('上传代码')).not.toBeDisabled()
    expect(button('提交审核')).toBeDisabled()
    expect(button('撤回审核')).toBeDisabled()
    expect(button('发布')).toBeDisabled()
    expect(button('回退')).toBeDisabled()
  })

  it('只有体验版：可提审，其余仍禁用', async () => {
    stubApi({ trial: version() })
    renderPage()

    expect(await screen.findByRole('button', { name: '提交审核' })).not.toBeDisabled()
    expect(button('重新上传')).not.toBeDisabled()
    expect(button('撤回审核')).toBeDisabled()
    expect(button('发布')).toBeDisabled()
  })

  it('审核中：提审禁用、撤回可用，上传仍可用（三槽位是并行的）', async () => {
    stubApi({ trial: version(), auditing: version({ id: '2', stage: 'auditing', audit_id: '55' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '撤回审核' })).not.toBeDisabled()
    expect(button('提交审核')).toBeDisabled()
    expect(button('重新上传')).not.toBeDisabled()
  })

  it('有待发布版本：发布可用', async () => {
    stubApi({ trial: version(), approved: version({ id: '3', stage: 'audit_ok' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '发布' })).not.toBeDisabled()
    expect(screen.getByText(/已审核通过待发布/)).toBeInTheDocument()
  })

  it('有线上版：回退可用', async () => {
    stubApi({ released: version({ id: '4', stage: 'released', released_at: '2026-08-16T01:00:00Z' }) })
    renderPage()

    expect(await screen.findByRole('button', { name: '回退' })).not.toBeDisabled()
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
