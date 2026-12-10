import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'

afterEach(() => vi.unstubAllGlobals())

it('在公众号编辑 Agent 内独立选择模型', async () => {
  const user = userEvent.setup()
  let model = { model_id: '41', model: '当前写作模型' }
  const save = vi.fn((body: string) => {
    model = { ...JSON.parse(body), model: '新写作模型' }
    return Response.json({ code: 200, data: null })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/ai-agent/model') && init?.method === 'PUT') return save(String(init.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/prompts') ? { ...model, items: [] }
      : path.endsWith('/ai-models') ? { items: [
        { id: '41', name: '当前写作模型', model: 'model-a', key_configured: true },
        { id: '42', name: '新写作模型', model: 'model-b', key_configured: true },
      ] } : { items: [] }
    return Response.json({ code: 200, data })
  }))
  window.history.pushState({}, '', '/platform/ai-agent')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: '选择模型' }))
  const dialog = within(screen.getByRole('dialog'))
  const select = await dialog.findByRole('combobox', { name: '模型' })
  expect(select).toHaveValue('41')
  await user.selectOptions(select, '42')
  await user.click(dialog.getByRole('button', { name: '保存模型绑定' }))
  expect(await screen.findByText('新写作模型', { exact: true })).toBeInTheDocument()
  expect(JSON.parse(save.mock.lastCall?.[0] as string)).toEqual({ model_id: '42' })
})

it('保留版本冲突时的输入，并独立保存工作内容和恢复续写技能', async () => {
  const user = userEvent.setup()
  const initial = { version: 1, updated_at: '2026-12-08T11:00:00Z', operator_id: null }
  const persona = { ...initial, id: '-1', version_id: '-1', kind: 'persona', name: '公众号编辑人设', content: '保持自然语气' }
  let work = { ...initial, id: '-2', version_id: '-2', kind: 'work', name: '公众号编辑职责', content: '编辑公众号正文' }
  const previous = { ...initial, id: '-5', version_id: '-5', kind: 'skill', stage: 'continue', name: '续写', content: '沿用历史语气' }
  let skill = { ...previous, version: 2, version_id: '101', content: '延续上文逻辑' }
  const update = vi.fn<(body: string) => Response>().mockImplementationOnce(() => {
    work = { ...work, version: 2, version_id: '102', content: '另一位管理员的改动' }
    return Response.json({ code: 409, message: '此配置已更新' })
  })
    .mockImplementationOnce(() => {
      work = { ...work, version: 3, version_id: '104', content: '负责公众号写作和审稿' }
      return Response.json({ code: 200, data: work })
    })
  const restore = vi.fn<(body: string) => Response>(() => {
    skill = { ...previous, version: 3, version_id: '103' }
    return Response.json({ code: 200, data: skill })
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/prompts/-2')) return update(String(init?.body))
    if (path.endsWith('/prompts/-5/restore')) return restore(String(init?.body))
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/prompts/-5/versions') ? { items: [skill, previous] }
      : path.endsWith('/prompts') ? { model: 'editor-model', items: [persona, work, skill] }
      : { items: [] }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/ai-agent')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('tab', { name: '工作内容' }))
  await user.click(screen.getByRole('button', { name: '编辑公众号编辑职责' }))
  let dialog = within(screen.getByRole('dialog'))
  const body = dialog.getByLabelText('配置正文')
  await user.clear(body)
  await user.type(body, '负责公众号写作和审稿')
  await user.click(dialog.getByRole('button', { name: '保存并生效' }))
  expect(await dialog.findByText('此配置已更新')).toBeInTheDocument()
  expect(body).toHaveValue('负责公众号写作和审稿')
  expect(dialog.getByText(/当前版本 v1/)).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(await screen.findByText('另一位管理员的改动')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '编辑公众号编辑职责' }))
  dialog = within(screen.getByRole('dialog'))
  await user.clear(dialog.getByLabelText('配置正文'))
  await user.type(dialog.getByLabelText('配置正文'), '负责公众号写作和审稿')
  await user.click(dialog.getByRole('button', { name: '保存并生效' }))
  expect(await screen.findByText('负责公众号写作和审稿')).toBeInTheDocument()
  expect(JSON.parse(update.mock.lastCall?.[0] as string)).toEqual({ content: '负责公众号写作和审稿', expected_version: 2 })

  await user.click(screen.getByRole('tab', { name: '人设' }))
  expect(screen.getByText('保持自然语气')).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: '技能' }))
  await user.click(screen.getByRole('button', { name: '版本记录续写' }))
  dialog = within(screen.getByRole('dialog'))
  await user.click(await dialog.findByRole('button', { name: '查看版本 v1' }))
  expect(dialog.getByText('沿用历史语气')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '恢复此版本' }))
  expect(await screen.findByRole('cell', { name: 'v3' })).toBeInTheDocument()
  expect(JSON.parse(restore.mock.lastCall?.[0] as string)).toEqual({ version_id: '-5', expected_version: 2 })
})
