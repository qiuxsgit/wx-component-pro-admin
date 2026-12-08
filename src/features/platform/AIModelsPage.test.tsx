import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => vi.unstubAllGlobals())

it('新增独立倍率的模型、预览单价并切换当前模型', async () => {
  const user = userEvent.setup()
  const first = { id: '41', name: '写作模型 A', endpoint: 'https://models.example.com/v1/chat/completions', model: 'model-a', input_cost: '2', output_cost: '8', markup: '1.50', key_configured: true }
  const second = { ...first, id: '42', name: '写作模型 B', model: 'model-b', markup: '2.125' }
  let items = [first]
  let active = first
  const saved = vi.fn<(body: string) => Response>(() => {
    items = [first, second]
    return Response.json({ code: 201, data: second })
  })
  const switchModel = vi.fn<(body: string) => Response>(() => {
    active = second
    return Response.json({ code: 200, data: null })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-models') && init?.method === 'POST') return saved(String(init.body))
    if (path.endsWith('/ai-models/active')) return switchModel(String(init?.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-models') ? { items, active_id: active.id, current_model: active.name }
      : { items: [] }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/ai-models')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: '编辑写作模型 A' }))
  let dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByLabelText('API Key')).toHaveValue('')
  expect(dialog.getByPlaceholderText('已设置，留空沿用')).toBeInTheDocument()
  await user.keyboard('{Escape}')

  await user.click(screen.getByRole('button', { name: '新增模型' }))
  dialog = within(screen.getByRole('dialog'))
  for (const [label, value] of [
    ['模型名称', '写作模型 B'], ['模型 ID', 'model-b'], ['接口地址', first.endpoint], ['API Key', 'test-only'],
    ['输入成本', '2'], ['输出成本', '8'],
  ]) {
    await user.type(dialog.getByLabelText(label, { exact: true }), value)
  }
  await user.clear(dialog.getByLabelText('加价倍率'))
  await user.type(dialog.getByLabelText('加价倍率'), '2.125')
  expect(dialog.getByText('¥4.25', { exact: true })).toBeInTheDocument()
  expect(dialog.getByText('¥17.00', { exact: true })).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '保存模型' }))
  expect(JSON.parse(saved.mock.lastCall?.[0] as string)).toMatchObject({ input_cost: '2', output_cost: '8', markup: '2.125' })

  await user.click(await screen.findByRole('button', { name: '设为当前模型 写作模型 B' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '确认切换' }))
  expect(await screen.findByRole('row', { name: /写作模型 B.*当前模型/ })).toBeInTheDocument()
  expect(JSON.parse(switchModel.mock.lastCall?.[0] as string)).toEqual({ id: '42' })
})
