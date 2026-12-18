import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'
import { qk } from '@/lib/queries'

import { AIAgentPage } from './AIAgentPage'

afterEach(() => vi.unstubAllGlobals())

const current = {
  id: '11', name: '公众号标准版', role: 'write', provider_id: '21', provider_name: '通用网关',
  model: 'model-one', model_name: '写作模型', enabled: true, persona_id: '-1', work_id: '-2', rule_ids: [], skill_ids: ['-4'],
}
const backup = { ...current, id: '12', name: '公众号备选', enabled: false }
const providers = [
  { id: '21', name: '通用网关', base_url: 'https://one.example.com/v1', key_configured: true },
  { id: '22', name: '另一网关', base_url: 'https://two.example.com/v1', key_configured: true },
]
const ok = (data: unknown) => Response.json({ code: 200, data })

function showPage(extra: (path: string, init?: RequestInit) => Response | Promise<Response> | undefined) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    const custom = extra(path, init)
    if (custom) return custom
    if (path.endsWith('/setup/status')) return ok({ initialized: true })
    if (path.endsWith('/auth/me')) return ok({ username: 'ops', role: 'admin' })
    if (path.endsWith('/ai-agents')) return ok({ items: [current, backup], roles: [{ role: 'write', name: '公众号编辑', active_id: current.id }] })
    if (path.endsWith('/ai-providers')) return ok({ items: providers })
    if (path.endsWith('/persona')) return ok({ items: [{ id: '-1', name: '人设' }] })
    if (path.endsWith('/work')) return ok({ items: [{ id: '-2', name: '工作内容' }] })
    if (path.endsWith('/skill')) return ok({ items: [{ id: '-4', name: '写作技能' }] })
    return ok({ items: [] })
  }))
  window.history.pushState({}, '', '/platform/ai-agent')
  render(<Providers><AppRoutes /></Providers>)
}

it('按提供商加载模型显示名，切换时舍弃之前的结果', async () => {
  const user = userEvent.setup()
  let sendFirst = (_response: Response) => {}
  const first = new Promise<Response>(resolve => { sendFirst = resolve })
  showPage(path => path.endsWith('/21/models') ? first : path.endsWith('/22/models')
    ? ok({ items: [{ id: 'model-two', display_name: '排版模型' }] }) : undefined)
  const row = await screen.findByRole('row', { name: /公众号标准版/ })
  expect(row).toHaveTextContent('通用网关')
  expect(row).toHaveTextContent('写作模型')
  expect(row).not.toHaveTextContent(/https:|model-one/)
  await user.click(screen.getByRole('button', { name: '新增 Agent' }))
  const dialog = within(screen.getByRole('dialog'))
  const provider = await dialog.findByRole('combobox', { name: '提供商' })
  const model = dialog.getByRole('combobox', { name: '模型' })
  expect(model).toBeDisabled()
  await user.selectOptions(provider, '21')
  await user.selectOptions(provider, '22')
  expect(await dialog.findByRole('option', { name: '排版模型' })).toHaveValue('model-two')
  sendFirst(ok({ items: [{ id: 'model-one', display_name: '迟到的模型' }] }))
  expect(dialog.queryByRole('option', { name: '迟到的模型' })).toBeNull()
  expect(model).toHaveValue('')
})

it('替换时发送当前启用项，启用项没有删除入口', async () => {
  const user = userEvent.setup()
  const status = vi.fn<(body: unknown) => Response>(() => ok(null))
  showPage((path, init) => path.endsWith('/12/status') ? status(JSON.parse(String(init?.body))) : undefined)
  const row = await screen.findByRole('row', { name: /公众号标准版/ })
  expect(within(row).queryByRole('button', { name: '删除' })).toBeNull()
  await user.click(within(screen.getByRole('row', { name: /公众号备选/ })).getByRole('button', { name: '启用' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText(/公众号标准版.*自动停用/)).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '确认启用' }))
  expect(status).toHaveBeenCalledWith({ enabled: true, expected_active_id: '11' })
})

it('模型列表失败时可以重试，原 Agent 模型仍可保存', async () => {
  const user = userEvent.setup()
  const catalog = vi.fn(() => Response.json({ code: 502, message: '模型目录不可用' }))
  const save = vi.fn<(body: unknown) => Response>(() => ok(current))
  showPage((path, init) => path.endsWith('/21/models') ? catalog() : path.endsWith('/ai-agents/11') && init?.method === 'PUT'
    ? save(JSON.parse(String(init.body))) : undefined)
  await user.click(within(await screen.findByRole('row', { name: /公众号标准版/ })).getByRole('button', { name: '编辑' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(await dialog.findByText('模型目录不可用')).toBeInTheDocument()
  expect(dialog.getByRole('combobox', { name: '模型' })).toHaveValue('model-one')
  await user.click(dialog.getByRole('button', { name: '重试' }))
  expect(catalog).toHaveBeenCalledTimes(2)
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ provider_id: '21', model: 'model-one', model_name: '写作模型' }))
})

it('确认期间列表刷新也不能改变已确认的操作与旧启用项', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  const role = { role: 'write', name: '公众号编辑', active_id: current.id }
  client.setQueryData(qk.aiAgents, { items: [current, backup], roles: [role] })
  const change = vi.fn<(body: unknown) => Response>(() => ok(null))
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => String(input).endsWith('/status')
    ? change(JSON.parse(String(init?.body))) : ok({ items: [current, backup], roles: [role] })))
  render(<QueryClientProvider client={client}><AIAgentPage /></QueryClientProvider>)
  await user.click(within(screen.getByRole('row', { name: /公众号备选/ })).getByRole('button', { name: '启用' }))
  expect(within(screen.getByRole('dialog')).getByText(/公众号标准版.*自动停用/)).toBeInTheDocument()
  const other = { ...current, id: '13', name: '另一位管理员启用的 Agent' }
  await act(async () => client.setQueryData(qk.aiAgents, { items: [{ ...current, enabled: false }, backup, other], roles: [{ ...role, active_id: other.id }] }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '确认启用' }))
  expect(change).toHaveBeenCalledWith({ enabled: true, expected_active_id: '11' })
})

it('启用冲突后亮出新的替换对象并再次确认', async () => {
  const user = userEvent.setup()
  const next = { ...current, id: '13', name: '已切换的 Agent' }
  let stale = false
  const status = vi.fn<(body: unknown) => Response>().mockImplementationOnce(() => {
    stale = true
    return Response.json({ code: 409, subCode: 40918, message: '该角色的启用项已变更，请重新确认' })
  }).mockImplementation(() => ok(null))
  showPage((path, init) => {
    if (path.endsWith('/12/status')) return status(JSON.parse(String(init?.body)))
    if (stale && path.endsWith('/ai-agents')) return ok({
      items: [{ ...current, enabled: false }, backup, next], roles: [{ role: 'write', name: '公众号编辑', active_id: next.id }],
    })
  })
  await user.click(within(await screen.findByRole('row', { name: /公众号备选/ })).getByRole('button', { name: '启用' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: '确认启用' }))
  expect(await dialog.findByText(/已切换的 Agent.*自动停用/)).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '确认启用' }))
  expect(status.mock.calls.map(([body]) => body)).toEqual([
    { enabled: true, expected_active_id: '11' }, { enabled: true, expected_active_id: '13' },
  ])
})

it('可为公众号对话选择独立角色', async () => {
  const user = userEvent.setup()
  showPage(path => path.endsWith('/ai-agents') ? ok({ items: [], roles: [{ role: 'chat', name: '对话', active_id: null }] }) : undefined)
  expect(await screen.findByText(/按角色管理公众号的对话/)).toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: '新增 Agent' }))
  const role = await within(screen.getByRole('dialog')).findByRole('combobox', { name: '角色' })
  await user.selectOptions(role, '对话')
  expect(role).toHaveValue('chat')
})

it('管理端可以修改共享输出约定，保留操作标识', async () => {
  const user = userEvent.setup()
  const saved = vi.fn<(body: unknown) => Response>(() => ok(null))
  showPage((path, init) => {
    if (path.endsWith('/output/-80') && init?.method === 'PUT') return saved(JSON.parse(String(init.body)))
    if (path.endsWith('/output')) return ok({ items: [{ id: '-80', kind: 'output', name: 'output_chat', content: '原配置', references: 1 }] })
  })
  await user.click(await screen.findByRole('link', { name: '提示词库' }))
  await user.click(await screen.findByRole('link', { name: '输出约定' }))
  await user.click(await screen.findByRole('button', { name: '编辑output_chat' }))
  const dialog = within(screen.getByRole('dialog'))
  const content = dialog.getByLabelText('正文')
  await user.clear(content)
  await user.type(content, '新的输出')
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(saved).toHaveBeenCalledWith({ name: 'output_chat', content: '新的输出' })
})
