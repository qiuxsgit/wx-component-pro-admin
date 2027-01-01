import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AIModelAccessPage } from './AIModelAccessPage'

afterEach(() => vi.unstubAllGlobals())

it('按编号与状态排查访问，打开详情才读取报文，并合并已收到的流式内容', async () => {
  const calls: URL[] = []
  const row = {
    id: '9007199254740993', state: 'failed', started_at: '2026-12-10T23:01:08Z', duration_ms: 123,
    http_status: 200, model: 'test-model', provider_name: '测试', agent_name: '文案',
    operation: 'write', round_no: 2, run_key: 'run-key', request_id: 'req-7', workspace_id: '12', user_id: '13',
  }
  const detail = {
    request_body: '{"messages":[{"role":"system","content":"系统指令内容"},{"role":"user","content":[{"type":"text","text":"用户输入"}]}]}',
    response_body: 'data: {"choices":[{"delta":{"reasoning_content":"推理","content":"部"}}]}\n\ndata: {"choices":[{"delta":{"content":"分"}}]}\n\ndata: {bad',
    failure: 'invalid AI provider event',
  }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    calls.push(url)
    return Response.json({ code: 200, data: url.pathname.endsWith('/' + row.id) ? detail : { items: [row], total: 1 } })
  }))
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><AIModelAccessPage /></QueryClientProvider>)
  expect(await screen.findByRole('table')).toHaveTextContent('2026-12-11 07:01:08')
  expect(calls).toHaveLength(1)
  await user.type(screen.getByLabelText('运行或请求编号'), 'req-7')
  await user.selectOptions(screen.getByLabelText('访问状态'), 'failed')
  await user.click(screen.getByRole('button', { name: '查询' }))
  expect(calls.at(-1)?.searchParams.get('state')).toBe('failed')
  expect(calls.at(-1)?.searchParams.get('request')).toBe('req-7')
  await user.click(await screen.findByRole('button', { name: '详情' }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(await dialog.findByText('部分')).toBeInTheDocument()
  expect(dialog.getByText('系统指令内容')).toBeInTheDocument()
  expect(dialog.getByText('推理')).toBeInTheDocument()
  expect(dialog.getByText('invalid AI provider event')).toBeInTheDocument()
  expect(dialog.getByText('用户输入')).toBeInTheDocument()
  expect(dialog.getByText(/data: \{bad/)).toBeInTheDocument()
  expect(calls.at(-1)?.pathname).toBe('/api/admin/v1/platform/ai-model-access/' + row.id)
})

it('重置时恢复默认日期并清空查询条件', async () => {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url)
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><AIModelAccessPage /></QueryClientProvider>)
  const start = screen.getByPlaceholderText<HTMLInputElement>('开始日期')
  const end = screen.getByPlaceholderText<HTMLInputElement>('结束日期')
  const initial = start.value
  const initialEnd = end.value
  fireEvent.focus(start)
  fireEvent.input(start, { target: { value: '2025-12-20' } })
  fireEvent.keyDown(start, { key: 'Enter' })
  fireEvent.focus(end)
  fireEvent.input(end, { target: { value: '2025-12-22' } })
  fireEvent.keyDown(end, { key: 'Enter' })
  expect(calls).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: '查询' }))
  expect(calls.at(-1)).toContain('start=2025-12-20&end=2025-12-22')
  await user.click(screen.getByRole('button', { name: '重置' }))
  expect(start).toHaveValue(initial)
  expect(end).toHaveValue(initialEnd)
  expect(calls.at(-1)).toContain('start=' + initial + '&end=' + initialEnd)
})
