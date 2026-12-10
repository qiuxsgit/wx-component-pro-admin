import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => vi.unstubAllGlobals())

it('新增独立倍率和计费用量上限的模型', async () => {
  const user = userEvent.setup()
  const first = { id: '41', name: '写作模型 A', endpoint: 'https://models.example.com/v1/chat/completions', model: 'model-a', markup: '1.50', key_configured: true }
  const second = { ...first, id: '42', name: '写作模型 B', model: 'model-b', markup: '2.125' }
  let items = [first]
  const saved = vi.fn<(body: string) => Response>(() => {
    items = [first, second]
    return Response.json({ code: 201, data: second })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-models') && init?.method === 'POST') return saved(String(init.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-models') ? { items }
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
  ]) {
    await user.type(dialog.getByLabelText(label, { exact: true }), value)
  }
  await user.clear(dialog.getByLabelText('加价倍率'))
  await user.type(dialog.getByLabelText('加价倍率'), '2.125')
  await user.type(dialog.getByLabelText('输入 Token 上限'), '8000')
  await user.type(dialog.getByLabelText('输出 Token 上限'), '2000')
  await user.selectOptions(dialog.getByLabelText('输出上限参数'), 'max_tokens')
  expect(dialog.queryByLabelText('输入成本')).not.toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '保存模型' }))
  expect(JSON.parse(saved.mock.lastCall?.[0] as string)).toEqual({
    name: second.name, model: second.model, endpoint: first.endpoint, api_key: 'test-only', markup: '2.125',
    billing_limits: { input_limit: 8000, output_limit: 2000, output_field: 'max_tokens' },
  })
  expect(await screen.findByRole('row', { name: /写作模型 B/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /设为当前模型/ })).not.toBeInTheDocument()
})
