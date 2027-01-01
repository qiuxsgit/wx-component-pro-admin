import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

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
  const billing = within(await screen.findByRole('table', { name: '模型加价倍率' }))
  expect(billing.getAllByRole('columnheader')[0]).toHaveTextContent('序号')
  expect(billing.getByRole('columnheader', { name: '生图适配器' })).toBeInTheDocument()
  expect(billing.queryByRole('columnheader', { name: '输入 Token 上限' })).not.toBeInTheDocument()
  expect(billing.queryByRole('columnheader', { name: '输出 Token 上限' })).not.toBeInTheDocument()
  await user.click(billing.getByRole('button', { name: '编辑模型' }))
  const billingDialog = within(screen.getByRole('dialog'))
  expect(billingDialog.getByLabelText('加价倍率')).toHaveValue('1.5')
  expect(billingDialog.queryByLabelText('输出上限参数')).not.toBeInTheDocument()
  await user.click(billingDialog.getByRole('button', { name: '取消' }))
  await user.click(await screen.findByRole('button', { name: /展开.*写作模型/ }))
  expect(screen.getByText('上午忙时')).toBeInTheDocument()
  expect(screen.getByText('此刻适用')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '新建版本' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.selectOptions(dialog.getByLabelText('模型', { exact: true }), model.id)
  function enterTime(field: HTMLElement, value: string) {
    expect(field).toHaveProperty('type', 'text')
    fireEvent.focus(field)
    fireEvent.input(field, { target: { value } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }
  const effective = dialog.getByLabelText('生效时间（北京时间）')
  await user.click(effective)
  expect(dialog.getByRole('button', { name: '选择年份' })).toBeInTheDocument()
  expect(dialog.getByText('此刻')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(effective).toBeInTheDocument()
  vi.setSystemTime(new Date('2027-03-13T18:30:01Z'))
  await user.click(effective)
  await user.click(dialog.getByText('此刻'))
  expect(effective).toHaveValue('2027-03-14 02:30:01')
  enterTime(effective, '2026-12-15 09:30:00')
  await user.click(dialog.getByRole('button', { name: '添加时段' }))
  const timeWindow = within(dialog.getByRole('group', { name: '时段 1' }))
  await user.click(timeWindow.getByRole('button', { name: '周六日' }))
  expect(timeWindow.getByLabelText('开始')).toBeRequired()
  enterTime(timeWindow.getByLabelText('开始'), '09:00')
  enterTime(timeWindow.getByLabelText('结束'), '12:00')
  await user.clear(timeWindow.getByLabelText('命中输入价'))
  await user.type(timeWindow.getByLabelText('命中输入价'), '0.12345678')
  await user.click(dialog.getByRole('button', { name: '保存版本' }))
  expect(await screen.findByText('定价版本已保存')).toBeInTheDocument()
  expect(JSON.parse(save.mock.lastCall?.[0] as string)).toMatchObject({
    model_id: model.id, effective_at: '2026-12-15T09:30:00+08:00', enabled: true,
    windows: [{ weekdays: 96, start_min: 540, end_min: 720, input_hit_cost: '0.12345678' }],
  })
})

it('切换图片定价模式时只展示相应的用量和价格字段', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input)
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-model-prices/billing') ? { items: [{ id: '7', model_name: '配图模型', model: 'images', provider_id: '1', provider_name: '网关', markup: '1.5', billing_limits: {} }] }
      : { items: [] }
    return Response.json({ code: 200, data })
  }))
  window.history.pushState({}, '', '/platform/ai-model-prices')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: '新建版本' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByLabelText('请求服务档')).toBeInTheDocument()
  await user.selectOptions(dialog.getByLabelText('计量方式'), 'image_count')
  expect(dialog.getByLabelText('输出图片价')).toBeInTheDocument()
  expect(dialog.queryByLabelText('未命中输入价')).not.toBeInTheDocument()
  expect(dialog.queryByLabelText('请求服务档')).not.toBeInTheDocument()
  await user.selectOptions(dialog.getByLabelText('计量方式'), 'image_token')
  expect(dialog.getByLabelText('图片输出 Token 价')).toBeInTheDocument()
  expect(dialog.getByLabelText('图片输出 Token 上限')).toBeInTheDocument()
  expect(dialog.queryByLabelText('输出图片价')).not.toBeInTheDocument()
})

it('将旧版定价转换为通用计费档时保留峰谷价格', async () => {
  const user = userEvent.setup()
  const model = { id: '7', model_name: '写作模型', model: 'editor', provider_id: '1', provider_name: '网关', markup: '1.5', billing_limits: {} }
  const offPeak = { input_miss_cost: '1', input_hit_cost: '0.1', output_cost: '2' }
  const peak = { input_miss_cost: '4', input_hit_cost: '0.4', output_cost: '8' }
  const version = {
    ...offPeak, id: '3', effective_at: '2026-12-01T00:00:00Z', model_id: model.id, enabled: true, remark: '',
    is_current: true, active_window: null, windows: [{ ...peak, weekdays: 31, start_min: 540, end_min: 720, remark: '上午忙时' }],
  }
  const save = vi.fn((body: string) => Response.json({ code: 200, data: { ...version, ...JSON.parse(body) } }))
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-model-prices/3') && init?.method === 'PUT') return save(String(init.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-model-prices/billing') ? { items: [model] }
      : { items: [version] }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/ai-model-prices')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: /^编辑$/ }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: '添加计费档' }))
  await user.click(dialog.getByRole('button', { name: '保存版本' }))
  expect(await screen.findByText('定价版本已保存')).toBeInTheDocument()
  const saved = JSON.parse(save.mock.lastCall?.[0] as string)
  expect(saved).toMatchObject({
    windows: [],
    tiers: [offPeak, { ...peak, weekdays: 31, start_min: 540, end_min: 720 }],
  })
  expect(saved.tiers.every((tier: { service_tier?: string }) => !tier.service_tier)).toBe(true)
})

const imageModel = { id: '9007199254740993', provider_id: '1', provider_name: '网关', model: 'photo', model_name: 'photo', image_adapter: 'toapis', markup: '1.00' }

function renderPricing(models = [imageModel], versions: object[] = [], failCurrent = false) {
  const save = vi.fn()
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/image-model') && failCurrent) {
      failCurrent = false
      return Response.json({ code: 502, message: '读取失败' })
    }
    if (init?.method === 'PUT') save(JSON.parse(String(init.body)))
    if (path.endsWith('/1/models')) return Response.json({ code: 502, message: '无模型目录' })
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/ai-model-prices/billing') ? { items: models }
      : path.endsWith('/ai-providers') ? { items: [{ id: '1', name: '网关', key_configured: true }, { id: '2', name: '备用', key_configured: false }] }
      : path.endsWith('/image-model') ? { model_id: imageModel.id }
      : { items: versions }
    return Response.json({ code: 200, data })
  })
  window.history.pushState({}, '', '/platform/ai-model-prices')
  render(<Providers><AppRoutes /></Providers>)
  return save
}

it('目录失败时可手填上游模型 ID 并配置生图适配器', async () => {
  const user = userEvent.setup()
  const save = renderPricing([])
  await user.click(await screen.findByRole('button', { name: '配置计费模型' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.selectOptions(dialog.getByLabelText('提供商'), await dialog.findByRole('option', { name: '网关' }))
  await dialog.findByText('加载模型列表失败')
  await user.click(dialog.getByLabelText('手动输入模型 ID'))
  await user.type(dialog.getByLabelText('模型 ID'), ' photo ')
  expect(dialog.getByLabelText('生图适配器')).toHaveValue('')
  await user.selectOptions(dialog.getByLabelText('生图适配器'), 'toapis')
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(save).toHaveBeenCalledWith({ provider_id: '1', model: 'photo', model_name: 'photo', image_adapter: 'toapis', markup: '1.00' })
})

it('只改倍率时保留适配器，ToAPIs 仅可使用按张生图价格', async () => {
  const user = userEvent.setup()
  const save = renderPricing()
  await user.click(await screen.findByRole('button', { name: '编辑模型' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByLabelText('生图适配器')).toHaveValue('toapis')
  fireEvent.change(dialog.getByLabelText('加价倍率'), { target: { value: '2' } })
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ image_adapter: 'toapis', markup: '2' }))
  await user.click(await screen.findByRole('button', { name: '新建版本' }))
  await user.selectOptions(screen.getByLabelText('模型'), imageModel.id)
  expect(screen.getByRole('option', { name: '图片按 Token' })).toBeDisabled()
  expect(screen.getByRole('option', { name: '图片按张' })).toBeEnabled()
})

it('全局选择仅允许连接、适配器和价格匹配的模型，失效的当前值须显式停用', async () => {
  const user = userEvent.setup()
  const models = [imageModel, ...['openai', 'seedream', 'toapis', '', 'unknown', 'openai', 'openai', 'openai'].map((image_adapter, i) =>
    ({ ...imageModel, image_adapter, id: String(i), model: 'm' + i, provider_id: i === 5 ? '2' : '1' }))]
  const versions = models.map(({ id }) => ({
    id, model_id: id, meter: id === '0' || id === imageModel.id ? 'image_token' : 'image_count', enabled: id !== '6',
    is_current: id !== '7', effective_at: '2026-12-01T00:00:00Z', windows: [],
  }))
  const save = renderPricing(models, versions)
  await user.click(await screen.findByRole('button', { name: '当前生图模型' }))
  const select = screen.getByLabelText('供应商与模型') as HTMLSelectElement
  expect(select).toHaveValue(imageModel.id)
  expect(select.selectedOptions[0]).toBeDisabled()
  expect(Array.from(select.options).filter(option => !option.disabled).map(option => option.value)).toEqual(['', '0', '1', '2'])
  const submit = screen.getByRole('button', { name: '保存生图模型' })
  expect(submit).toBeDisabled()
  await user.selectOptions(select, '')
  await user.click(submit)
  expect(save).toHaveBeenCalledWith({ model_id: null })
})

it('重试读取当前生图模型后显示真实选择，不误停用', async () => {
  const user = userEvent.setup()
  renderPricing([imageModel], [{
    id: '1', model_id: imageModel.id, meter: 'image_count', enabled: true,
    is_current: true, effective_at: '2026-12-01T00:00:00Z', windows: [],
  }], true)
  await user.click(await screen.findByRole('button', { name: '当前生图模型' }))
  await user.click(screen.getByRole('button', { name: '重试' }))
  expect(await screen.findByDisplayValue('网关 · photo')).toHaveValue(imageModel.id)
})

it('手填已有提供商和模型 ID 时，未选择适配器就不覆盖原值', async () => {
  const user = userEvent.setup()
  const save = renderPricing()
  await user.click(await screen.findByRole('button', { name: '配置计费模型' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByLabelText('手动输入模型 ID'))
  await user.selectOptions(dialog.getByLabelText('提供商'), await dialog.findByRole('option', { name: '网关' }))
  await user.type(dialog.getByLabelText('模型 ID'), imageModel.model)
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(save).toHaveBeenCalledWith({ provider_id: '1', model: 'photo', model_name: 'photo', markup: '1.00' })
})

it('编辑已有模型时可以显式停用生图', async () => {
  const user = userEvent.setup()
  const save = renderPricing()
  await user.click(await screen.findByRole('button', { name: '编辑模型' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.selectOptions(dialog.getByLabelText('生图适配器'), '')
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ image_adapter: '' }))
})
