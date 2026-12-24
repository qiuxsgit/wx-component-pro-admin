import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { FileStoragePage } from './FileStoragePage'

afterEach(() => vi.unstubAllGlobals())

const saved = { provider: 'gfs', configured: true, url: 'https://gfs.example.org', app_id: 'current' }
it('存储来源变化需输入密钥和二次确认，提交后不回显密钥', async () => {
  const user = userEvent.setup()
  const writes: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'PUT') writes.push(JSON.parse(String(init.body)))
    return Response.json({ code: 200, data: { ...saved, app_id: writes.length ? 'new' : 'current' } })
  }))
  render(<Providers><FileStoragePage /></Providers>)
  const id = await screen.findByLabelText('App ID')
  const secret = screen.getByLabelText('App Secret')
  expect(secret).toHaveValue('')
  await user.clear(id)
  await user.type(id, 'new')
  expect(secret).toBeRequired()
  await user.type(secret, 'fixture')
  await user.click(screen.getByRole('button', { name: '保存配置' }))
  expect(writes).toHaveLength(0)
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '确认切换' }))
  expect(await screen.findByText('配置已保存')).toBeVisible()
  expect(writes).toMatchObject([{ app_id: 'new', secret: 'fixture' }])
  expect(screen.getByLabelText('App Secret')).toHaveValue('')
  await user.click(screen.getByLabelText('阿里云 OSS'))
  expect(screen.getByLabelText('Bucket')).toBeRequired()
  expect(screen.getByText(/从未开启版本控制/)).toBeVisible()
  expect(screen.queryByLabelText('App Secret')).toBeNull()
})

it('测试连接使用未保存的配置直传并预览，不覆盖当前配置', async () => {
  const user = userEvent.setup()
  const forms: { config: object; request?: object; receipt?: object }[] = []
  const url = 'https://gfs.example.org/v1/upload'
  const preview = 'https://gfs.example.org/v2/read/example'
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.method).not.toBe('PUT')
    if (String(input) === url) {
      expect(init?.credentials).toBe('omit')
      return new Response('{"code":0,"data":{"val":9007199254740993}}')
    }
    if (String(input).endsWith('/test')) {
      forms.push(JSON.parse(String(init?.body)))
      return Response.json({ code: 200, data: forms.length === 1
        ? { provider: 'gfs', url, fields: { policy: 'fixture' }, ticket: 'one' }
        : { url: preview, internal: null } })
    }
    return Response.json({ code: 200, data: saved })
  })
  vi.stubGlobal('fetch', fetch)
  render(<Providers><FileStoragePage /></Providers>)
  await user.type(await screen.findByLabelText('App Secret'), 'new-secret')
  await user.upload(screen.getByLabelText('测试图片'), new File(['abc'], 'test.png', { type: 'image/png' }))
  await user.click(screen.getByRole('button', { name: '测试连接' }))
  const img = await screen.findByAltText('测试图片预览')
  expect(img).toHaveAttribute('src', preview)
  expect(forms).toMatchObject([
    { config: { secret: 'new-secret' }, request: { name: 'test.png', size: 3, content_type: 'image/png' } },
    { config: { secret: 'new-secret' }, receipt: { ticket: 'one', key: '9007199254740993' } },
  ])
  expect(screen.queryByText('公网预览成功')).toBeNull()
  fireEvent.error(img)
  expect(screen.getByText(/公网预览失败/)).toBeVisible()
  expect(screen.getByText(/服务商内网读取未验证/)).toBeVisible()
  await user.type(screen.getByLabelText('App ID'), 'changed')
  expect(screen.queryByAltText('测试图片预览')).toBeNull()
})

it('OSS 内网确认失败保留浏览器上传成功的结果', async () => {
  const user = userEvent.setup()
  const url = 'https://files.example.org'
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === url) return new Response(null, { status: 204 })
    if (String(input).endsWith('/test')) {
      if (JSON.parse(String(init?.body)).receipt) return Response.json({ code: 503, message: '对象不可用' })
      return Response.json({ code: 200, data: { provider: 'oss', url, ticket: 'one', fields: { key: 'test.png' } } })
    }
    return Response.json({ code: 200, data: {
      configured: true, provider: 'oss', region: 'cn-hangzhou', bucket: 'wxcp', access_key_id: 'test', internal: true,
    } })
  }))
  render(<Providers><FileStoragePage /></Providers>)
  await user.upload(await screen.findByLabelText('测试图片'), new File(['abc'], 'test.png', { type: 'image/png' }))
  await user.click(screen.getByRole('button', { name: '测试连接' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/客户端直传成功.*对象不可用.*内网/)
})
