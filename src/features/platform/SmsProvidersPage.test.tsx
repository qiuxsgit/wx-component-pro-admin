import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'

const aliyun = {
  provider: 'aliyun',
  enabled: true,
  access_key_id_configured: true,
  access_key_secret_configured: true,
  sign_name: '业务通知',
  template_code: 'SMS_123',
}

function renderSettings(providers = [aliyun], putResult: () => unknown = () => ({ code: 200, data: null })) {
  const put = vi.fn()
  const reply = (body: unknown) => new Response(JSON.stringify(body))
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    switch (String(input)) {
      case '/api/admin/v1/setup/status':
        return reply({ code: 200, data: { initialized: true } })
      case '/api/admin/v1/auth/me':
        return reply({ code: 200, data: { username: 'ops' } })
      case '/api/admin/v1/authorizers':
        return reply({ code: 200, data: { items: [] } })
      case '/api/admin/v1/platform/sms-providers':
        if (init?.method === 'PUT') {
          put(JSON.parse(String(init.body)))
          return reply(putResult())
        }
        return reply({ code: 200, data: { providers } })
      default:
        return reply({ code: 404 })
    }
  })

  window.history.pushState({}, '', '/platform')
  render(<Providers><AppRoutes /></Providers>)
  return put
}

afterEach(() => vi.unstubAllGlobals())

it('从平台导航保存新 Secret，省略沿用的 ID 并清空本地凭据', async () => {
  const user = userEvent.setup()
  const put = renderSettings()

  await user.click(await screen.findByRole('button', { name: '平台设置' }))
  await user.click(screen.getByRole('link', { name: '短信供应商' }))
  expect(await screen.findByRole('heading', { name: '短信供应商' })).toBeInTheDocument()
  const id = await screen.findByLabelText('AccessKey ID')
  const secret = screen.getByLabelText('AccessKey Secret')

  expect(id).toHaveValue('')
  expect(secret).toHaveAttribute('type', 'password')
  expect(secret).toHaveValue('')
  expect(screen.getByText('AccessKey ID 已配置')).toBeInTheDocument()
  expect(screen.getByText('AccessKey Secret 已配置')).toBeInTheDocument()
  await user.type(secret, 'new-example-secret')
  await user.click(screen.getByRole('button', { name: '保存设置' }))

  expect(await screen.findByText('短信供应商设置已保存')).toBeInTheDocument()
  expect(put).toHaveBeenCalledExactlyOnceWith({
    providers: [{
      provider: 'aliyun',
      enabled: true,
      access_key_secret: 'new-example-secret',
      sign_name: '业务通知',
      template_code: 'SMS_123',
    }],
  })
  expect(screen.getByLabelText('AccessKey Secret')).toHaveValue('')
})

it('按编辑后的轮换顺序提交，并保留失败信息供重试', async () => {
  const user = userEvent.setup()
  const put = renderSettings([aliyun, { ...aliyun, provider: 'another' }], () => ({
    code: 500,
    message: '写入失败，请重试',
  }))

  await user.click(await screen.findByRole('button', { name: '平台设置' }))
  await user.click(screen.getByRole('link', { name: '短信供应商' }))
  const provider = await screen.findByRole('group', { name: 'another' })
  await user.click(within(provider).getByRole('button', { name: '上移' }))
  await user.click(screen.getByRole('button', { name: '保存设置' }))

  expect(await screen.findByText('写入失败，请重试')).toBeInTheDocument()
  expect(put.mock.calls[0]?.[0].providers.map((item: { provider: string }) => item.provider))
    .toEqual(['another', 'aliyun'])
  expect(screen.getByRole('button', { name: '保存设置' })).toBeEnabled()
})
