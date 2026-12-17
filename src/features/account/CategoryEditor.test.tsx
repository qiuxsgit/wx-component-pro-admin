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
  const group = await dialog.findByRole('button', { name: '工具', expanded: false })
  expect(dialog.queryByRole('radio')).toBeNull()
  await user.click(group)
  expect(dialog.queryByRole('radio', { name: '查询' })).toBeNull()
  const submit = dialog.getByRole('button', { name: action === '更换类目' ? '提交新类目' : '提交审核' })
  expect(submit).toBeDisabled()
  if (action === '更换类目') expect(dialog.getByText(/原类目会保留/)).toBeVisible()
  await user.click(dialog.getByRole('radio', { name: '记账' }))
  expect(dialog.getByText('工具 / 记账')).toBeVisible()
  await user.click(submit)
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
  expect(post.mock.calls[0][0]).toMatch(/categories\/add$/)
  expect(JSON.parse(post.mock.calls[0][1])).toEqual({ first: 1, second: 3, certificates: [] })
  await screen.findByText(/本周期剩余添加次数 0/)
  expect(screen.getByRole('button', { name: '添加类目' })).toBeDisabled()
})

it('搜索自动展开匹配的分组，清空后收起，切换类目时更新资质要求', async () => {
  const options = [
    { first: 1, first_name: '教育服务', second: 2, second_name: '出国留学', groups: [], sensitive: true },
    { first: 2, first_name: '物流服务', second: 3, second_name: '查件', groups: [] },
    { first: 1, first_name: '教育服务', second: 3, second_name: '在线课程', groups: [] },
  ]
  vi.stubGlobal('fetch', async (url: string) => Response.json({ code: 200, data: url.endsWith('/options')
    ? options : { limit: 5, quota: 5, category_limit: 5, categories: [] } }))
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><CategoryEditor appid="wx1" /></QueryClientProvider>)
  await user.click(await screen.findByRole('button', { name: '添加类目' }))
  const dialog = within(screen.getByRole('dialog'))
  const search = await dialog.findByRole('searchbox')
  await user.type(search, '课程')
  expect(dialog.getByRole('button', { name: '教育服务', expanded: true })).toBeVisible()
  expect(dialog.queryByText('物流服务')).toBeNull()
  expect(dialog.queryByText('出国留学')).toBeNull()
  expect(dialog.getByRole('radio', { name: '在线课程' })).toBeVisible()
  await user.type(search, '不存在')
  expect(dialog.getByText('没有可添加的匹配类目')).toBeVisible()
  await user.clear(search)
  expect(dialog.queryByRole('radio')).toBeNull()
  await user.type(search, '教育')
  await user.click(dialog.getByRole('radio', { name: '出国留学' }))
  await user.type(dialog.getByLabelText('资质名称'), '许可证')
  await user.click(dialog.getByRole('radio', { name: '在线课程' }))
  expect(dialog.getByText('该类目无需提交资质。')).toBeVisible()
  await user.click(dialog.getByRole('radio', { name: '出国留学' }))
  expect(dialog.getByLabelText('资质名称')).toHaveValue('')
})
