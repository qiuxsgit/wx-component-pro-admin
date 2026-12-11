import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AICreditSettingsPage } from './AICreditSettingsPage'

afterEach(() => vi.unstubAllGlobals())

it('一次保存开关与点值，并刷新已保存状态', async () => {
  let settings = { enabled: false, point_value: '0.01' }
  const requests: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      settings = JSON.parse(String(init.body))
      requests.push(settings)
      return Response.json({ code: 200, data: null })
    }
    return Response.json({ code: 200, data: settings })
  }))
  const user = userEvent.setup()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><AICreditSettingsPage /></QueryClientProvider>)

  const toggle = await screen.findByRole('switch', { name: '工作空间 AI 计费' })
  expect(toggle).not.toBeChecked()
  await user.click(toggle)
  expect(toggle).toBeChecked()
  expect(screen.getByText('工作空间 AI 计费尚未启用。')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '保存计费设置' }))

  expect(await screen.findByText('工作空间 AI 计费已启用。')).toBeInTheDocument()
  await waitFor(() => expect(requests).toEqual([{ enabled: true, point_value: '0.01' }]))
})
