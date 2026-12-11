import { focusManager } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'

const users = [
  { id: '9223372036854775807', username: 'qiu', role: 'owner', status: 1, last_login_at: null },
  { id: '2', username: 'ops-active', role: 'admin', status: 1, last_login_at: '2026-12-04T08:00:00+08:00' },
  { id: '3', username: 'ops-disabled', role: 'admin', status: 0, last_login_at: null },
]

function openPage(role: 'owner' | 'admin', createError = false, denied = () => false) {
  let currentRole: 'owner' | 'admin' | null = role
  const request = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    const url = String(input).split('?')[0]
    if (url.endsWith('/setup/status')) return Response.json({ code: 200, data: { initialized: true } })
    if (url.endsWith('/auth/me')) {
      if (denied()) currentRole = 'admin'
      return currentRole
        ? Response.json({ code: 200, data: { username: currentRole === 'owner' ? 'qiu' : 'ops-active', role: currentRole } })
        : Response.json({ code: 401, subCode: 40101, message: '未登录' })
    }
    if (url.endsWith('/auth/login')) {
      currentRole = 'admin'
      return Response.json({ code: 200, data: { username: 'ops-active', role: currentRole } })
    }
    if (url.endsWith('/authorizers')) return Response.json({ code: 200, data: { items: [] } })
    if (url.includes('/admin-users') && denied()) {
      return Response.json({ code: 403, subCode: 40301, message: '没有权限管理平台管理员' })
    }
    if (url.endsWith('/admin-users') && options?.method === 'POST') {
      return createError
        ? Response.json({ code: 409, message: '管理员账号已存在' })
        : Response.json({ code: 201, data: users[1] })
    }
    if (url.endsWith('/admin-users')) return Response.json({ code: 200, data: { items: users } })
    if (url.includes('/admin-users/') && options?.method === 'PATCH') {
      if (url.endsWith('/9223372036854775807')) currentRole = null
      return Response.json({ code: 200, data: null })
    }
    return Response.json({ code: 404, message: 'endpoint missing' })
  })
  vi.stubGlobal('fetch', request)
  window.history.pushState({}, '', '/platform/admin-users')
  render(<Providers><AppRoutes /></Providers>)
  return request
}

afterEach(() => {
  focusManager.setFocused(undefined)
  vi.unstubAllGlobals()
})

describe('平台管理员', () => {
  it('管理员直接访问时没有管理入口，也不读取列表', async () => {
    const request = openPage('admin')
    expect(await screen.findByText('没有权限管理平台管理员')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '平台管理员' })).not.toBeInTheDocument()
    expect(request.mock.calls.some(([url]) => String(url).endsWith('/admin-users'))).toBe(false)
  })

  it('所有者可操作管理员，并保留字符串 ID', async () => {
    const request = openPage('owner')
    const user = userEvent.setup()
    expect(await screen.findByRole('link', { name: '平台管理员' })).toBeInTheDocument()
    expect((await screen.findAllByRole('columnheader')).map((header) => header.textContent))
      .toEqual(['用户名', '角色', '状态', '最近登录', '操作'])
    const owner = screen.getByText('qiu', { selector: 'td' }).closest('tr')!
    const enabled = screen.getByText('ops-active').closest('tr')!
    const disabled = screen.getByText('ops-disabled').closest('tr')!
    expect(within(owner).getByRole('cell', { name: '所有者' })).toBeInTheDocument()
    expect(within(enabled).getByRole('cell', { name: '管理员' })).toBeInTheDocument()
    expect(within(owner).queryByRole('button', { name: '停用' })).not.toBeInTheDocument()
    expect(within(disabled).getByRole('button', { name: '恢复' })).toBeInTheDocument()

    await user.click(within(enabled).getByRole('button', { name: '停用' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '停用' }))
    expect(request).toHaveBeenCalledWith('/api/admin/v1/admin-users/2', expect.objectContaining({
      method: 'PATCH', body: '{"status":0}',
    }))
  })

  it('按 UTF-8 字节校验，提交失败会保留弹窗', async () => {
    const request = openPage('owner', true)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '添加管理员' }))
    const dialog = within(await screen.findByRole('dialog', { name: '添加管理员' }))
    await user.type(dialog.getByLabelText('用户名'), 'ops-active')
    const password = dialog.getByLabelText('初始密码')
    await user.type(password, '密'.repeat(25))
    await user.click(dialog.getByRole('button', { name: '添加' }))
    expect(await dialog.findByText('密码最长 72 字节')).toBeInTheDocument()
    expect(request.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
    await user.clear(password)
    await user.type(password, '密'.repeat(24))
    await user.click(dialog.getByRole('button', { name: '添加' }))
    expect(await dialog.findByText('管理员账号已存在')).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith('/api/admin/v1/admin-users', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ username: 'ops-active', password: '密'.repeat(24) }),
    }))
  })

  it('重置本人密码后重新登录，管理员看不到所有者的列表数据', async () => {
    const request = openPage('owner')
    const user = userEvent.setup()
    const owner = (await screen.findByText('qiu', { selector: 'td' })).closest('tr')!
    await user.click(within(owner).getByRole('button', { name: '重置密码' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('新密码'), 'owner-new-password')
    await user.click(dialog.getByRole('button', { name: '重置' }))

    expect(await screen.findByRole('heading', { name: '管理员登录' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
    expect(request).toHaveBeenCalledWith('/api/admin/v1/admin-users/9223372036854775807', expect.objectContaining({
      method: 'PATCH', body: '{"password":"owner-new-password"}',
    }))
    await user.type(screen.getByLabelText('用户名'), 'ops-active')
    await user.type(screen.getByLabelText('密码'), 'child-password')
    await user.click(screen.getByRole('button', { name: '登录' }))
    expect(await screen.findByRole('button', { name: /服务商状态/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '平台管理员' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: '平台管理员列表' })).not.toBeInTheDocument()
  })

  it.each(['列表刷新', '写操作'])('%s 被拒绝后移除旧账号列表和管理按钮', async (operation) => {
    let switched = false
    openPage('owner', false, () => switched)
    const user = userEvent.setup()
    expect(await screen.findByRole('table', { name: '平台管理员列表' })).toBeInTheDocument()
    switched = true
    if (operation === '列表刷新') {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    } else {
      await user.click(screen.getByRole('button', { name: '停用' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '停用' }))
    }
    expect(await screen.findByText('没有权限管理平台管理员')).toBeInTheDocument()
    expect(document.querySelector('table[aria-label="平台管理员列表"]')).toBeNull()
    expect(screen.queryByRole('button', { name: '添加管理员' })).not.toBeInTheDocument()
  })
})
