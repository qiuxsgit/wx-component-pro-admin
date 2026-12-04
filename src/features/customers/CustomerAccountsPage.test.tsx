import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CustomerAccountsPage } from './CustomerAccountsPage'

const account = {
  account_id: '9007199254740993',
  nickname: '青禾商家',
  phone: '139****0001',
  status: 1,
  tenant_quota: 4,
  last_login_at: '2026-12-04T10:00:00Z',
  created_at: '2026-12-03T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
}

const accountWithoutNickname = {
  ...account,
  account_id: '9007199254740994',
  nickname: '',
  phone: '139****0002',
  status: 0,
  tenant_quota: null,
  last_login_at: null,
}

function renderPage(path = '/customers/accounts', initialAccount = account) {
  let currentAccount = initialAccount
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'https://admin.test')
    if (url.pathname === '/api/admin/v1/platform/settings') {
      return Response.json({ code: 200, data: { tenant_quota_default: 3, sms_daily_limit: 100 } })
    }
    if (url.pathname === '/api/admin/v1/accounts' && (!init?.method || init.method === 'GET')) {
      return Response.json({
        code: 200,
        data: {
          items: [currentAccount, accountWithoutNickname],
          total: 80,
          limit: Number(url.searchParams.get('limit')),
          offset: Number(url.searchParams.get('offset')),
        },
      })
    }
    if (url.pathname === '/api/admin/v1/accounts/9007199254740993' && init?.method === 'PATCH') {
      currentAccount = { ...currentAccount, ...JSON.parse(String(init.body)) }
      return Response.json({ code: 200, data: null })
    }
    throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${input}`)
  })
  vi.stubGlobal('fetch', fetchMock)

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <CustomerAccountsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('客户账号', () => {
  it('按手机号前缀查询时回到第一页', async () => {
    const user = userEvent.setup()
    const fetchMock = renderPage('/customers/accounts?phone=138&offset=50')
    await screen.findByText('青禾商家')
    expect(fetchMock.mock.calls.some(([url]) => {
      const query = new URL(url, 'https://admin.test').searchParams
      return query.get('phone') === '138' && query.get('offset') === '50'
    })).toBe(true)

    const field = screen.getByLabelText('手机号前缀')
    await user.clear(field)
    await user.type(field, '139')
    await user.click(screen.getByRole('button', { name: '查询' }))

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => {
        const query = new URL(url, 'https://admin.test').searchParams
        return query.get('phone') === '139' && query.get('offset') === '0'
      })).toBe(true)
    })
  })

  it('隐藏账号 ID，并在一列显示两种时间', async () => {
    renderPage()
    const row = await screen.findByRole('row', { name: /未设置昵称/ })

    expect(within(row).getByText('139****0002')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: /查看.*手机号/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '时间' })).toBeInTheDocument()
    const timeCell = within(row).getByRole('cell', { name: /最近登录.*从未登录.*注册时间/ })
    expect(within(timeCell).getByText('从未登录')).toBeInTheDocument()
    expect(screen.queryByText(account.account_id, { exact: false })).not.toBeInTheDocument()
    expect(screen.queryByText(accountWithoutNickname.account_id, { exact: false })).not.toBeInTheDocument()
  })

  it.each([
    { option: '使用平台默认值', amount: null },
    { option: '设置账号专属额度', amount: 0 },
  ])('选「$option」时提交相应的额度值', async ({ option, amount }) => {
    const user = userEvent.setup()
    const fetchMock = renderPage()
    const row = await screen.findByRole('row', { name: /青禾商家/ })
    await user.click(within(row).getByRole('button', { name: '调整额度' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: option }))
    if (amount !== null) {
      const input = within(dialog).getByRole('spinbutton')
      await user.clear(input)
      await user.type(input, String(amount))
    }
    await user.click(within(dialog).getByRole('button', { name: '保存额度' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/v1/accounts/9007199254740993', expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ tenant_quota: amount }),
      }))
    })
    expect(await within(row).findByText(amount === null ? '3 个' : '0 个')).toBeInTheDocument()
  })

  it('提示已有会话会失效，确认后只提交账号状态', async () => {
    const user = userEvent.setup()
    const fetchMock = renderPage()
    const row = await screen.findByRole('row', { name: /青禾商家/ })
    await user.click(within(row).getByRole('button', { name: '停用' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/已有会话会失效/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '停用账号' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/v1/accounts/9007199254740993', expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ status: 0 }),
      }))
    })
    expect(await within(row).findByRole('button', { name: '启用' })).toBeInTheDocument()
  })

  it('确认停用时只显示打码手机号', async () => {
    const user = userEvent.setup()
    renderPage(undefined, { ...account, phone: '13900000001' })
    const row = await screen.findByRole('row', { name: /青禾商家/ })
    await user.click(within(row).getByRole('button', { name: '停用' }))
    const dialog = screen.getByRole('dialog')

    expect(within(dialog).getByText('139****0001')).toBeInTheDocument()
    expect(within(dialog).queryByText('13900000001')).not.toBeInTheDocument()
  })
})
