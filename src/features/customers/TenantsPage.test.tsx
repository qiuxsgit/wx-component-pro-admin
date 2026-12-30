import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TenantDetailPage } from './TenantDetailPage'
import { TenantsPage } from './TenantsPage'
import { createTenantSchema } from './tenantSchema'

const API = '/api/admin/v1'
const TENANT_ID = '900719925474099300'
const OWNER_ID = '900719925474099301'
const tenant = {
  tenant_id: TENANT_ID,
  owner_account_id: OWNER_ID,
  owner_phone: '199****0001',
  creator_account_id: null,
  name: '示例租户',
  status: 1,
  created_at: '2026-12-04T03:24:00Z',
  updated_at: '2026-12-04T03:24:00Z',
}

const detail = {
  ...tenant,
  members: [{ account_id: OWNER_ID, phone: tenant.owner_phone, role: 'owner', created_at: tenant.created_at }],
  authorizers: [],
  role_permissions: { admin: ['mp.audit', 'access_key.manage', 'oa.profile.manage', 'mp.registration.manage'], user: [] },
}

function success(data: unknown, code = 200) {
  return new Response(JSON.stringify({ code, data }))
}

function renderTenantRoutes(initialEntry = '/customers/tenants') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/customers/tenants" element={<TenantsPage />} />
          <Route path="/customers/tenants/:tid" element={<TenantDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('租户管理', () => {
  it('代建校验与服务端保持相同的名称字符数和手机号格式', () => {
    const emoji = '🌱'
    const valid = { name: emoji.repeat(64), owner_phone: '19958000001' }
    expect(createTenantSchema.safeParse(valid).success).toBe(true)
    expect(createTenantSchema.safeParse({ ...valid, name: emoji.repeat(65) }).success).toBe(false)
    expect(createTenantSchema.safeParse({ ...valid, owner_phone: '12958000001' }).success).toBe(false)
  })

  it('从详情返回时恢复筛选和页码，并隐藏租户与成员的内部 ID', async () => {
    const requests: URL[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = new URL(input, 'http://localhost')
      if (url.pathname === API + '/tenants/' + TENANT_ID) return success(detail)
      requests.push(url)
      return success({ items: [tenant], total: 21, limit: 20, offset: 20 })
    }))
    const user = userEvent.setup()
    const { container } = renderTenantRoutes('/customers/tenants?q=示例&status=1&offset=20')

    expect(await screen.findByText('平台代建')).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TENANT_ID)
    await user.click(screen.getByRole('link', { name: '示例租户' }))
    expect(await screen.findByRole('heading', { name: '示例租户' })).toBeInTheDocument()
    expect(screen.getByText('暂无微信账号')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '注册小程序' })).toHaveAttribute('href',
      '/customers/tenants/' + TENANT_ID + '/mini-program-registration?q=' + encodeURIComponent('示例') + '&status=1&offset=20')

    await user.click(screen.getByRole('tab', { name: '成员' }))
    expect(screen.getByText('所有者', { selector: 'td' })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(OWNER_ID)
    expect(container).not.toHaveTextContent(TENANT_ID)

    await user.click(screen.getByRole('tab', { name: '角色权限' }))
    expect(screen.getByText('暂无权限')).toBeInTheDocument()
    expect(screen.getByText('管理工作空间访问密钥')).toBeInTheDocument()
    expect(screen.getByText('管理版本审核')).toBeInTheDocument()
    expect(screen.getByText('管理公众号基本信息')).toBeInTheDocument()
    expect(screen.getByText('注册小程序', { selector: 'li' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: '返回工作空间' }))
    expect(await screen.findByRole('link', { name: '示例租户' })).toBeInTheDocument()
    expect(screen.getByText(/第 2 \/ 2 页/)).toBeInTheDocument()
    expect(screen.getByLabelText('工作空间名称或所有者手机号')).toHaveValue('示例')
    expect(requests[0]?.searchParams.get('status')).toBe('1')
    expect(requests[0]?.searchParams.get('offset')).toBe('20')
  })

  it('代建成功后打开新租户详情', async () => {
    const create = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost')
      if (url.pathname === API + '/tenants/' + TENANT_ID) {
        return success({ ...detail, name: '新租户' })
      }
      if (init?.method === 'POST') {
        create(JSON.parse(String(init.body)))
        return success({ ...tenant, name: '新租户' }, 201)
      }
      return success({ items: [], total: 0, limit: 20, offset: 0 })
    }))
    const user = userEvent.setup()
    renderTenantRoutes()

    await user.click(screen.getByRole('button', { name: '代建工作空间' }))
    const dialog = screen.getByRole('dialog', { name: '代建工作空间' })
    await user.type(within(dialog).getByLabelText('工作空间名称'), '新租户')
    await user.type(within(dialog).getByLabelText('所有者手机号'), '19958000001')
    await user.click(within(dialog).getByRole('button', { name: '确认代建' }))

    expect(await screen.findByRole('heading', { name: '新租户' })).toBeInTheDocument()
    expect(create).toHaveBeenCalledExactlyOnceWith({ name: '新租户', owner_phone: '19958000001' })
  })

  it('切换租户详情页签恢复脱敏并将焦点留在当前页签', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (input === API + '/accounts/' + OWNER_ID + '/phone') return success({ phone: '19958000001' })
      return success(detail)
    }))
    const user = userEvent.setup()
    renderTenantRoutes('/customers/tenants/' + TENANT_ID)

    await user.click(await screen.findByRole('button', { name: '查看完整手机号' }))
    expect(await screen.findByText('19958000001')).toBeInTheDocument()

    const members = screen.getByRole('tab', { name: '成员' })
    await user.click(members)
    expect(members).toHaveFocus()
    expect(screen.queryByText('19958000001')).not.toBeInTheDocument()
    expect(screen.getAllByText('199****0001')).toHaveLength(2)
  })

  it('开发者模式默认关闭，确认后单独更新开关并刷新详情', async () => {
    const user = userEvent.setup()
    const base = API + '/tenants/' + TENANT_ID
    const save = vi.fn()
    let enabled = false
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body))
        save(input, body)
        enabled = body.developer_mode
        return success(null)
      }
      return success({ ...detail, developer_mode: enabled })
    }))
    renderTenantRoutes('/customers/tenants/' + TENANT_ID)

    await user.click(await screen.findByRole('button', { name: '开启开发者模式' }))
    expect(save).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '确认开启' }))
    await user.click(await screen.findByRole('button', { name: '关闭开发者模式' }))
    await user.click(screen.getByRole('button', { name: '确认关闭' }))
    expect(await screen.findByRole('button', { name: '开启开发者模式' })).toBeInTheDocument()
    expect(save.mock.calls).toEqual([
      [base + '/developer-mode', { developer_mode: true }],
      [base + '/developer-mode', { developer_mode: false }],
    ])
  })

  it('开发者模式保存失败时保留确认弹窗和错误信息', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async (_: string, init?: RequestInit) => init?.method === 'PUT'
      ? new Response(JSON.stringify({ code: 500, message: '开关更新失败' }))
      : success(detail)))
    renderTenantRoutes('/customers/tenants/' + TENANT_ID)
    await user.click(await screen.findByRole('button', { name: '开启开发者模式' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: '确认开启' }))
    expect(await dialog.findByText('开关更新失败')).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: '确认开启' })).toBeEnabled()
  })

  it('停用最后一条筛选结果后回到有效页码', async () => {
    const patchTenant = vi.fn()
    const previousPageTenant = { ...tenant, name: '前一页租户', creator_account_id: OWNER_ID }
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        patchTenant(input, JSON.parse(String(init.body)))
        return success(null)
      }
      const url = new URL(input, 'http://localhost')
      const offset = Number(url.searchParams.get('offset'))
      return success({
        items: offset === 20 ? (patchTenant.mock.calls.length ? [] : [tenant]) : [previousPageTenant],
        total: patchTenant.mock.calls.length ? 20 : 21,
        limit: 20,
        offset,
      })
    }))
    const user = userEvent.setup()
    renderTenantRoutes('/customers/tenants?status=1&offset=20')

    await user.click(await screen.findByRole('button', { name: '停用工作空间' }))
    const dialog = screen.getByRole('dialog', { name: '停用工作空间' })
    expect(within(dialog).getByText(/回调、令牌刷新和事件转发照常运行/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '确认停用' }))

    expect(await screen.findByRole('link', { name: '前一页租户' })).toBeInTheDocument()
    expect(screen.getByText('自助创建')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/第 1 \/ 1 页/)).toBeInTheDocument())
    expect(patchTenant).toHaveBeenCalledExactlyOnceWith(API + '/tenants/' + TENANT_ID, { status: 0 })
  })
})

it('在工作空间发放点数并更新余额和账本', async () => {
  const user = userEvent.setup()
  const base = API + '/tenants/' + TENANT_ID
  const grant = vi.fn()
  let available = '0'
  let items: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://localhost')
    if (url.pathname === base + '/ai-credits/adjustments' && init?.method === 'POST') {
      const payload = JSON.parse(String(init.body))
      grant(payload)
      available = payload.points
      items = [{ id: '42', kind: 'adjust', state: 'settled', reason: payload.reason,
        points: payload.points, created_at: 1796700000, stages: [] }]
      return success(items[0], 201)
    }
    if (url.pathname === base + '/ai-credits') {
      return success({ balance: { available, frozen: '0', charged: '0' }, items, total: items.length })
    }
    return success(detail)
  }))
  renderTenantRoutes('/customers/tenants/' + TENANT_ID)
  await user.click(await screen.findByRole('tab', { name: 'AI 额度' }))
  await user.click(await screen.findByRole('button', { name: '发放点数' }))
  const modal = within(screen.getByRole('dialog'))
  await user.type(modal.getByLabelText('点数'), '15')
  await user.type(modal.getByLabelText('原因'), '首期体验')
  await user.click(modal.getByRole('button', { name: '确认发放' }))
  expect(await screen.findByText('首期体验')).toBeInTheDocument()
  expect(grant).toHaveBeenCalledWith(expect.objectContaining({ points: '15', reason: '首期体验', request_key: expect.any(String) }))
})
