import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { TenantMaterials } from './TenantMaterials'

const item = { id: '9007199254740995', category: 'file', state: 'active', purpose: 'license', name: '证明.png', updated_at: '2026-12-23T02:00:00Z' }
const base = '/api/admin/v1/tenants/7/filing-materials'
afterEach(() => { vi.unstubAllGlobals() })
function open() {
  const request = vi.fn(async (url: string, _init: RequestInit) => {
    const data = url === base + '/' + item.id ? { ...item, url: 'https://storage.test/preview' }
      : url === base + '/upload-token' ? { provider: 'gfs', url: 'https://storage.test', fields: {}, ticket: 'ticket' }
      : url === base + '/upload-confirm' ? item : { items: [item], total: 21, delete: true }
    return url === 'https://storage.test' ? new Response('{"code":0,"data":{"val":9007199254740997}}') : Response.json({ code: 200, data })
  })
  vi.stubGlobal('fetch', request)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><TenantMaterials tid="7" accounts={[]} /></MemoryRouter></QueryClientProvider>)
  return { request, user: userEvent.setup() }
}
it('平台管理员永远不能删除资料，原件直读，分页连续编号', async () => {
  const { user } = open()
  const view = await screen.findByText('查看')
  expect(screen.queryByRole('button', { name: '删除资料' })).toBeNull()
  expect(screen.queryByRole('button', { name: /删除|重试清理/ })).toBeNull()
  await user.click(view)
  expect(await screen.findByAltText('证明.png')).toHaveAttribute('src', 'https://storage.test/preview')
  expect(screen.queryByRole('button', { name: '删除资料' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '关闭' }))
  await waitFor(() => expect(view).toHaveFocus())
  await user.click(screen.getByText('下一页'))
  expect(await screen.findByRole('cell', { name: '21' })).toBeVisible()
})
it('独立上传保留 GFS 大整数文件标识，不关联其他申请', async () => {
  const { user, request } = open()
  await user.click(await screen.findByText('上传材料'))
  await user.upload(screen.getByLabelText('主体证照（营业执照等）'), new File(['png'], 'x.png', { type: 'image/png' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const confirm = request.mock.calls.find(([url]) => url === base + '/upload-confirm')!
  expect(JSON.parse(String(confirm[1].body))).toEqual({ ticket: 'ticket', slot: 'license', key: '9007199254740997' })
})
