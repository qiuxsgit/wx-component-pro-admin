import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { CategoryEditor } from './CategoryEditor'

afterEach(() => { vi.unstubAllGlobals() })

it('审核中禁止删除，驳回可上传资质后重提', async () => {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = () => 'blob:preview'
    static revokeObjectURL = vi.fn()
  })
  const row = { first: 1, second: 2, first_name: '教育', second_name: '在线教育' }
  const post = vi.fn()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') post(url, init.body)
    const data = url.endsWith('/file') ? { media_id: 'temp' } : url.endsWith('/options')
      ? [{ ...row, sensitive: true, groups: [[{ name: '许可证' }]] }]
      : { limit: 5, quota: 2, category_limit: 5, categories: [
        { ...row, audit_status: 2, audit_reason: '材料不清晰' },
        { ...row, second: 3, second_name: '留学', audit_status: 1 },
      ] }
    return Response.json({ code: 200, data })
  })
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><CategoryEditor appid="wx1" /></QueryClientProvider>)
  expect(await screen.findByText('材料不清晰')).toBeVisible()
  expect(screen.getAllByRole('button', { name: '删除' })).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: '补充资质' }))
  const dialog = within(screen.getByRole('dialog'))
  const input = await dialog.findByLabelText('许可证')
  expect(input).not.toBeVisible()
  const drop = dialog.getByRole('button', { name: '上传许可证' })
  const submit = dialog.getByRole('button', { name: '提交审核' })
  const image = new File(['x'], 'x.jpg', { type: 'image/jpeg' })
  fireEvent.drop(drop, { dataTransfer: { files: [new File(['abc'], 'x.pdf', { type: 'application/pdf' })] } })
  expect(dialog.getByText(/请选择 JPG/)).toBeVisible()
  expect(submit).toBeDisabled()
  fireEvent.drop(drop, { dataTransfer: { files: [image] } })
  expect(dialog.getByText('x.jpg')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: '移除许可证' }))
  expect(submit).toBeDisabled()
  await user.upload(input, image)
  expect(dialog.getByRole('button', { name: '更换许可证' })).toBeEnabled()
  expect(post).not.toHaveBeenCalled()
  await user.click(dialog.getByRole('button', { name: '提交审核' }))
  await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
  expect(post.mock.calls[1][0]).toMatch(/categories\/modify$/)
  expect(JSON.parse(post.mock.calls[1][1])).toEqual({ first: 1, second: 2, certificates: [{ key: '许可证', value: 'temp' }] })
})

it.each(['添加类目', '更换类目'])('%s只添加新项，排除已设置项，保存后展示更新的次数', async action => {
  const set = { first: 1, second: 2, first_name: '工具', second_name: '查询', audit_status: 3 }
  const available = { first: 1, second: 3, first_name: '工具', second_name: '记账', groups: [] }
  const post = vi.fn()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') post(url, init.body)
    const data = url.endsWith('/options') ? [set, available]
      : { limit: 5, quota: post.mock.calls.length ? 0 : 1, category_limit: 5, categories: [set] }
    return Response.json({ code: 200, data })
  })
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><CategoryEditor appid="wx1" /></QueryClientProvider>)
  await screen.findByText('工具 / 查询')
  await user.click(screen.getByRole('button', { name: action }))
  const dialog = within(screen.getByRole('dialog'))
  await user.type(await dialog.findByRole('searchbox'), '记账')
  expect(dialog.queryByText('工具 / 查询')).toBeNull()
  if (action === '更换类目') expect(dialog.getByText(/原类目会保留/)).toBeVisible()
  await user.selectOptions(dialog.getByLabelText('服务类目'), '工具 / 记账')
  await user.click(dialog.getByRole('button', { name: action === '更换类目' ? '提交新类目' : '提交审核' }))
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
  expect(post.mock.calls[0][0]).toMatch(/categories\/add$/)
  expect(JSON.parse(post.mock.calls[0][1])).toEqual({ first: 1, second: 3, certificates: [] })
  await screen.findByText(/本周期剩余添加次数 0/)
  expect(screen.getByRole('button', { name: '添加类目' })).toBeDisabled()
})
