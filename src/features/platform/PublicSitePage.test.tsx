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
    gfsHost: 'https://gfs.example.com',
    policyData: { appId: 'wxcp', policy: 'policy', signature: 'signed', timestamp: 1, nonce: 'nonce' },
  }
  let issued = 0
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.endsWith('/upload-token')) {
      issued += 1
      return Response.json({ code: 200, data: { ...policy, upload_ticket: `upload-ticket-${issued}` } })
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
