import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => vi.unstubAllGlobals())

it('提供商配置使用显示名称，编辑不回显 API Key', async () => {
  const user = userEvent.setup()
  const first = { id: '41', name: '旧网关', base_url: 'https://models.example.com/v1', protocol: 'openai-compatible', key_configured: true, references: 1 }
  const second = { ...first, id: '42', name: '新网关', references: 0 }
  let items = [first]
  const saved = vi.fn<(body: string) => Response>(() => {
    items = [first, second]
    return Response.json({ code: 201, data: second })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-providers') && init?.method === 'POST') return saved(String(init.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-providers') ? { items } : { items: [] }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/ai-providers')
  render(<Providers><AppRoutes /></Providers>)
  await screen.findByText('旧网关', {}, { timeout: 3000 })
  expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent('序号')
  await user.click(screen.getByRole('button', { name: '编辑旧网关' }))
  let dialog = within(screen.getByRole('dialog'))
  expect(dialog.queryByLabelText('平台')).not.toBeInTheDocument()
  expect(screen.queryByText(/Webhook/)).not.toBeInTheDocument()
  expect(dialog.getByLabelText('文本协议')).toHaveValue('openai-compatible')
  expect(dialog.getByLabelText('API Key')).toHaveValue('')
  expect(dialog.getByPlaceholderText('已设置，留空沿用')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: '新增提供商' }))
  dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('提供商名称'), '新网关')
  await user.type(dialog.getByLabelText('API 基础地址'), first.base_url)
  await user.type(dialog.getByLabelText('API Key'), 'test-only')
  await user.click(dialog.getByRole('button', { name: '保存提供商' }))
  expect(JSON.parse(saved.mock.lastCall?.[0] as string)).toEqual({
    name: second.name, base_url: first.base_url, api_key: 'test-only', protocol: 'openai-compatible',
  })
  expect(await screen.findByRole('row', { name: /新网关/ })).toBeInTheDocument()
})
