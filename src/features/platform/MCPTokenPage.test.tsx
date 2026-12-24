import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { MCPTokenPage } from './MCPTokenPage'

const permission_options = [
  { group: 'AI 与费用', label: '读取 Agent 和模型配置', key: 'ai.read', requires: [], tools: ['get_ai_agent'] },
  { group: 'AI 与费用', label: '删除未引用的提示词', key: 'ai.delete', requires: [], tools: ['delete_ai_rule'] },
  { group: 'AI 与费用', label: '诊断 Agent 和查看提示词历史', key: 'ai.diagnose', requires: ['ai.read'], tools: ['preview_ai_agent_prompt'] },
  { group: '平台与客户', label: '查看回调摘要', key: 'callback.read', requires: [], tools: ['list_callback_events'] },
]

afterEach(() => vi.unstubAllGlobals())

it('issues a token with independent permissions and only shows its secret in the result dialog', async () => {
  const metadata = { id: '9007199254740993', label: '本地助手', fingerprint: '12345678', permissions: ['ai.read', 'ai.delete'], ver: 1,
    status: 'active', created_by: '1', created_at: '2026-12-11T08:00:00Z', expires_at: null, last_used_at: null, revoked_at: null }
  let issued = false
  let revoked = false
  const request = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    if (String(input).endsWith('/9007199254740993/revoke')) {
      expect(JSON.parse(String(options?.body))).toEqual({ ver: 1 })
      revoked = true
      return Response.json({ code: 200, data: { ...metadata, status: 'revoked', ver: 2 } })
    }
    if (options?.method === 'POST') {
      expect(JSON.parse(String(options.body))).toEqual({ label: '本地助手', permissions: ['ai.read', 'ai.delete'], expires_at: null })
      issued = true
      return Response.json({ code: 201, data: { ...metadata, secret: 'fixture-secret' } })
    }
    return Response.json({ code: 200, data: { permission_options, items: issued ? [{ ...metadata, status: revoked ? 'revoked' : 'active' }] : [] } })
  })
  vi.stubGlobal('fetch', request)
  const user = userEvent.setup()
  render(<Providers><MCPTokenPage /></Providers>)
  expect(screen.getByText(/模型定价与全局生图模型/)).toBeVisible()
  await user.click(await screen.findByRole('button', { name: '签发令牌' }))
  const form = screen.getByRole('dialog')
  await user.type(within(form).getByLabelText('名称'), '本地助手')
  await user.click(within(form).getByLabelText('读取 Agent 和模型配置'))
  await user.click(within(form).getByLabelText('删除未引用的提示词'))
  await user.click(within(form).getByRole('button', { name: '签发' }))
  await screen.findByText('fixture-secret')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '完成' }))
  expect(screen.queryByText('fixture-secret')).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: '吊销' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '确认吊销' }))
  expect(await screen.findByText('已吊销')).toBeInTheDocument()
})

it('edits the current grant by version and previews only tools with satisfied prerequisites', async () => {
  const metadata = { id: '9007199254740993', label: '值班', fingerprint: '12345678', permissions: ['callback.read'], ver: 7,
    status: 'active', created_by: '1', created_at: '2026-12-11T08:00:00Z', expires_at: null, last_used_at: null, revoked_at: null }
  const request = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    if (options?.method === 'PUT') {
      expect(String(input)).toMatch(/mcp-tokens\/9007199254740993$/)
      expect(JSON.parse(String(options.body))).toEqual({ ver: 7, permissions: ['callback.read', 'ai.diagnose', 'ai.read'] })
      metadata.permissions = ['callback.read', 'ai.diagnose', 'ai.read']
      return Response.json({ code: 200, data: metadata })
    }
    return Response.json({ code: 200, data: { permission_options, items: [metadata] } })
  })
  vi.stubGlobal('fetch', request)
  const user = userEvent.setup()
  render(<Providers><MCPTokenPage /></Providers>)
  await user.click(await screen.findByRole('button', { name: '编辑权限' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByLabelText('查看回调摘要')).toBeChecked()
  expect(dialog.getByText('list_callback_events')).toBeVisible()
  await user.click(dialog.getByLabelText('诊断 Agent 和查看提示词历史'))
  expect(dialog.queryByText('preview_ai_agent_prompt')).toBeNull()
  expect(dialog.getByLabelText('读取 Agent 和模型配置')).not.toBeChecked()
  await user.click(dialog.getByLabelText('读取 Agent 和模型配置'))
  expect(dialog.getByText('preview_ai_agent_prompt')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: '保存权限' }))
  expect(await screen.findByText(/读取 Agent 和模型配置、诊断 Agent 和查看提示词历史/)).toBeVisible()
})

it('keeps approval keys independent from read keys', async () => {
  let saved: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, options?: RequestInit) => {
    if (options?.method === 'POST') {
      saved = JSON.parse(String(options.body)).permissions
      return Response.json({ code: 201, data: { secret: 'issued' } })
    }
    return Response.json({ code: 200, data: { items: [], permission_options: [...permission_options,
      { group: '需要本人确认', key: 'update_system_setting', requires: [], label: '修改系统设置', tools: ['update_system_setting'] }] } })
  }))
  const user = userEvent.setup()
  render(<Providers><MCPTokenPage /></Providers>)
  await screen.findByText('暂无 MCP 令牌')
  await user.click(screen.getByRole('button', { name: '签发令牌' }))
  await user.type(screen.getByLabelText('名称'), '维护')
  await user.click(screen.getByLabelText('修改系统设置'))
  await user.click(screen.getByLabelText('查看回调摘要'))
  expect(screen.getByText('update_system_setting')).toBeVisible()
  await user.click(screen.getByRole('button', { name: '签发' }))
  await screen.findByText('issued')
  expect(saved).toEqual(['update_system_setting', 'callback.read'])
})

it('requires a deliberate click after showing the immutable target, impact and reason', async () => {
  const id = '0123456789abcdef0123456789abcdef'
  let sent: unknown = null
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    if (String(input).endsWith('/confirmations/' + id)) {
      if (options?.method === 'POST') {
        sent = JSON.parse(String(options.body))
        return Response.json({ code: 200, data: null })
      }
      return Response.json({ code: 200, data: { approval: { id, tool: 'set_tenant_status', token_id: '7',
        label: '启停工作空间', impact: '停用会影响全体成员', params: { tenant_id: '9007199254740993', status: 0, reason: '管理员复核' },
        expires_at: '2099-12-24T12:00:00Z' }, revision: 'live-1', current: { name: '演示工作空间' } } })
    }
    return Response.json({ code: 200, data: { items: [], permission_options } })
  }))
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?confirmation=' + id)
  render(<Providers><MCPTokenPage /></Providers>)
  expect(await screen.findByText('停用会影响全体成员')).toBeVisible()
  expect(screen.getByText('演示工作空间')).toBeVisible()
  expect(screen.getByText('管理员复核')).toBeVisible()
  expect(screen.getByText('9007199254740993')).toBeVisible()
  expect(sent).toBeNull()
  await user.click(screen.getByRole('button', { name: '确认执行' }))
  expect(await screen.findByText('操作已完成')).toBeVisible()
  expect(sent).toEqual({ revision: 'live-1' })
  window.history.replaceState(null, '', '/')
})

it('only runs a paid test after the signer enters their own input', async () => {
  const id = 'af'.repeat(16)
  let sent: unknown = null
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    if (!String(input).endsWith('/confirmations/' + id)) return Response.json({ code: 200, data: { items: [], permission_options } })
    if (options?.method === 'POST') {
      sent = JSON.parse(String(options.body))
      return Response.json({ code: 200, data: { output_characters: 15 } })
    }
    return Response.json({ code: 200, data: { approval: { id, tool: 'test_ai_agent', token_id: '7', label: '付费测试 Agent',
      params: { id: '32', reason: '测试' }, expires_at: '2099-12-24T12:00:00Z' }, revision: 'probe-1',
      current: { reference_price_per_million_cny: { output_cost: '3.20' } } } })
  }))
  const user = userEvent.setup()
  render(<Providers><MCPTokenPage /></Providers>)
  await user.click(screen.getByRole('button', { name: '确认请求' }))
  await user.type(screen.getByLabelText('确认请求编号'), id)
  const approve = await screen.findByRole('button', { name: '确认费用并测试' })
  expect(approve).toBeDisabled()
  expect(screen.getByText(/3\.20/)).toBeVisible()
  await user.type(screen.getByLabelText(/测试文本/), '管理员填写的原话')
  await user.click(approve)
  expect(await screen.findByText('操作已完成')).toBeVisible()
  expect(sent).toEqual({ revision: 'probe-1', text: '管理员填写的原话' })
  window.history.replaceState(null, '', '/')
})
