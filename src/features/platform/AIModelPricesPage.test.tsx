import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => vi.unstubAllGlobals())

it('展开当前时段并新增独立的模型定价版本', async () => {
  const user = userEvent.setup()
  const model = { id: '9007199254740993', model_name: '写作模型', model: 'editor-standard', provider_id: '1', provider_name: '通用网关', markup: '1.5', billing_limits: { input_limit: 8000, output_limit: 2000 } }
  const base = { input_miss_cost: '2', input_hit_cost: '0.12345678', output_cost: '8' }
  const version = {
    ...base, id: '-9007199254740993', effective_at: '2026-12-01T00:00:00Z', model_id: model.id,
    enabled: true, remark: '', is_current: true, active_window: 0,
    windows: [{ ...base, weekdays: 31, start_min: 540, end_min: 720, remark: '上午忙时' }],
  }
  let items = [version]
  const save = vi.fn((body: string) => {
    const input = JSON.parse(body)
    const saved = { ...version, ...input, id: '2', is_current: false, active_window: null }
    items = [...items, saved]
    return Response.json({ code: 201, data: saved })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-model-prices') && init?.method === 'POST') return save(String(init.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-model-prices/billing') ? { items: [model] }
      : { items }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/ai-model-prices')
  render(<Providers><AppRoutes /></Providers>)
  expect(await screen.findByRole('heading', { name: 'AI 模型定价' })).toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: /展开.*写作模型/ }))
  expect(screen.getByText('上午忙时')).toBeInTheDocument()
  expect(screen.getByText('此刻适用')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '新建版本' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.selectOptions(dialog.getByLabelText('模型', { exact: true }), model.id)
  fireEvent.input(dialog.getByLabelText('生效时间（北京时间）'), { target: { value: '2026-12-15T09:30' } })
  await user.click(dialog.getByRole('button', { name: '添加时段' }))
  const timeWindow = within(dialog.getByRole('group', { name: '时段 1' }))
  await user.click(timeWindow.getByRole('button', { name: '周六日' }))
  fireEvent.input(timeWindow.getByLabelText('开始'), { target: { value: '09:00' } })
  fireEvent.input(timeWindow.getByLabelText('结束'), { target: { value: '12:00' } })
  await user.clear(timeWindow.getByLabelText('命中输入价'))
  await user.type(timeWindow.getByLabelText('命中输入价'), '0.12345678')
  await user.click(dialog.getByRole('button', { name: '保存版本' }))
  expect(await screen.findByText('定价版本已保存')).toBeInTheDocument()
  expect(JSON.parse(save.mock.lastCall?.[0] as string)).toMatchObject({
    model_id: model.id, effective_at: '2026-12-15T09:30:00+08:00', enabled: true,
    windows: [{ weekdays: 96, start_min: 540, end_min: 720, input_hit_cost: '0.12345678' }],
  })
})
