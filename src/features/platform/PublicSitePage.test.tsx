import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'

import { PublicSitePage } from './PublicSitePage'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each([
  { code: 400, message: '保存暂时不可用', uploads: 1, fileID: '9007199254740993' },
  { code: 409, message: '图标上传凭证已失效，请重新上传', uploads: 2, fileID: '9007199254740995' },
])('官网保存失败 $code 后保留候选图标并允许重试', async ({ code, message, uploads, fileID }) => {
  const user = userEvent.setup()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:icon-preview')
    static revokeObjectURL = vi.fn()
  })
  const stored = { console_url: '', platform_name: '测试平台', icon_url: null, icon_file_id: '' }
  const uploaded = { ...stored, icon_url: 'https://gfs.example.com/brand.png', icon_file_id: fileID }
  const update = vi.fn<(body: string) => Response>()
    .mockReturnValueOnce(Response.json({ code, message }))
    .mockReturnValueOnce(Response.json({ code: 200, data: uploaded }))
  const direct = vi.fn()
    .mockImplementationOnce(() => new Response('{"code":0,"data":{"val":9007199254740993}}'))
    .mockImplementationOnce(() => new Response('{"code":0,"data":{"val":9007199254740995}}'))
  const policy = {
    provider: 'gfs', url: 'https://gfs.example.com/v1/upload',
    fields: { appId: 'wxcp', policy: 'policy', signature: 'signed', timestamp: 1, nonce: 'nonce' },
  }
  let issued = 0
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.includes('/upload-confirm')) {
      const { key } = JSON.parse(String(init?.body))
      return Response.json({ code: 200, data: { file_id: key } })
    }
    if (path.includes('/upload-token')) {
      issued += 1
      return Response.json({ code: 200, data: { ...policy, ticket: `upload-ticket-${issued}` } })
    }
    if (path.endsWith('/v1/upload')) return direct()
    if (init?.method === 'PUT') return update(String(init.body))
    const data = update.mock.calls.length > 1 ? uploaded : stored
    return Response.json({ code: 200, data })
  }))

  render(<Providers><PublicSitePage /></Providers>)
  const file = new File(['png'], 'brand.png', { type: 'image/png' })
  await user.upload(await screen.findByLabelText('选择 PNG 图标'), file)
  await user.click(screen.getByRole('button', { name: '保存官网设置' }))

  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(direct).toHaveBeenCalledTimes(1)
  expect(screen.getByAltText('平台图标')).toHaveAttribute('src', 'blob:icon-preview')
  const preview = within(screen.getByRole('region', { name: '公开站预览' }))
  expect(preview.getByRole('img', { name: '官网图标' })).not.toHaveAttribute('src', uploaded.icon_url)
  await user.click(screen.getByRole('button', { name: '保存官网设置' }))

  expect(await screen.findByText('已保存')).toBeInTheDocument()
  expect(update).toHaveBeenLastCalledWith(JSON.stringify({ icon_file_id: fileID, icon_upload_ticket: `upload-ticket-${uploads}` }))
  expect(issued).toBe(uploads)
  expect(direct).toHaveBeenCalledTimes(uploads)
})

it('同时保存平台图标和公众号二维码，清除二维码时保留其他字段', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = (file: File) => 'blob:' + file.name
    static revokeObjectURL = vi.fn()
  })
  let settings = { platform_name: '', console_url: '', icon_file_id: '', icon_url: null, wechat_qrcode_file_id: '', wechat_name: '', wechat_guide: '' }
  const updates: unknown[] = []
  const requests: string[] = []
  let count = 0
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.includes('/upload-confirm')) {
      const { key } = JSON.parse(String(init?.body))
      return Response.json({ code: 200, data: { file_id: key } })
    }
    if (path.includes('/upload-token')) {
      requests.push(path)
      return Response.json({ code: 200, data: {
        provider: 'gfs', url: 'https://gfs.example.com/v1/upload', ticket: 'ticket-' + requests.length,
        fields: { appId: 'app', policy: 'policy', signature: 'signed', timestamp: 1, nonce: 'nonce' },
      } })
    }
    if (path.endsWith('/v1/upload')) return new Response('{"code":0,"data":{"val":900719925474099' + (++count) + '}}')
    if (init?.method === 'PUT') {
      const update = JSON.parse(String(init.body))
      updates.push(update)
      settings = { ...settings, ...update }
    }
    return Response.json({ code: 200, data: settings })
  }))
  render(<Providers><PublicSitePage /></Providers>)
  expect(await screen.findByLabelText('微信工作台地址')).toHaveAccessibleDescription(/个人 MCP/)
  await user.type(await screen.findByLabelText('公众号名称'), '示例')
  await user.type(screen.getByLabelText('关注引导语'), '欢迎关注')
  await user.upload(screen.getByLabelText('选择 PNG 图标'), new File(['icon'], 'icon.png', { type: 'image/png' }))
  await user.upload(screen.getByLabelText('选择公众号二维码'), new File(['qr'], 'qr.jpg', { type: 'image/jpeg' }))
  expect(screen.getByAltText('公众号二维码')).toHaveAttribute('src', 'blob:qr.jpg')
  await user.click(screen.getByRole('button', { name: '保存官网设置' }))
  expect(await screen.findByText('已保存')).toBeInTheDocument()
  expect(requests[1]).toContain('purpose=wechat_qrcode')
  expect(updates[0]).toEqual({
    icon_file_id: '9007199254740991', icon_upload_ticket: 'ticket-1',
    wechat_name: '示例', wechat_guide: '欢迎关注', wechat_qrcode_file_id: '9007199254740992', wechat_qrcode_upload_ticket: 'ticket-2',
  })
  await user.click(screen.getByRole('button', { name: '清除二维码' }))
  await user.click(screen.getByRole('button', { name: '保存官网设置' }))
  expect(await screen.findByText('已保存')).toBeInTheDocument()
  expect(updates[1]).toEqual({ wechat_qrcode_file_id: '' })
})
