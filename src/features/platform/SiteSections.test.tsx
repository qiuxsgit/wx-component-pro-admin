import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import type { SiteCase } from '@/lib/types'

import { PublicSitePage } from './PublicSitePage'

afterEach(() => vi.unstubAllGlobals())

const icpDefault = 'https://beian.miit.gov.cn/'
const policeDefault = 'https://beian.mps.gov.cn/#/query/webSearch'
const sitePath = '/api/admin/v1/platform/public-site'
const casesPath = sitePath + '/cases'
const image = (n: number) => ({ file_id: '900719925474099' + n, url: 'https://files.example.com/' + n })
const sample = {
  id: '9007199254740993', name: '示例应用', label: '测试', description: '功能介绍', published: false,
  screenshots: [image(1), image(2), image(3)], qrcode: image(4),
}
const other = { ...sample, id: '9007199254740995', name: '第二款', published: true }
const file = (name: string, format = 'png') => new File(['picture'], name, { type: 'image/' + format })

function setup({ site = {}, cases = [] as SiteCase[], fail = 0, failUpload = 0 } = {}) {
  const user = userEvent.setup()
  const settings = {
    platform_name: '测试平台', console_url: '', public_url: 'https://site.example.com/',
    icon_file_id: '', wechat_qrcode_file_id: '', ...site,
  }
  const writes: { path: string; body: unknown; method: string }[] = []
  const tokens: string[] = []
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = (value: File) => 'blob:' + value.name
    static revokeObjectURL = vi.fn()
  })
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 32, height: 32, close: vi.fn() })))
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path.includes('/upload-confirm')) {
      const { key } = JSON.parse(String(init?.body))
      return Response.json({ code: 200, data: { file_id: key } })
    }
    if (path.includes('/upload-token')) {
      tokens.push(path)
      return Response.json({ code: 200, data: {
        provider: 'gfs', url: 'https://gfs.example.com/v1/upload', ticket: 'ticket-' + tokens.length,
        fields: { appId: 'app', policy: 'policy', signature: 'signed', timestamp: 1, nonce: 'nonce' },
      } })
    }
    if (path === 'https://gfs.example.com/v1/upload') {
      if (tokens.length === failUpload) return Response.json({ code: 1 })
      return new Response('{"code":0,"data":{"val":900719925474100' + tokens.length + '}}')
    }
    if (init?.method === 'PUT' || init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      writes.push({ path, body, method: init.method })
      if (fail && writes.length === 1) return Response.json({ code: fail, message: '保存没有成功' })
      if (path === sitePath) Object.assign(settings, body)
      if (path.endsWith('/published')) {
        cases = cases.map(item => path === casesPath + '/' + item.id + '/published' ? { ...item, ...body } : item)
      }
      if (path.endsWith('/order')) cases = body.ids.map((id: string) => cases.find(item => item.id === id))
    }
    return Response.json({ code: 200, data: path === casesPath ? { items: cases } : { ...settings, has_cases: cases.some(item => item.published) } })
  }))
  render(<Providers><PublicSitePage /></Providers>)
  const click = async (name: string) => user.click(screen.getByRole('button', { name }))
  const open = async (name: string) => user.click(screen.getByRole('tab', { name }))
  return { user, click, open, writes, tokens }
}

it('旧配置回填两个备案查询地址，改动和恢复独立，取消恢复保存状态', async () => {
  const { open, click, writes } = setup()
  await open('网站备案')
  const icp = await screen.findByLabelText('工信部备案查询链接')
  const police = screen.getByLabelText('公安备案查询链接')
  expect(icp).toHaveValue(icpDefault)
  expect(police).toHaveValue(policeDefault)
  expect(screen.getByRole('link', { name: '查看页脚' })).toHaveAttribute('href', 'https://site.example.com/#foot')
  expect(screen.getByRole('link', { name: '打开公安备案查询链接' })).toHaveAttribute('target', '_blank')
  fireEvent.change(icp, { target: { value: 'https://example.com/icp' } })
  fireEvent.change(police, { target: { value: 'https://example.com/#/query?id=123' } })
  expect(screen.getByText('尚未保存')).toBeVisible()
  await click('恢复工信部备案查询链接默认值')
  expect(icp).toHaveValue(icpDefault)
  expect(police).toHaveValue('https://example.com/#/query?id=123')
  fireEvent.change(police, { target: { value: '' } })
  fireEvent.blur(police)
  expect(police).toHaveValue(policeDefault)
  fireEvent.change(icp, { target: { value: 'javascript:alert()' } })
  expect(screen.queryByRole('link', { name: '打开工信部备案查询链接' })).toBeNull()
  await click('保存备案信息')
  expect(await screen.findByText(/请填写.*ICP 备案号/)).toBeVisible()
  expect(screen.getByText(/请填写完整的 HTTPS/)).toBeVisible()
  await click('取消更改')
  expect(icp).toHaveValue(icpDefault)
  expect(writes).toHaveLength(0)
})

it('保存失败保留跨页签草稿，重试只提交变动的备案字段', async () => {
  const { open, click, writes } = setup({ site: { icp_url: 'https://example.com/query' }, fail: 400 })
  await open('网站备案')
  const number = await screen.findByLabelText('ICP 备案号')
  fireEvent.change(number, { target: { value: '测试备案号' } })
  expect(screen.getByRole('link', { name: '测试备案号' })).toHaveAttribute('href', 'https://example.com/query')
  await click('保存备案信息')
  expect(await screen.findByText('保存没有成功')).toBeVisible()
  await open('基础设置')
  await open('网站备案')
  expect(number).toHaveValue('测试备案号')
  await click('保存备案信息')
  expect(await screen.findByText('备案信息已保存')).toBeVisible()
  expect(writes[1]).toEqual({ path: sitePath, method: 'PUT', body: { icp_number: '测试备案号' } })
  fireEvent.change(number, { target: { value: '其他编号' } })
  await click('取消更改')
  expect(number).toHaveValue('测试备案号')
})

it('公安编号和图标成组保存，拖放、撤销、错误图片和过期票据均保留可用草稿', async () => {
  const { open, click, writes, tokens } = setup({ site: { icp_number: '已备案' }, fail: 409 })
  await open('网站备案')
  const number = await screen.findByLabelText('公安备案号')
  fireEvent.change(number, { target: { value: '公安示例' } })
  await click('保存备案信息')
  expect(await screen.findByText(/请选择公安备案图标/)).toBeVisible()
  const drop = (item: File) => fireEvent.drop(screen.getByRole('group', { name: '公安备案图标' }), {
    dataTransfer: { files: [item] },
  })
  drop(file('first.jpg', 'jpeg'))
  expect(await screen.findByText('first.jpg')).toBeVisible()
  expect(screen.getByText(/32 × 32/)).toBeVisible()
  await click('撤销更改')
  expect(screen.queryByText('first.jpg')).toBeNull()
  drop(file('second.png'))
  expect(await screen.findByText('second.png')).toBeVisible()
  expect(screen.getByRole('link', { name: '公安示例' })).toHaveAttribute('href', policeDefault)
  vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('decode'))
  drop(file('broken.jpg', 'jpeg'))
  expect(await screen.findByText(/无法读取/)).toBeVisible()
  expect(screen.getByText('second.png')).toBeVisible()
  expect(tokens).toHaveLength(0)
  await click('保存备案信息')
  expect(await screen.findByText('保存没有成功')).toBeVisible()
  await click('保存备案信息')
  expect(await screen.findByText('备案信息已保存')).toBeVisible()
  expect(tokens).toEqual(Array(2).fill(sitePath + '/upload-token?purpose=police_icon'))
  expect(writes[1].body).toEqual({
    police_number: '公安示例', police_icon_file_id: '9007199254741002', police_icon_upload_ticket: 'ticket-2',
  })
  await click('移除备案图标')
  fireEvent.change(number, { target: { value: '' } })
  await click('保存备案信息')
  await waitFor(() => expect(writes[2].body).toEqual({ police_number: '', police_icon_file_id: '' }))
})

it('空列表回官网首页，添加案例需填写名称、简介、截图，新图片直传后提交字符串 ID', async () => {
  const { open, click, user, writes, tokens } = setup()
  await open('客户案例')
  expect(await screen.findByText('暂无客户案例')).toBeVisible()
  expect(screen.getByRole('link', { name: '查看公开站首页' })).toHaveAttribute('href', 'https://site.example.com/')
  await click('添加案例')
  await click('保存案例')
  expect(await screen.findByText('请填写案例名称')).toBeVisible()
  expect(screen.getByText('请填写案例简介')).toBeVisible()
  expect(screen.getByText('请添加至少一张截图')).toBeVisible()
  await user.type(screen.getByLabelText('案例名称'), ' 新案例 ')
  await user.type(screen.getByLabelText('案例简介'), '介绍')
  await user.upload(screen.getByLabelText('选择界面截图'), [file('a.webp', 'webp'), file('b.png')])
  await screen.findByRole('button', { name: '移除第 2 张截图' })
  await user.upload(screen.getByLabelText('选择小程序码'), file('qr.jpg', 'jpeg'))
  await screen.findByAltText('小程序码预览')
  await click('保存案例')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tokens.map(path => path.split('?')[1])).toEqual([
    'purpose=case_screenshot', 'purpose=case_screenshot', 'purpose=case_qrcode',
  ])
  expect(writes).toEqual([{ path: casesPath, method: 'POST', body: {
    name: '新案例', description: '介绍', label: '',
    screenshots: [{ file_id: '9007199254741001', upload_ticket: 'ticket-1' }, { file_id: '9007199254741002', upload_ticket: 'ticket-2' }],
    qrcode: { file_id: '9007199254741003', upload_ticket: 'ticket-3' },
  } }])
})

function drag(source: HTMLElement, target: HTMLElement) {
  const dataTransfer = { setData: vi.fn() }
  fireEvent.dragStart(source, { dataTransfer })
  fireEvent.dragOver(target, { dataTransfer })
  fireEvent.drop(target, { dataTransfer })
  fireEvent.dragEnd(source, { dataTransfer })
}

it('编辑中取消不写入，移除、排序后复用原图，冲突时只为新图重新签发', async () => {
  const { open, click, user, writes, tokens } = setup({ cases: [sample], fail: 409 })
  await open('客户案例')
  await screen.findByText(sample.name)
  await click('编辑')
  await click('移除第 2 张截图')
  await click('取消')
  expect(writes).toHaveLength(0)
  await click('编辑')
  await click('移除第 3 张截图')
  await click('移除小程序码')
  drag(screen.getByAltText('截图 2'), screen.getByAltText('截图 1'))
  await user.upload(screen.getByLabelText('选择界面截图'), file('new.png'))
  await screen.findByRole('button', { name: '移除第 3 张截图' })
  await click('保存案例')
  expect(await screen.findByText('保存没有成功')).toBeVisible()
  expect(screen.getByLabelText('案例名称')).toHaveValue(sample.name)
  await click('保存案例')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tokens).toHaveLength(2)
  expect(writes[1]).toEqual({ path: casesPath + '/' + sample.id, method: 'PUT', body: {
    name: sample.name, description: sample.description, label: sample.label, qrcode: null,
    screenshots: [{ file_id: image(2).file_id }, { file_id: image(1).file_id }, { file_id: '9007199254741002', upload_ticket: 'ticket-2' }],
  } })
})

it('整组案例含已下架项参与拖拽，失败恢复原顺序，切换上架状态后刷新', async () => {
  const { open, user, writes } = setup({ cases: [sample, other], fail: 400 })
  await open('客户案例')
  await screen.findByText(sample.name)
  expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent('序号')
  expect(screen.getByRole('link', { name: '查看公开站效果' })).toHaveAttribute('href', 'https://site.example.com/#cases')
  const rows = () => screen.getAllByRole('row').slice(1)
  drag(rows()[0], rows()[1])
  expect(await screen.findByText('保存没有成功')).toBeVisible()
  expect(rows()[0]).toHaveTextContent(sample.name)
  expect(writes[0]).toEqual({ path: casesPath + '/order', method: 'PUT', body: { ids: [other.id, sample.id] } })
  drag(rows()[0], rows()[1])
  await waitFor(() => expect(rows()[0]).toHaveTextContent(other.name))
  await user.click(within(rows()[1]).getByRole('button', { name: '上架' }))
  await waitFor(() => expect(rows()[1]).toHaveTextContent('已上架'))
  expect(writes[2]).toEqual({ path: casesPath + '/' + sample.id + '/published', method: 'PUT', body: { published: true } })
  await user.click(within(rows()[1]).getByRole('button', { name: '下架' }))
  await waitFor(() => expect(rows()[1]).toHaveTextContent('已下架'))
})

it.each([1, 2, 3, 4, 6])('%i 张图的案例可预览，单张模式环形切换，扫码层关闭后保留当前位置', async count => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const screenshots = Array.from({ length: count }, (_, index) => image(index + 1))
  const { open, click, user } = setup({ cases: [{ ...sample, screenshots }] })
  await open('客户案例')
  const preview = await screen.findByRole('button', { name: '预览' })
  await user.click(preview)
  expect(screen.getByRole('dialog', { name: sample.name })).toBeVisible()
  if (count > 1) {
    expect(screen.getAllByRole('button', { name: /查看第 .* 张截图/ })).toHaveLength(count)
    await click(`查看第 ${count} 张截图`)
    await click('下一张')
    expect(screen.getByRole('button', { name: '当前截图 1' })).toBeDisabled()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('button', { name: `当前截图 ${count}` })).toBeDisabled()
    await click('右侧截图')
    const rail = screen.getByRole('group', { name: '单张预览' })
    const touches = [{ clientX: 150, clientY: 100 }]
    fireEvent.touchStart(rail, { touches, changedTouches: touches })
    fireEvent.touchEnd(rail, { changedTouches: [{ clientX: 20, clientY: 90 }] })
    expect(screen.getByRole('button', { name: '当前截图 2' })).toBeDisabled()
    await click('上一张')
  } else {
    expect(screen.queryByRole('button', { name: '下一张' })).toBeNull()
    expect(screen.queryByRole('button', { name: '总览' })).toBeNull()
  }
  await click('扫码体验')
  expect(screen.getByAltText('小程序码')).toHaveAttribute('src', sample.qrcode.url)
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByAltText('小程序码')).toBeNull())
  expect(screen.getByRole('button', { name: '当前截图 1' })).toBeDisabled()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(preview).toHaveFocus())
})

it('上架后刷新备案预览中的案例入口，同时保留未保存的草稿', async () => {
  const { open, click } = setup({ cases: [sample] })
  await open('网站备案')
  const icp = await screen.findByLabelText('ICP 备案号')
  fireEvent.change(icp, { target: { value: '未保存的编号' } })
  await open('客户案例')
  await screen.findByText(sample.name)
  await click('上架')
  await screen.findByText('已上架')
  await open('网站备案')
  expect(icp).toHaveValue('未保存的编号')
  const footer = within(screen.getByRole('region', { name: '公开站页脚预览' }))
  expect(await footer.findByText('客户案例')).toBeVisible()
  await open('客户案例')
  await click('下架')
  await screen.findByText('已下架')
  await open('网站备案')
  expect(icp).toHaveValue('未保存的编号')
  await waitFor(() => expect(footer.queryByText('客户案例')).toBeNull())
})

it('清空自定义链接后直接按回车提交，即使保存失败也显示默认地址', async () => {
  const { open, writes, user } = setup({ site: { icp_url: 'https://example.com/check', icp_number: '已备案' }, fail: 400 })
  await open('网站备案')
  const icp = await screen.findByLabelText('工信部备案查询链接')
  await user.clear(icp)
  await user.keyboard('{Enter}')
  await screen.findByText('保存没有成功')
  expect(icp).toHaveValue(icpDefault)
  expect(writes[0].body).toEqual({ icp_url: icpDefault })
})

it('环形切换支持连点后反向，损坏截图在总览中跳过', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const { open, click } = setup({ cases: [sample] })
  await open('客户案例')
  await screen.findByText(sample.name)
  await click('预览')
  await click('查看第 3 张截图')
  const dialog = screen.getByRole('dialog')
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  try {
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
      fireEvent.keyDown(dialog, { key })
      act(() => vi.advanceTimersByTime(64))
    }
    act(() => vi.advanceTimersByTime(1500))
    expect(screen.getByRole('button', { name: '当前截图 1' })).toBeDisabled()
  } finally {
    vi.useRealTimers()
  }
  await click('总览')
  fireEvent.error(within(screen.getByRole('button', { name: '查看第 2 张截图' })).getByRole('presentation'))
  expect(screen.getAllByRole('button', { name: /查看第 .* 张截图/ })).toHaveLength(2)
})

it('部分截图直传失败时保留表单和已上传的文件，重试成功后只提交一次', async () => {
  const { user, open, click, writes, tokens } = setup({ cases: [sample], failUpload: 2 })
  await open('客户案例')
  await screen.findByText(sample.name)
  await click('编辑')
  await user.upload(screen.getByLabelText('选择界面截图'), [file('first.png'), file('last.webp', 'webp')])
  await screen.findByRole('button', { name: '移除第 5 张截图' })
  await click('保存案例')
  expect(await screen.findByText('图床拒绝了这次上传，请重试')).toBeVisible()
  expect(screen.getByLabelText('案例名称')).toHaveValue(sample.name)
  expect(writes).toHaveLength(0)
  await click('保存案例')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tokens).toHaveLength(3)
  expect(writes).toHaveLength(1)
  expect(writes[0].body).toMatchObject({
    qrcode: { file_id: image(4).file_id },
    screenshots: [
      ...sample.screenshots.map(({ file_id }) => ({ file_id })),
      { file_id: '9007199254741001', upload_ticket: 'ticket-1' },
      { file_id: '9007199254741003', upload_ticket: 'ticket-3' },
    ],
  })
})

it('无小程序码的案例隐藏扫码入口，失效截图不计入可浏览数量', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { open, click } = setup({ cases: [{ ...sample, qrcode: null, screenshots: [image(1), { file_id: '2', url: null }] }] })
  await open('客户案例')
  await screen.findByText(sample.name)
  await click('预览')
  expect(screen.queryByRole('button', { name: '扫码体验' })).toBeNull()
  expect(screen.queryByRole('button', { name: '下一张' })).toBeNull()
  expect(screen.getByRole('button', { name: '当前截图 1' })).toBeDisabled()
})

it('只改备案号两侧空白时，规范化输入且不提交空更新', async () => {
  const { open, click, writes } = setup({ site: { icp_number: '已备案' } })
  await open('网站备案')
  const number = await screen.findByLabelText('ICP 备案号')
  fireEvent.change(number, { target: { value: ' 已备案 ' } })
  await click('保存备案信息')
  await waitFor(() => expect(number).toHaveValue('已备案'))
  expect(writes).toHaveLength(0)
})
