import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { AccountProfilePage } from './AccountProfilePage'

const info = {
  nickname: '测试应用', principal_name: '测试主体', principal_type: 0, can_check_name: true,
  signature_info: { signature: '原始简介', modify_used_count: 1, modify_quota: 5 },
  nickname_info: { modify_quota: 3 }, wx_verify_info: { annual_review: false },
}

function renderPage(profile: unknown = info, search: unknown = { searchable: true }, post: unknown = null, type = 2) {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:mock' }
    static revokeObjectURL() {}
  })
  const writes: unknown[] = []
  const paths: string[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = url.replace(/.*authorizers\/wx\d+/, '')
    paths.push(path)
    const response = init.method === 'POST' ? post : !path ? { auth_status: 1, account_type: type, nick_name: '测试应用', alias: 'shop', user_name: 'gh_shop', verify_type: 0 }
      : path === '/basic-info/search' ? search : profile
    const data = typeof response === 'function' ? response() : response
    if (init.method === 'POST') writes.push([path, init.body instanceof FormData ? init.body : JSON.parse(String(init.body))])
    return Response.json(typeof data === 'string' ? { code: 400, message: data } : { code: 200, data })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{
    path: '/:appid', element: <Outlet context={type} />,
    children: [{ path: 'basic-info', element: <AccountProfilePage /> }],
  }], { initialEntries: ['/wx123/basic-info'] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, paths, writes, user: userEvent.setup() }
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('资料读取失败仍可独立确认搜索操作，取消不写入', async () => {
  const { user, writes } = renderPage('无资料权限')
  expect(await screen.findByText('无资料权限')).toBeVisible()
  await user.click(await screen.findByText('关闭微信搜索'))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('wx123')).toBeVisible()
  await user.click(dialog.getByText('取消'))
  expect(writes).toEqual([])
  await user.click(screen.getByText('关闭微信搜索'))
  await user.click(screen.getByText('确认关闭'))
  expect(writes).toEqual([['/basic-info/search', { searchable: false }]])
})

it('搜索失败不遮挡资料，只展示可计算额度，缺权限说明原因', async () => {
  renderPage({ ...info, can_check_name: false }, '搜索失败')
  expect(await screen.findByText('搜索失败')).toBeVisible()
  expect(await screen.findByText('本月剩余 4 次')).toBeVisible()
  expect(screen.queryByText(/本年剩余/)).toBeNull()
  expect(screen.getByText('无需年审')).toBeVisible()
  expect(screen.getByText('个人')).toBeVisible()
  expect(screen.getByText(/权限集 31/)).toBeVisible()
  expect(screen.queryByRole('button', { name: '检测名称' })).toBeNull()
})

it('简介阻止重复和不足四个汉字，提交时去空格，失败保留输入', async () => {
  const { user, writes } = renderPage(info, undefined, '微信拒绝修改')
  await user.click(await screen.findByText('修改简介'))
  const input = screen.getByRole('textbox')
  const save = screen.getByText('保存简介')
  expect(save).toBeDisabled()
  await user.clear(input)
  await user.type(input, ' 三个字abc')
  expect(save).toBeDisabled()
  await user.type(input, '好 ')
  await user.click(save)
  expect(await screen.findByText('微信拒绝修改')).toBeVisible()
  expect(input).toHaveValue(' 三个字abc好 ')
  expect(writes).toEqual([['/basic-info/signature', { signature: '三个字abc好' }]])
})

it('名称检测只发送候选名，修改后清除过期结果', async () => {
  const { user, writes } = renderPage(info, undefined, { hit_condition: true, wording: '需补充证明' })
  await user.click(await screen.findByText('修改名称'))
  const input = screen.getByRole('textbox')
  await user.type(input, '新应用')
  await user.click(screen.getByText('检测名称'))
  expect(await screen.findByText('需补充证明')).toBeVisible()
  expect(writes).toEqual([['/basic-info/check-name', { nick_name: '新应用' }]])
  await user.type(input, '二')
  expect(screen.queryByText('需补充证明')).toBeNull()
})

it.each([[0, 'id_card', '身份证照片'], [1, 'license', '营业执照']])('主体 %s 改名可返回，不依赖检测权限', async (type, field, label) => {
  const { user, writes } = renderPage({ ...info, principal_type: type, can_check_name: false }, undefined, { pending: true })
  await user.click(await screen.findByText('修改名称'))
  expect(screen.getByText(/仅通过 API 注册的小程序可修改名称/)).toBeVisible()
  expect(screen.getByText('选择' + label)).toBeVisible()
  expect(screen.getByText('选择补充材料 1')).toBeVisible()
  await user.type(screen.getByRole('textbox'), '新应用')
  await user.upload(screen.getByLabelText(String(label)), new File(['doc'], 'proof.jpg', { type: 'image/jpeg' }))
  await user.click(screen.getByText('下一步'))
  expect(writes).toEqual([])
  await user.click(screen.getByText('返回修改'))
  expect(screen.getByRole('textbox')).toHaveValue('新应用')
  await user.click(screen.getByText('下一步'))
  await user.click(screen.getByText('确认提交'))
  expect(await screen.findByText(/已提交微信审核/)).toBeVisible()
  expect(writes).toHaveLength(1)
  const [path, form] = writes[0] as [string, FormData]
  expect(path).toBe('/basic-info/name')
  expect(form.get('nick_name')).toBe('新应用')
  expect((form.get(String(field)) as File).name).toBe('proof.jpg')
})

it('微信审核中禁止重复申请，已耗尽额度不能再改头像', async () => {
  renderPage({ ...info, audit: { nickname: '新应用', audit_stat: 1 }, head_image_info: {
    head_image_url: 'avatar.jpg', modify_used_count: 5, modify_quota: 5,
  } })
  expect(await screen.findByText(/新应用.*审核中/)).toBeVisible()
  expect(screen.getByText('修改名称')).toBeDisabled()
  expect(screen.getByText('修改头像')).toBeDisabled()
})

it.each([1, 2])('账号类型 %s 的头像只在确认后提交本地裁剪的正方形 PNG', async type => {
  const { user, writes } = renderPage(info, undefined, null, type)
  const drawImage = vi.fn()
  vi.stubGlobal('Image', class {
    naturalWidth = 1000
    naturalHeight = 800
    onload?: () => void
    set src(_value: string) { queueMicrotask(() => this.onload?.()) }
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => cb(new Blob(['result'], { type: 'image/png' })))
  await user.click(await screen.findByText('设置头像'))
  await user.upload(screen.getByLabelText('头像'), new File(['raw'], 'original.jpg', { type: 'image/jpeg' }))
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 100, 0, 800, 800, 0, 0, 640, 640)
  expect(writes).toEqual([])
  await user.click(screen.getByText('保存头像'))
  expect(await screen.findByText('头像已提交。')).toBeVisible()
  const [path, form] = writes[0] as [string, FormData]
  expect(path).toBe(type === 1 ? '/oa/basic-info/avatar' : '/basic-info/avatar')
  expect((form.get('file') as File).name).toBe('avatar.png')
})

it('简介保存后资料刷新失败时隐藏旧资料，重试读回新简介', async () => {
  const reads = vi.fn().mockReturnValueOnce(info).mockReturnValueOnce('资料刷新失败')
    .mockReturnValue({ ...info, signature_info: { signature: '修改后简介' } })
  const { user } = renderPage(reads)
  await user.click(await screen.findByText('修改简介'))
  await user.clear(screen.getByRole('textbox'))
  await user.type(screen.getByRole('textbox'), '修改后简介')
  await user.click(screen.getByText('保存简介'))
  expect(await screen.findByText('资料刷新失败')).toBeVisible()
  expect(screen.queryByText('修改简介')).toBeNull()
  expect(screen.queryByText('原始简介')).toBeNull()
  expect(screen.getByText('关闭微信搜索')).toBeEnabled()
  await user.click(screen.getByText('重试'))
  expect(await screen.findByText('修改后简介')).toBeVisible()
})

it('关闭搜索后刷新失败时隐藏旧搜索状态，重试后恢复正确操作', async () => {
  const reads = vi.fn().mockReturnValueOnce({ searchable: true }).mockReturnValueOnce('搜索刷新失败')
    .mockReturnValue({ searchable: false })
  const { user } = renderPage(info, reads)
  await user.click(await screen.findByText('关闭微信搜索'))
  await user.click(screen.getByText('确认关闭'))
  expect(await screen.findByText('搜索刷新失败')).toBeVisible()
  expect(screen.queryByText('关闭微信搜索')).toBeNull()
  expect(screen.getByText('修改简介')).toBeEnabled()
  await user.click(screen.getByText('重试'))
  expect(await screen.findByText('开启微信搜索')).toBeEnabled()
})

it('无法确认审核结果时禁用改名并提示刷新', async () => {
  renderPage({ ...info, audit_error: '查询超时' })
  expect(await screen.findByText(/查询超时.*刷新/)).toBeVisible()
  expect(screen.getByText('修改名称')).toBeDisabled()
  expect(screen.getByText('修改简介')).toBeEnabled()
})

it('未知主体类型不会被当成企业收集证明', async () => {
  renderPage({ ...info, principal_type: 9 })
  expect(await screen.findByText('修改名称')).toBeDisabled()
  expect(screen.getByText(/主体类型，暂时无法/)).toBeVisible()
})

it('公众号仅查询账号资料，显示微信号和认证，名称只读，切号关闭弹窗', async () => {
  const { router, paths, user, writes } = renderPage({ ...info, signature_info: { signature: '简介内容' },
    head_image_info: { head_image_url: 'avatar.jpg', modify_quota: 1, modify_used_count: 1 },
  }, undefined, null, 1)
  expect(await screen.findByText('gh_shop')).toBeVisible()
  expect(screen.getByText('shop')).toBeVisible()
  expect(screen.getByText('微信认证')).toBeVisible()
  expect(screen.getByText('修改头像')).toBeDisabled()
  expect(screen.queryByText(/本月剩余|修改名称|微信搜索|权限集 31/)).toBeNull()
  expect(paths.filter(Boolean)).toEqual(['/oa/basic-info'])
  await user.click(screen.getByText('修改简介'))
  expect(screen.getByText('保存简介')).toBeDisabled()
  await user.click(screen.getByText('取消'))
  await user.click(screen.getByText('修改简介'))
  await act(() => router.navigate('/wx456/basic-info'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(writes).toEqual([])
})

it('公众号简介提交后回读失败只重试读取，原有简介不会冒充已生效', async () => {
  const reads = vi.fn().mockReturnValueOnce(info).mockReturnValueOnce('读取失败')
    .mockReturnValue({ ...info, signature_info: { signature: '已生效简介' } })
  const { user, writes } = renderPage(reads, undefined, null, 1)
  await user.click(await screen.findByText('修改简介'))
  await user.clear(screen.getByRole('textbox'))
  await user.type(screen.getByRole('textbox'), ' 已生效简介 ')
  await user.click(screen.getByText('保存简介'))
  expect(await screen.findByText('读取失败')).toBeVisible()
  expect(screen.getByText(/简介已提交.*刷新/)).toBeVisible()
  expect(screen.queryByText('原始简介')).toBeNull()
  await user.click(screen.getByText('重试'))
  expect(await screen.findByText('已生效简介')).toBeVisible()
  expect(writes).toEqual([['/oa/basic-info/signature', { signature: '已生效简介' }]])
})

it('公众号连续点击只写入一次，失败后允许修改并重新提交', async () => {
  const post = vi.fn().mockReturnValueOnce('微信拒绝修改').mockReturnValue(null)
  const { user, writes } = renderPage(info, undefined, post, 1)
  await user.click(await screen.findByText('修改简介'))
  const input = screen.getByRole('textbox')
  await user.clear(input)
  await user.type(input, '新的服务简介')
  const save = screen.getByText('保存简介')
  await act(async () => { save.click(); save.click() })
  expect(writes).toHaveLength(1)
  expect(await screen.findByText('微信拒绝修改')).toBeVisible()
  expect(input).toHaveValue('新的服务简介')
  await user.type(input, '。')
  await user.click(save)
  expect(await screen.findByText('简介已提交。')).toBeVisible()
  expect(writes).toHaveLength(2)
})

it('微信未返回昵称时，公众号编辑弹窗仍标明账号名称和 AppID', async () => {
  const { user } = renderPage({ ...info, nickname: '' }, undefined, null, 1)
  await user.click(await screen.findByText('修改简介'))
  expect(screen.getByRole('dialog')).toHaveTextContent('测试应用')
  expect(screen.getByRole('dialog')).toHaveTextContent('wx123')
})
