import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { MCPTokenPage } from './MCPTokenPage'

afterEach(() => vi.unstubAllGlobals())

it('issues a token with independent permissions and only shows its secret in the result dialog', async () => {
  const metadata = { id: '9007199254740993', label: '本地助手', fingerprint: '12345678', permissions: 5, ver: 1,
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
      expect(JSON.parse(String(options.body))).toEqual({ label: '本地助手', permissions: 5, expires_at: null })
      issued = true
      return Response.json({ code: 201, data: { ...metadata, secret: 'fixture-secret' } })
    }
    return Response.json({ code: 200, data: { items: issued ? [{ ...metadata, status: revoked ? 'revoked' : 'active' }] : [] } })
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
