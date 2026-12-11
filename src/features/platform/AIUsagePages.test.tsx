import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { AICostAnalysisPage } from './AICostAnalysisPage'
import { AIUsageRecordsPage } from './AIUsageRecordsPage'

vi.mock('./AIUsageTrend', () => ({ AIUsageTrend: () => <div>日消耗曲线</div> }))

const metrics = {
  calls: 2, unknown_count: 0, cost: '4', estimated_cost: '0', input_tokens: '24', output_tokens: '8',
  cache_hit_tokens: '10', output_images: null, input_count: 2, output_count: 2, cache_hit_count: 2,
}
const highUnitCost = { ...metrics, calls: 1, input_count: 1, cost: '3' }

function mount(content: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{content}</QueryClientProvider>)
}

afterEach(() => vi.unstubAllGlobals())

it('默认按 Agent 跨空间聚合，并可切换用户视图及按单次成本排序', async () => {
  const requestedGroups: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/options')) return Response.json({ code: 200, data: { workspaces: [], agents: [], users: [], models: [] } })
    const group = url.searchParams.get('group') ?? ''
    requestedGroups.push(group)
    const groups = group === 'agent' ? [
      { ...metrics, agent_id: '1', agent_name: '公众号撰稿' },
      { ...highUnitCost, agent_id: '2', agent_name: '公众号排版' },
    ] : [{ ...metrics, workspace_id: '1', user_id: '2', agent_id: '1', workspace_name: '工作室', user_name: '张三', agent_name: '公众号撰稿' }]
    return Response.json({ code: 200, data: { summary: { ...metrics, charged_points: '8' }, days: [], groups } })
  }))
  const user = userEvent.setup()
  mount(<AICostAnalysisPage />)

  const table = within(await screen.findByRole('table'))
  expect(table.getByRole('columnheader', { name: 'Agent' })).toBeInTheDocument()
  expect(table.queryByRole('columnheader', { name: '工作空间' })).toBeNull()
  const first = within(table.getByRole('row', { name: /公众号撰稿/ }))
  expect(first.getByText('输入 24 · 输出 8')).toBeInTheDocument()
  expect(first.getByText('缓存命中 10')).toBeInTheDocument()
  await user.click(table.getByRole('button', { name: '单次成本' }))
  expect(table.getAllByRole('row')[1]).toHaveTextContent('公众号排版')

  await user.click(screen.getByRole('button', { name: '用户' }))
  expect(await screen.findByRole('cell', { name: '张三' })).toBeInTheDocument()
  const headers = within(screen.getByRole('table')).getAllByRole('columnheader')
  expect(headers.slice(0, 3).map((header) => header.textContent)).toEqual(['用户', '工作空间', 'Agent'])
  expect(requestedGroups).toEqual(['agent', 'user'])
})

it('把来源筛选传给记录接口，详情区分未返回的字段和明确为零的字段', async () => {
  const search: string[] = []
  const record = {
    id: '9007199254740993', workspace_id: '1', workspace_name: '工作室', user_id: '2', user_name: '张三',
    agent_id: '3', agent_name: '公众号撰稿', provider_id: '4', provider_name: '供应商', model: 'model-a',
    operation: 'write', round_no: 1, run_key: 'run-a', credit_id: null, started_at: '2026-12-11T04:00:00Z',
    finished_at: null, request_id: 'req-a', source: 'official', cost: '0.1', input_tokens: '9', output_tokens: '7',
    cache_hit_tokens: '0', cache_miss_tokens: '9', reasoning_tokens: null, input_images: null, output_images: null,
    markup: '1', quote: null, state: 'disabled', charged_points: null,
  }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/options')) return Response.json({ code: 200, data: { workspaces: [], agents: [], users: [], models: [] } })
    if (url.pathname.endsWith('/' + record.id)) return Response.json({ code: 200, data: record })
    search.push(url.searchParams.get('source') ?? '')
    return Response.json({ code: 200, data: { items: [record], total: 1 } })
  }))
  const user = userEvent.setup()
  mount(<AIUsageRecordsPage />)

  const table = within(await screen.findByRole('table'))
  expect(table.getByText('输入 9 · 输出 7')).toBeInTheDocument()
  expect(table.getByText('缓存命中 0')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('用量来源'), 'official')
  expect(search).toEqual(['', 'official'])
  await user.click(await screen.findByRole('button', { name: '详情' }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(await dialog.findByText('req-a')).toBeInTheDocument()
  expect(dialog.getByText('缓存命中 Token').parentElement).toHaveTextContent('0')
  expect(dialog.getByText('其中思考 Token').parentElement).toHaveTextContent('—')
})
