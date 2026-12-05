import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, type ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'
import { qk } from '@/lib/queries'

const common = { template_id: '25', user_version: '1.4.5', template_type: 0, visibility: 1, tenant_ids: [] }
const ordinary = { template_id: '17', user_version: '1.4.6', template_type: 0, visibility: 2, tenant_ids: [] }
const unassigned = { template_id: '0', user_version: '1.4.6', template_type: 1, visibility: 2, tenant_ids: [] }
const assigned = { template_id: '12', user_version: '1.4.6', template_type: 1, visibility: 2, tenant_ids: ['9007199254740993'] }
const older = { template_id: '9', user_version: '1.4.2', template_type: 1, visibility: 2, tenant_ids: [] }

const reply = (data: unknown) => new Response(JSON.stringify({ code: 200, data }))
const failure = (message: string) => new Response(JSON.stringify({ code: 500, message }))

function renderTemplates(handle?: (url: URL, init?: RequestInit) => Response | Promise<Response> | undefined, children?: ReactNode) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin)
    const overridden = handle?.(url, init)
    if (overridden) return overridden

    switch (url.pathname.replace('/api/admin/v1', '')) {
      case '/setup/status': return reply({ initialized: true })
      case '/auth/me': return reply({ username: 'ops', role: 'admin' })
      case '/authorizers': return reply({ items: [] })
      case '/platform/templates':
        return reply({ items: url.searchParams.get('template_type') === '1' ? [unassigned, assigned, older] : [ordinary, common] })
      case '/platform/drafts':
        return reply({ items: [{ draft_id: '0', user_version: '1.5.0', user_desc: '账单导出', developer: '长安', create_time: 1764998400 }] })
      default: return new Response(JSON.stringify({ code: 404, message: '请求未配置' }))
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  window.history.pushState({}, '', '/platform/templates')
  render(<Providers><AppRoutes />{children}</Providers>)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

it('独立读取普通和标准模板，组合筛选后可清除', async () => {
  const user = userEvent.setup()
  const api = renderTemplates()
  expect(await screen.findByText('所有租户可见')).toBeInTheDocument()
  expect(api.mock.calls.some(([url]) => String(url).endsWith('/platform/templates?template_type=0'))).toBe(true)
  expect(api.mock.calls.some(([url]) => String(url).endsWith('/platform/templates?template_type=1'))).toBe(true)

  await user.type(screen.getByRole('searchbox', { name: '搜索版本号或模板 ID' }), '1.4.6')
  await user.selectOptions(screen.getByLabelText('筛选可见范围'), 'unassigned')
  await user.selectOptions(screen.getByLabelText('筛选微信类型'), '1')
  const table = screen.getByRole('table', { name: '代码模板' })
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  expect(within(table).getByText('0')).toBeInTheDocument()

  await user.type(screen.getByRole('searchbox'), '9')
  expect(screen.getByText('没有符合条件的模板')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '清除筛选' }))
  expect(within(screen.getByRole('table', { name: '代码模板' })).getAllByRole('row')).toHaveLength(6)
})

it('部分加载失败时保留已读模板并单独重试失败类型', async () => {
  const user = userEvent.setup()
  let normalReads = 0
  let standardReads = 0
  renderTemplates((url) => {
    if (!url.pathname.endsWith('/platform/templates')) return
    const type = url.searchParams.get('template_type')
    if (type === '0' && ++normalReads === 1) return failure('微信暂时无响应')
    if (type === '1') standardReads++
  })

  expect(await screen.findByText('普通模板加载失败')).toBeInTheDocument()
  expect(await screen.findByText('已读 3 条')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('筛选微信类型'), '0')
  expect(screen.queryByText('没有符合条件的模板')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '重试' }))
  expect(await screen.findByText('所有租户可见')).toBeInTheDocument()
  await waitFor(() => expect(normalReads).toBe(2))
  expect(standardReads).toBe(1)
})

it('可见范围保留跨页租户，搜索回车只查询，写入失败后可原样重试', async () => {
  const user = userEvent.setup()
  const write = vi.fn().mockReturnValueOnce(failure('暂时无法保存')).mockImplementation(() => reply(null))
  const tenant = { tenant_id: '106', name: '南山门店', status: 0, owner_phone: '136****5712' }
  renderTemplates((url, init) => {
    if (url.pathname.endsWith('/tenants')) {
      const offset = Number(url.searchParams.get('offset'))
      const searched = url.searchParams.get('q') === '南山'
      return reply({ items: offset || searched ? [tenant] : [], total: searched ? 1 : 21, limit: 20, offset })
    }
    if (url.pathname.endsWith('/templates/12/visibility') && init?.method === 'PUT') {
      return write(JSON.parse(String(init.body)))
    }
  })

  await user.click(await screen.findByRole('button', { name: '设置可见范围，模板 12' }))
  const dialog = within(await screen.findByRole('dialog', { name: '设置可见范围' }))
  expect(dialog.getByRole('button', { name: /移除.*9007199254740993/ })).toBeInTheDocument()
  await user.click(await dialog.findByRole('button', { name: '下一页' }))
  await user.click(await dialog.findByRole('checkbox', { name: /南山门店/ }))
  expect(dialog.getByText('已停用')).toBeInTheDocument()
  await user.type(dialog.getByRole('searchbox'), '南山{Enter}')
  expect(await dialog.findByRole('checkbox', { name: /南山门店/ })).toBeChecked()
  expect(write).not.toHaveBeenCalled()
  await user.click(dialog.getByRole('radio', { name: /通用模板/ }))
  expect(dialog.getByText(/清除原有 1 个租户的分配/)).toBeInTheDocument()
  await user.click(dialog.getByRole('radio', { name: /专用模板/ }))
  expect(await dialog.findByRole('checkbox', { name: /南山门店/ })).toBeChecked()

  const body = { visibility: 2, tenant_ids: ['9007199254740993', '106'] }
  await user.click(dialog.getByRole('button', { name: '保存可见范围' }))
  expect(await dialog.findByText('暂时无法保存')).toBeInTheDocument()
  expect(dialog.getByRole('checkbox', { name: /南山门店/ })).toBeChecked()
  await user.click(dialog.getByRole('button', { name: '保存可见范围' }))
  expect(await screen.findByText('可见范围已保存。')).toBeInTheDocument()
  expect(write.mock.calls).toEqual([[body], [body]])
})

it('模板 ID 0 切换为通用，等待重读后把焦点移到模板库页签', async () => {
  const user = userEvent.setup()
  let finishWrite: ((response: Response) => void) | undefined
  const saving = new Promise<Response>((resolve) => { finishWrite = resolve })
  let saved = false
  const write = vi.fn<(_: unknown) => Promise<Response>>(async () => {
    const result = await saving
    saved = true
    return result
  })
  renderTemplates((url, init) => {
    if (url.pathname.endsWith('/tenants')) return reply({ items: [], limit: 20, offset: 0, total: 0 })
    if (url.pathname.endsWith('/templates/0/visibility') && init?.method === 'PUT') return write(JSON.parse(String(init.body)))
    if (saved && url.searchParams.get('template_type') === '1') {
      return reply({ items: [{ ...unassigned, visibility: 1 }, assigned, older] })
    }
  })

  await screen.findByRole('button', { name: '设置可见范围，模板 0' })
  await user.selectOptions(screen.getByLabelText('筛选可见范围'), 'unassigned')
  await user.click(screen.getByRole('button', { name: '设置可见范围，模板 0' }))
  const panel = within(screen.getByRole('dialog', { name: '设置可见范围' }))
  await user.click(panel.getByRole('radio', { name: /通用模板/ }))
  await user.click(panel.getByRole('button', { name: '保存可见范围' }))
  await user.keyboard('{Escape}')
  expect(panel.getByRole('button', { name: '关闭' })).toBeDisabled()
  expect(write).toHaveBeenCalledExactlyOnceWith({ visibility: 1, tenant_ids: [] })
  finishWrite?.(reply(null))
  expect(await screen.findByText('可见范围已保存。')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '设置可见范围，模板 0' })).not.toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('tab', { name: /模板库/ })).toHaveFocus())
})

it('草稿 ID 0 明确选择微信类型，重试成功后回到未筛选的模板库', async () => {
  const user = userEvent.setup()
  let finishAdd: ((response: Response) => void) | undefined
  const adding = new Promise<Response>((resolve) => { finishAdd = resolve })
  const write = vi.fn<(_: unknown) => Response | Promise<Response>>()
    .mockImplementationOnce(() => failure('微信未接受草稿'))
    .mockReturnValueOnce(adding)
  renderTemplates((url, init) => {
    if (url.pathname.endsWith('/platform/templates') && init?.method === 'POST') return write(JSON.parse(String(init.body)))
  })
  await screen.findByText('所有租户可见')
  await user.type(screen.getByRole('searchbox'), '筛选条件')
  await user.click(screen.getByRole('button', { name: '从草稿添加' }))
  await user.click(await screen.findByRole('button', { name: '加入模板库，草稿 0' }))
  const dialog = within(screen.getByRole('dialog', { name: '加入模板库' }))
  expect(dialog.getByRole('button', { name: '确认加入' })).toBeDisabled()
  await user.click(dialog.getByRole('radio', { name: /标准模板/ }))
  await user.click(dialog.getByRole('button', { name: '确认加入' }))
  expect(await dialog.findByText('微信未接受草稿')).toBeInTheDocument()
  expect(dialog.getByRole('radio', { name: /标准模板/ })).toBeChecked()
  await user.click(dialog.getByRole('button', { name: '确认加入' }))
  await user.keyboard('{Escape}')
  expect(dialog.getByRole('button', { name: '关闭' })).toBeDisabled()
  finishAdd?.(reply(null))

  expect(await screen.findByText(/草稿已加入模板库.*未分配/)).toBeInTheDocument()
  expect(screen.getByRole('searchbox', { name: '搜索版本号或模板 ID' })).toHaveValue('')
  await waitFor(() => expect(screen.getByRole('tab', { name: /模板库/ })).toHaveFocus())
  expect(write.mock.calls).toEqual([[{ draft_id: '0', template_type: 1 }], [{ draft_id: '0', template_type: 1 }]])
})

it.each(['present', 'absent', 'unknown'] as const)('模板 ID 0 删除失败后，按最新读取结果 %s 控制重试', async (state) => {
  const user = userEvent.setup()
  let finishDelete: ((response: Response) => void) | undefined
  const deleting = new Promise<Response>((resolve) => { finishDelete = resolve })
  let writes = 0
  let readsAfterDelete = 0
  renderTemplates((url, init) => {
    if (url.pathname.endsWith('/platform/templates/0') && init?.method === 'DELETE') {
      if (++writes === 1) return deleting
      return reply(null)
    }
    if (writes && url.searchParams.get('template_type') === '1') {
      readsAfterDelete++
      if (writes === 2 || state === 'absent' || (state === 'unknown' && readsAfterDelete > 1)) return reply({ items: [assigned] })
      if (state === 'unknown') return failure('微信读取失败')
    }
    if (url.searchParams.get('template_type') === '1') return reply({ items: [{ ...unassigned, tenant_ids: ['106'] }, assigned] })
  })

  await user.click(await screen.findByRole('button', { name: '删除模板 0' }))
  const dialog = within(screen.getByRole('dialog', { name: '删除模板' }))
  expect(dialog.getByRole('button', { name: '取消' })).toHaveFocus()
  expect(dialog.getByText(/已分配的 1 个租户将无法再选择此模板/)).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '确认删除' }))
  await user.keyboard('{Escape}')
  expect(dialog.getByRole('button', { name: '关闭' })).toBeDisabled()
  finishDelete?.(failure('删除请求失败'))
  expect(await dialog.findByText('删除请求失败')).toBeInTheDocument()
  await waitFor(() => expect(readsAfterDelete).toBe(1))

  if (state === 'present') {
    await waitFor(() => expect(dialog.getByRole('button', { name: '确认删除' })).toBeEnabled())
    await user.click(dialog.getByRole('button', { name: '确认删除' }))
    expect(await screen.findByText('模板已删除。')).toBeInTheDocument()
    expect(writes).toBe(2)
  } else {
    if (state === 'unknown') {
      expect(await dialog.findByText('模板状态暂未确认')).toBeInTheDocument()
      expect(dialog.getByRole('button', { name: '确认删除' })).toBeDisabled()
      await user.click(dialog.getByRole('button', { name: '刷新模板状态' }))
    }
    expect(await dialog.findByText('模板已从微信列表移除')).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: '确认删除' })).toBeDisabled()
    expect(writes).toBe(1)
  }
})

it('删除失败后的读取被取消时，缓存模板不能证明可以重试', async () => {
  const user = userEvent.setup()
  let client: QueryClient | undefined
  let issuedRead = false
  let issuedDelete = false

  function CaptureQueryClient() {
    const current = useQueryClient()
    useEffect(() => { client = current }, [current])
    return null
  }

  renderTemplates((url, init) => {
    if (url.pathname.endsWith('/templates/0') && init?.method === 'DELETE') {
      issuedDelete = true
      return failure('删除请求失败')
    }
    if (issuedDelete && url.searchParams.get('template_type') === '1') {
      issuedRead = true
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
      })
    }
  }, <CaptureQueryClient />)

  await user.click(await screen.findByRole('button', { name: '删除模板 0' }))
  const dialog = within(screen.getByRole('dialog', { name: '删除模板' }))
  await user.click(dialog.getByRole('button', { name: '确认删除' }))
  await waitFor(() => expect(issuedRead).toBe(true))
  await act(async () => client?.cancelQueries({ queryKey: [...qk.templates, 1] }))
  expect(await dialog.findByText('模板状态暂未确认')).toBeInTheDocument()
  expect(dialog.getByRole('button', { name: '确认删除' })).toBeDisabled()
})
