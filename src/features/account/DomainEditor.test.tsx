import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'

import { BusinessDomainEditor } from './BusinessDomainEditor'
import { DomainEditor } from './DomainEditor'

const ok = (data: unknown) => Response.json({ code: 200, data })
const denied = () => Response.json({ code: 400, message: '微信权限不足' })
const configured = { requestdomain: ['https://api.cn'], wsrequestdomain: [], uploaddomain: [], downloaddomain: [] }
const platform = { testing: ['api.cn', 'api.cn:443'], published: ['api.cn', 'file.cn'] }
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const save = () => button('保存到此小程序')

function setup(business = false, handle?: (path: string, body: unknown) => Response | undefined) {
  const writes: unknown[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const path = input.split('/v1/')[1]
    const body = init.body && JSON.parse(String(init.body))
    if (body) writes.push([path, body])
    return handle?.(path, body) ?? (path.startsWith('platform/') ? ok(platform)
      : path.endsWith('/domain') ? ok({ configured, effective: { ...configured, requestdomain: [] } })
        : path.endsWith('/business-domain') ? ok({ configured: null, effective: ['https://other.cn'] })
          : ok({ nick_name: '小店' }))
  })
  render(<Providers>{business ? <BusinessDomainEditor appid="wx1" /> : <DomainEditor appid="wx1" />}</Providers>)
  return { writes, user: userEvent.setup() }
}

afterEach(() => vi.unstubAllGlobals())

it('保留四类差异、账号身份和已有项，按栏补齐协议并保留显式端口', async () => {
  const { user, writes } = setup()
  expect(await screen.findByText('仅已保存')).toBeVisible()
  await user.click(await button('编辑域名'))
  expect(await screen.findByText(/小店/)).toBeVisible()
  expect(screen.getByText('wx1')).toBeVisible()
  for (const label of ['请求域名', 'WebSocket 域名', '上传域名', '下载域名']) {
    await user.click(await button('从服务商选择' + label))
    if (label === '请求域名') expect(await screen.findByLabelText('api.cn')).toBeDisabled()
    await user.click(await screen.findByLabelText('api.cn:443'))
    await user.click(await screen.findByLabelText('file.cn'))
    await user.click(await button(/加入草稿/))
    const scheme = label === 'WebSocket 域名' ? 'wss' : 'https'
    expect(screen.getByLabelText(new RegExp('^' + label))).toHaveValue(
      (label === '请求域名' ? 'https://api.cn\n' : '') + scheme + '://api.cn:443\n' + scheme + '://file.cn')
  }
  expect(writes).toEqual([])
})

it('就地登记保留搜索、已选和手输，账号失败重试只保存账号', async () => {
  let attempts = 0
  const { user, writes } = setup(false, (path, body) => {
    if (!body) return
    if (path.startsWith('platform/')) return ok({
      testing: [...platform.testing, 'NEW.cn', 'New.cn'], published: ['API.cn', 'File.cn'], invalid: [],
    })
    return ++attempts === 1 ? Response.json({ code: 400, subCode: 40005, message: '微信权限不足' }) : ok(null)
  })
  await screen.findByText('仅已保存')
  await user.click(await button('编辑域名'))
  await user.type(screen.getByLabelText(/^下载域名/), 'https://local.cn')
  await user.click(await button('从服务商选择请求域名'))
  await user.click(await screen.findByLabelText('file.cn'))
  await user.type(screen.getByRole('searchbox'), 'new.cn')
  await user.click(await button('登记新域名'))
  await user.click(await button('确认登记'))
  expect(await screen.findByLabelText('new.cn')).toBeChecked()
  expect(screen.getByRole('searchbox')).toHaveValue('new.cn')
  await user.click(await button(/加入草稿/))
  expect(screen.getByText(/已登记到服务商，尚未保存到小程序/)).toBeVisible()
  await user.click(await save())
  expect(await screen.findByText(/微信权限不足/)).toBeVisible()
  expect(screen.getByLabelText(/^下载域名/)).toHaveValue('https://local.cn')
  await user.click(await save())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const account = ['authorizers/wx1/domain', { ...configured, action: 'set',
    requestdomain: ['https://api.cn', 'https://file.cn', 'https://new.cn'], downloaddomain: ['https://local.cn'] }]
  expect(writes).toEqual([['platform/domains/server', { action: 'add', domains: ['new.cn'], include_published: false }], account, account])
})

it('未返回第三方配置可首次新增，点分子域名不补登记，取消逐层回焦', async () => {
  const { user, writes } = setup(true)
  await screen.findByText(/微信未返回服务商配置/)
  expect(await button('移除业务域名')).toBeDisabled()
  await user.click(await button('新增业务域名'))
  const input = screen.getByLabelText('业务域名')
  fireEvent.change(input, { target: { value: 'https://api.cn:443' } })
  expect(await save()).toBeDisabled()
  fireEvent.change(input, { target: { value: 'https://m.api.cn\nhttps://fakeapi.cn' } })
  const picker = await button('从服务商选择业务域名')
  await user.click(picker)
  await user.click(await button(/登记未匹配域名/))
  expect(screen.getByLabelText('域名')).toHaveValue('fakeapi.cn')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.getByRole('button', { name: /登记未匹配域名/ })).toHaveFocus())
  await user.keyboard('{Escape}')
  await waitFor(() => expect(picker).toHaveFocus())
  await user.click(await save())
  expect(await screen.findByText(/微信已接受，配置待核实/)).toBeVisible()
  expect(writes).toEqual([['authorizers/wx1/business-domain', { action: 'add', domains: ['https://m.api.cn', 'https://fakeapi.cn'] }]])
})

it('批量移除只允许选择服务商配置中的域名', async () => {
  const { user, writes } = setup(true, () => ok({ configured: ['https://app.cn'], effective: ['https://other.cn'] }))
  await screen.findByText('https://other.cn')
  await user.click(await button('移除业务域名'))
  expect(screen.queryByLabelText('https://other.cn')).toBeNull()
  await user.click(screen.getByLabelText('https://app.cn'))
  await user.click(await save())
  await waitFor(() => expect(writes).toEqual([['authorizers/wx1/business-domain', { action: 'delete', domains: ['https://app.cn'] }]]))
})

it('服务商读取失败允许手动编辑，未知列表不提供补登记', async () => {
  const { user } = setup(false, path => path.startsWith('platform/') ? denied() : undefined)
  await screen.findByText('仅已保存')
  await user.click(await button('编辑域名'))
  await user.click(await button('从服务商选择上传域名'))
  expect(await screen.findByText(/微信权限不足/)).toBeVisible()
  expect(screen.queryByRole('button', { name: /登记/ })).toBeNull()
  await user.click(await button('取消'))
  await user.type(screen.getByLabelText(/^上传域名/), 'https://manual.cn')
  expect(await save()).toBeEnabled()
})

it('手动补登记保留端口，只预填新增项，登记后回到原草稿', async () => {
  const { user, writes } = setup(false, (path, body) => {
    if (path.startsWith('platform/')) return ok({ testing: body ? ['api.cn', 'api.cn:9000'] : ['api.cn'], published: [] })
  })
  await screen.findByText('仅已保存')
  await user.click(await button('编辑域名'))
  await user.type(screen.getByLabelText(/^请求域名/), '{Enter}https://api.cn:9000')
  await user.click(await button('从服务商选择请求域名'))
  await user.click(await button('登记未匹配域名'))
  expect(screen.getByLabelText('域名')).toHaveValue('api.cn:9000')
  await user.click(await button('确认登记'))
  await user.click(await button('返回草稿'))
  expect(screen.getByLabelText(/^请求域名/)).toHaveValue('https://api.cn\nhttps://api.cn:9000')
  await user.click(await button('取消'))
  expect(writes).toHaveLength(1)
})

it('业务域名查询失败提示检查授权，重试后区别空列表和生效未知', async () => {
  let read = 0
  const { user } = setup(true, () => ++read === 1 ? denied() : ok({ configured: [], effective: null }))
  expect(await screen.findByText(/检查小程序授权/)).toBeVisible()
  expect(await button('新增业务域名')).toBeDisabled()
  await user.click(await button('重试'))
  expect(await screen.findByText('无域名')).toBeVisible()
  expect(screen.getByText('微信未返回生效域名')).toBeVisible()
  expect(await button('新增业务域名')).toBeEnabled()
})

it.each(['断网', '服务器错误', '响应体中断'])('服务器域名%s后回读失败保留草稿，核实已保存不重复写', async cause => {
  let reads = 0
  const { user, writes } = setup(false, (path, body) => {
    if (!path.endsWith('/domain')) return
    if (body) {
      if (cause === '断网') throw new Error('网络中断')
      if (cause === '响应体中断') {
        const response = ok(null)
        vi.spyOn(response, 'text').mockRejectedValue(new TypeError('terminated'))
        return response
      }
      return Response.json({ code: 500, subCode: 50001, message: '操作失败' })
    }
    if (++reads === 2) return denied()
    if (reads === 3) return ok({ configured: null, effective: null })
    if (reads === 4) return ok({ configured: { ...configured, uploaddomain: ['https://new.cn'] }, effective: null })
  })
  await screen.findByText('仅已保存')
  await user.click(await button('编辑域名'))
  await user.type(screen.getByLabelText(/^上传域名/), 'https://new.cn')
  await user.click(await save())
  const refresh = await button('刷新核对')
  expect(await save()).toBeDisabled()
  await user.click(refresh)
  expect(await save()).toBeDisabled()
  expect(screen.getByLabelText(/^上传域名/)).toHaveValue('https://new.cn')
  await user.click(await button('刷新核对'))
  expect(await screen.findByText(/已核实本次变更/)).toBeVisible()
  expect(await save()).toBeDisabled()
  expect(writes).toHaveLength(1)
})

it('业务域名超时后回读失败禁止重发，刷新只重试仍存在的删除项', async () => {
  let reads = 0
  const { user, writes } = setup(true, (path, body) => {
    if (!path.endsWith('/business-domain')) return
    if (body) return Response.json({ code: 502, message: '结果待核实' })
    if (++reads === 2) return denied()
    return ok({ configured: reads === 1 ? ['https://a.cn', 'https://b.cn'] : ['https://b.cn'], effective: null })
  })
  await screen.findByText('https://a.cn')
  await user.click(await button('移除业务域名'))
  await user.click(screen.getByLabelText('https://a.cn'))
  await user.click(screen.getByLabelText('https://b.cn'))
  await user.click(await save())
  const refresh = await button('刷新核对')
  expect(await save()).toBeDisabled()
  await user.click(refresh)
  await waitFor(() => expect(screen.queryByLabelText('https://a.cn')).toBeNull())
  await user.click(await save())
  expect(writes[1]).toEqual(['authorizers/wx1/business-domain', { action: 'delete', domains: ['https://b.cn'] }])
})

it.each(['旧配置', '失败', '缺失'])('服务器域名保存后回读%s，不显示已一致', async scenario => {
  let submitted = false
  const { user } = setup(false, (path, body) => {
    if (!path.endsWith('/domain')) return
    if (body) { submitted = true; return ok(null) }
    if (submitted && scenario === '失败') return denied()
    return ok({ configured: submitted && scenario === '缺失' ? null : configured, effective: configured })
  })
  await screen.findByText(/与生效域名一致/)
  await user.click(await button('编辑域名'))
  await user.type(screen.getByLabelText(/^上传域名/), 'https://new.cn')
  await user.click(await save())
  expect(await screen.findByText(/微信已接受，配置待核实/)).toBeVisible()
  expect(screen.queryByText(/与生效域名一致/)).toBeNull()
})
