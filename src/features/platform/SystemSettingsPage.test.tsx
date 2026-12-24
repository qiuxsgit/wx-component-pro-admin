import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { Providers } from '@/app/Providers'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('编辑单项配置时保留失败输入，能以 0 和空备注保存', async () => {
  const user = userEvent.setup()
  const initial = { key: 'tenant_quota_default', value: '1', remark: '原备注', secret: false, configured: true }
  let stored = initial
  const update = vi.fn<(body: string) => Response>()
    .mockReturnValueOnce(Response.json({ code: 400, message: '保存暂时不可用' }))
    .mockImplementation((body) => {
      stored = { ...initial, ...JSON.parse(body) }
      return Response.json({ code: 200, data: stored })
    })
  const secret = { key: 'gfs_app_secret', remark: '用于上传', secret: true, configured: true }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/platform/system-settings/tenant_quota_default')) return update(String(init?.body))
    if (path.endsWith('/platform/system-settings/gfs_app_secret')) {
      expect(JSON.parse(String(init?.body))).toEqual({ remark: '新备注' })
      return Response.json({ code: 200, data: { ...secret, remark: '新备注' } })
    }
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : path.endsWith('/authorizers') ? { items: [] }
      : { items: [stored, secret, ...['user_auth_public_origins', 'oa_auth_origin', 'platform_base_url', 'toapis_callback_url', 'console_origin', 'oa_console_origin', 'user_auth_redirect_hosts', 'project_mcp_origin'].map(key => ({
          key, value: '', remark: '', configured: false, secret: false,
        }))] }
    return Response.json({ code: 200, data })
  }))

  window.history.pushState({}, '', '/platform/settings')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: '编辑默认租户额度' }))
  expect(screen.queryByText(/ToAPIs 回调地址|toapis_callback_url/)).not.toBeInTheDocument()
  for (const label of ['官网来源', '公众号网页授权地址', '微信工作台地址', '公众号工作台地址', '授权回跳主机', '个人 MCP 来源']) expect(screen.getByText(label)).toBeInTheDocument()
  const dialog = within(screen.getByRole('dialog'))
  const value = dialog.getByLabelText('配置值')
  const remark = dialog.getByLabelText('备注')
  expect(value).toHaveValue(1)
  expect(remark).toHaveValue('原备注')
  await user.clear(value)
  await user.type(value, '0')
  await user.clear(remark)
  await user.click(dialog.getByRole('button', { name: '保存' }))

  expect(await dialog.findByText('保存暂时不可用')).toBeInTheDocument()
  expect(value).toHaveValue(0)
  expect(remark).toHaveValue('')
  await user.click(dialog.getByRole('button', { name: '保存' }))

  expect(await screen.findByText('已保存默认租户额度')).toBeInTheDocument()
  expect(update).toHaveBeenLastCalledWith('{"value":"0","remark":""}')
  expect(screen.getByRole('cell', { name: '0' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: '编辑GFS 应用密钥' }))
  const secretDialog = within(screen.getByRole('dialog'))
  expect(secretDialog.getByLabelText('配置值')).toHaveValue('')
  await user.clear(secretDialog.getByLabelText('备注'))
  await user.type(secretDialog.getByLabelText('备注'), '新备注')
  await user.click(secretDialog.getByRole('button', { name: '保存' }))
  expect(await screen.findByText('已保存GFS 应用密钥')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '编辑平台对外访问地址' }))
  expect(within(screen.getByRole('dialog')).getByLabelText('配置值')).toHaveAccessibleDescription(/管理端 MCP/)
})

it('微信回调根地址修改后预览两个 URL，并保存规范化后的地址', async () => {
  const user = userEvent.setup()
  const item = { key: 'wechat_callback_origin', value: 'https://wx.example.com', remark: '', configured: true, secret: false }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/platform/system-settings/wechat_callback_origin')) {
      item.value = JSON.parse(String(init?.body)).value
      return Response.json({ code: 200, data: item })
    }
    const data = path.endsWith('/setup/status') ? { initialized: true }
      : path.endsWith('/auth/me') ? { username: 'ops', role: 'admin' }
      : { items: [item] }
    return Response.json({ code: 200, data })
  }))
  window.history.pushState({}, '', '/platform/settings')
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('button', { name: '编辑微信回调根地址' }))
  const dialog = within(screen.getByRole('dialog'))
  const input = dialog.getByLabelText('配置值')
  expect(input).toHaveValue('https://wx.example.com')
  await user.clear(input)
  await user.type(input, 'https://events.example.com/')
  expect(dialog.getByText('https://events.example.com/wx/isv/callback')).toBeInTheDocument()
  expect(dialog.getByText('https://events.example.com/wx/isv/app/$APPID$/callback')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '保存' }))
  expect(await screen.findByText('已保存微信回调根地址')).toBeInTheDocument()
  expect(item.value).toBe('https://events.example.com')
})
