import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/app/router'
import { qk } from '@/lib/queries'
import { NotificationsPage } from './NotificationsPage'

vi.mock('@/app/AppShell', () => ({ AppShell: ({ children }: React.PropsWithChildren) => children }))
vi.mock('@/app/gates', () => ({
  RequireSession: ({ children }: { children: (i: object) => React.ReactNode }) =>
    children({ role: 'admin' }),
  RequireAnonymous: () => null,
  RequireUninitialized: () => null,
}))
vi.mock('@/lib/theme', () => ({ useTheme: () => ['light', vi.fn()] }))
afterEach(() => vi.unstubAllGlobals())

const mp = 'subscribe-messages'
const oa = 'subscription-notices'
const traditional = 'template-messages'
const path = (channel: string, app = 'wx1', tenant = '11') =>
  '/customers/tenants/' + tenant + '/authorizers/' + app + '/' + channel
const template = {
  template_id: 'full_private_id_1234567890123456789012345',
  title: '进度提醒',
  type: 2,
  content: '状态：{{phrase2.DATA}}\n事项：{{thing1.DATA}}',
  example: '状态：成功',
  enums: { phrase2: ['成功', '失败'], thing1: null },
}
const ok = (data: unknown) => Response.json({ code: 200, data })
const list = (...items: unknown[]) => ok({ items, total: items.length })
const refused = () => Response.json({ code: 400, subCode: 40005, message: '微信拒绝，请核对关联' })
const account = {
  appid: 'wx1',
  nick_name: '当前账号',
  account_type: 2,
  service_type: 2,
  verify_type: 0,
  auth_status: 1,
}

function setup(
  channel = mp,
  overrides = {},
  write: () => Response | Promise<Response> = () => ok({ accepted: true }),
  read = () => list(template),
) {
  const detail = { ...account, account_type: channel === mp ? 2 : 1, ...overrides }
  const requests: string[] = []
  const post =
    vi.fn<(body: { data: object }, redirect?: RequestRedirect) => Response | Promise<Response>>(write)
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const { pathname, search } = new URL(url, 'http://localhost')
    if (pathname.includes('/tenants/'))
      return ok({ name: '空间', authorizers: [detail, { ...detail, appid: 'wx2' }] })
    if (pathname.endsWith('/wx1')) return ok(detail)
    if (pathname.endsWith('/wx2')) return ok({ ...detail, appid: 'wx2' })
    if (!pathname.includes('/authorizers/')) return ok({})
    requests.push(pathname + search)
    if (init.method === 'POST') return post(JSON.parse(String(init.body)), init.redirect)
    if (pathname.endsWith('/categories')) return list({ id: 1, name: '生活' }, { id: 2, name: '教育' })
    if (pathname.endsWith('/public-templates') && search.includes('category_id=2&start=20')) return list()
    if (pathname.endsWith('/public-templates'))
      return ok({ items: [{ title: '公共提醒', tid: '998', category_id: 1, type: 2 }], total: 21 })
    if (pathname.endsWith('/keywords'))
      return list(
        ...['时间', '事项'].map((name, kid) => ({ kid: kid + 1, name, rule: '文本', example: '示例' })),
      )
    if (pathname.endsWith('/targets'))
      return list(
        { appid: 'wxother', name: '其他', ownership: '9007199254740993' },
        { appid: 'wxmini', name: '目标', ownership: '9007199254740993' },
      )
    return read()
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  const router = createMemoryRouter([{ path: '*', element: <AppRoutes /> }], {
    initialEntries: [path(channel)],
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return {
    post,
    requests,
    client,
    user: userEvent.setup(),
    go: (url: string) =>
      act(async () => {
        await router.navigate(url)
      }),
  }
}
const button = (name: string) => screen.findByRole('button', { name })
const dialog = () => within(screen.getByRole('dialog'))
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await button('测试发送'))
  await user.type(screen.getByLabelText('OpenID'), 'openid_old')
  await user.selectOptions(screen.getByLabelText(/phrase2/), '成功')
  await user.type(screen.getByLabelText(/thing1/), '确认')
}

it('小程序显示订阅消息，复制完整 ID，按微信字段顺序确认并且双击只发送一次', async () => {
  const { user, post, requests } = setup()
  expect(NotificationsPage).toBeDefined()
  await user.click(await button('复制'))
  expect(await navigator.clipboard.readText()).toBe(template.template_id)
  expect(screen.getByRole('link', { name: '订阅消息' })).toBeInTheDocument()
  expect(screen.queryByText('订阅通知')).toBeNull()
  await fill(user)
  await user.click(await button('预览确认'))
  expect(screen.getByText(/消耗一次/)).toBeInTheDocument()
  await user.dblClick(await button('确认发送'))
  expect(await screen.findByText(/微信已受理/)).toBeInTheDocument()
  expect(post).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledWith(
    {
      touser: 'openid_old',
      template_id: template.template_id,
      data: { phrase2: { value: '成功' }, thing1: { value: '确认' } },
      lang: 'zh_CN',
      miniprogram_state: 'formal',
    },
    'error',
  )
  expect(Object.keys(post.mock.calls[0][0].data)).toEqual(['phrase2', 'thing1'])
  expect(requests).toEqual(
    ['templates', 'test-send'].map(
      (p) => '/api/admin/v1/authorizers/wx1/' + mp + '/' + p + '?tenant_id=11',
    ),
  )
})
it.each([
  [mp, { account_type: 1 }],
  [oa, { service_type: 0 }],
  [traditional, { verify_type: -1 }],
  [mp, { auth_status: 0 }],
])('拒绝不符合条件的直达 %s %o', async (channel, overrides) => {
  const { requests } = setup(channel, overrides)
  expect(await screen.findByText(/仅支持|请重新授权/)).toBeInTheDocument()
  expect(requests).toEqual([])
})
it('切换栏目、账号、空间与撤权时清空，隔离请求', async () => {
  const { go, user, client, requests } = setup(oa)
  await fill(user)
  expect(screen.getByText('订阅通知')).toBeInTheDocument()
  await go(path(traditional))
  expect(await button('按编号添加')).toBeInTheDocument()
  expect(screen.queryByText('公共模板库')).toBeNull()
  expect(screen.queryByDisplayValue('openid_old')).toBeNull()
  await fill(user)
  await go(path(traditional, 'wx2'))
  await button('测试发送')
  expect(screen.queryByDisplayValue('openid_old')).toBeNull()
  await go(path(traditional, 'wx2', '22'))
  await fill(user)
  act(() => {
    client.setQueryData(qk.authorizer('wx2'), { ...account, appid: 'wx2', account_type: 1, auth_status: 0 })
  })
  expect(await screen.findByText(/请重新授权/)).toBeInTheDocument()
  expect(screen.queryByDisplayValue('openid_old')).toBeNull()
  expect(requests).toHaveLength(4)
  expect(requests[3]).toContain('/wx2/template-messages/templates?tenant_id=22')
})
it.each([
  () => Response.json({ code: 408 }),
  () => Response.json({ code: 200, data: { accepted: true } }, { status: 408 }),
  () => ok({ accepted: 1 }),
  () => Response.json({ code: 502, subCode: 50203 }),
  () => Response.json({ code: 502 }),
  () => Response.json({ code: 502, subCode: 50200 }, { status: 502 }),
  () => {
    throw new TypeError('offline')
  },
])('键盘确认后结果未知不可重发 %#', async (write) => {
  const { post, user } = setup(mp, {}, write)
  await fill(user)
  await user.click(await button('预览确认'))
  ;(await button('确认发送')).focus()
  await user.keyboard('{Enter}{Enter}')
  expect(await screen.findByText(/结果未知/)).toBeInTheDocument()
  expect(post).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('确认发送')).toBeNull()
})
it('服务号切换跳转，携带归属，拒绝后保留表单', async () => {
  const { post, user } = setup(oa, {}, refused)
  await fill(user)
  const jump = screen.getByLabelText('跳转方式')
  await user.selectOptions(jump, '网页')
  await user.type(screen.getByLabelText('网页链接'), 'https://example.org/')
  await user.selectOptions(jump, '小程序')
  await user.selectOptions(screen.getByLabelText('目标小程序'), await screen.findByText(/目标 · wxmini/))
  await user.type(screen.getByLabelText('页面路径'), 'pages/a')
  await user.click(await button('预览确认'))
  await user.click(await button('确认发送'))
  expect(await screen.findByText(/微信拒绝/)).toBeInTheDocument()
  expect(post.mock.calls[0][0]).toEqual({
    template_id: template.template_id,
    touser: 'openid_old',
    data: expect.anything(),
    miniprogram: { appid: 'wxmini', pagepath: 'pages/a' },
    target_ownership: '9007199254740993',
  })
  expect(screen.getByDisplayValue('openid_old')).toBeInTheDocument()
})
it('删除拒绝保留弹窗，Esc 恢复焦点', async () => {
  const { user } = setup(mp, {}, refused)
  const trigger = await button('删除')
  await user.click(trigger)
  await user.click(await button('确认删除'))
  expect(await dialog().findByText(/微信拒绝/)).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(trigger).toHaveFocus()
})
it('公共库后续页为空时可返回首页', async () => {
  const { user } = setup()
  await user.click(await button('公共模板库'))
  await user.selectOptions(await screen.findByLabelText('服务类目'), '教育')
  await user.click(await button('下一页'))
  await screen.findByText('本页暂无公共模板')
  await user.click(await button('返回首页'))
  expect(await screen.findByText('公共提醒')).toBeInTheDocument()
})
it('公共库分页与排序，回读失败不重复添加', async () => {
  const { user, post, requests } = setup(
    mp,
    {},
    () => ok({ template_id: 'new_id' }),
    vi.fn().mockReturnValueOnce(list(template)).mockImplementation(refused),
  )
  await user.click(await button('公共模板库'))
  await user.click(await button('下一页'))
  await screen.findByText('21')
  await user.selectOptions(screen.getByLabelText('服务类目'), '教育')
  await user.click(await button('选用'))
  expect(await screen.findByRole('checkbox', { name: '时间' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: '事项' })).toBeChecked()
  expect(screen.getByLabelText('手机微信预览')).toHaveTextContent('公共提醒时间示例事项示例')
  screen.getByRole('button', { name: '排序 事项' }).focus()
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
  await user.type(screen.getByLabelText('服务场景'), '报名')
  await user.dblClick(await button('确认添加'))
  expect(await screen.findByText('new_id')).toBeInTheDocument()
  expect(await dialog().findByText(/刷新失败/)).toBeInTheDocument()
  expect(post).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledWith({ tid: '998', kid_list: [2, 1], scene_desc: '报名' }, 'error')
  expect(requests.join(' ')).toContain('category_id=2&start=0&limit=20')
})
it('传统模板按编号和拖拽顺序添加', async () => {
  const { user, post } = setup(traditional, {}, () => ok({ template_id: 'new_id' }))
  await user.click(await button('按编号添加'))
  await user.type(screen.getByLabelText('模板编号'), '47123')
  await user.type(screen.getByLabelText('关键词原名'), '时间{Enter}事项{Enter}')
  fireEvent.dragStart(screen.getByRole('button', { name: '排序 事项' }))
  fireEvent.drop(screen.getByRole('button', { name: '排序 时间' }))
  await user.click(await button('确认添加'))
  expect(await screen.findByText('new_id')).toBeInTheDocument()
  expect(post).toHaveBeenCalledWith(
    { template_id_short: '47123', keyword_name_list: ['事项', '时间'] },
    'error',
  )
})

it('字段解析不完整时禁止测试', async () => {
  const { user, post } = setup(mp, {}, undefined, () =>
    list({ ...template, content: '{{name.DATA}}\n{{broken}}' }),
  )
  await user.click(await button('测试发送'))
  expect(await screen.findByText(/无法完整识别/)).toBeInTheDocument()
  expect(screen.queryByText('预览确认')).toBeNull()
  expect(post).not.toHaveBeenCalled()
})
it('回读到新模板后直接测试，关闭时清理草稿', async () => {
  let added = false
  const { user } = setup(
    traditional,
    {},
    () => {
      added = true
      return ok({ template_id: 'new_id' })
    },
    () => (added ? list({ ...template, template_id: 'new_id' }) : list()),
  )
  await user.click(await button('按编号添加'))
  await user.type(screen.getByLabelText('模板编号'), '123')
  await user.click(await button('确认添加'))
  await user.click(await dialog().findByRole('button', { name: '测试发送' }))
  await user.type(screen.getByLabelText('OpenID'), 'openid_old')
  await user.keyboard('{Escape}')
  await user.click(await button('测试发送'))
  expect(screen.queryByDisplayValue('openid_old')).toBeNull()
})
it('切换账号后不回填旧请求的结果', async () => {
  let resolve!: (r: Response) => void
  const pending = new Promise<Response>((r) => {
    resolve = r
  })
  const { user, go, post } = setup(mp, {}, () => pending)
  await fill(user)
  await user.click(await button('预览确认'))
  await user.click(await button('确认发送'))
  await go(path(mp, 'wx2'))
  await user.click(await button('测试发送'))
  await act(async () => {
    resolve(ok({ accepted: true }))
    await pending
  })
  expect(post).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText('OpenID')).toHaveValue('')
  expect(screen.queryByText(/微信已受理/)).toBeNull()
})
it('删除立即被拒绝时，双击也只请求一次', async () => {
  const { user, post } = setup(mp, {}, refused)
  await user.click(await button('删除'))
  await user.dblClick(await button('确认删除'))
  expect(await dialog().findByText(/微信拒绝/)).toBeInTheDocument()
  expect(post).toHaveBeenCalledTimes(1)
})
it('删除成功后刷新失败，仍展示结果', async () => {
  const { user, post } = setup(
    mp,
    {},
    () => ok(null),
    vi.fn().mockReturnValueOnce(list(template)).mockImplementation(refused),
  )
  await user.click(await button('删除'))
  await user.click(await button('确认删除'))
  expect(await dialog().findByText(/模板已删除/)).toBeInTheDocument()
  expect(await dialog().findByText(/刷新失败/)).toBeInTheDocument()
  expect(post).toHaveBeenCalledTimes(1)
})
it('无法解析列表时允许重新读取', async () => {
  const { user } = setup(
    mp,
    {},
    undefined,
    vi
      .fn()
      .mockReturnValueOnce(ok({ items: [{}], total: 1 }))
      .mockImplementation(() => list(template)),
  )
  await user.click(await button('重试'))
  expect(await button('测试发送')).toBeInTheDocument()
})
it('HTTP 200 信封 50200 显示明确失败原因并保留输入', async () => {
  const message = '无法获取订阅消息服务，请稍后再试'
  const { post, user } = setup(mp, {}, () => Response.json({ code: 502, subCode: 50200, message }))
  await fill(user)
  await user.click(await button('预览确认'))
  await user.click(await button('确认发送'))
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.getByLabelText('OpenID')).toHaveValue('openid_old')
  expect(screen.getByLabelText(/thing1/)).toHaveValue('确认')
  expect(await button('预览确认')).toBeEnabled()
  expect(post).toHaveBeenCalledTimes(1)
})

it.each([mp, oa])('%s 仅一个选用入口，手输与手机预览同步，不读名单', async (channel) => {
  const { user, requests } = setup(channel)
  await user.click(await button('公共模板库'))
  await button('选用')
  expect(screen.queryByRole('button', { name: '查看关键词' })).toBeNull()
  await user.click(await button('我的模板'))
  await user.click(await button('测试发送'))
  const preview = screen.getByLabelText('手机微信预览')
  expect(preview).toHaveTextContent('状态成功')
  expect(preview).toHaveTextContent(channel === mp ? '服务通知' : '当前账号')
  await user.type(screen.getByLabelText('OpenID'), 'demo')
  await user.type(screen.getByLabelText(/thing1/), '签到')
  expect(preview).toHaveTextContent('状态—事项签到')
  await user.selectOptions(screen.getByLabelText(/phrase2/), '失败')
  await user.click(await button('预览确认'))
  expect(screen.getByLabelText('手机微信预览')).toHaveTextContent('状态失败事项签到')
  expect(requests.some((url) => /\/(users|fans)\/list/.test(url))).toBe(false)
})

it('刷新后仅预览和提交仍存在的字段，清空后禁止添加', async () => {
  const { user, client } = setup()
  await user.click(await button('公共模板库'))
  await user.click(await button('选用'))
  ;(await button('排序 事项')).focus()
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
  await user.type(screen.getByLabelText('服务场景'), '报名')
  const key = qk.notifications({ tid: '11', appid: 'wx1', kind: 'mp_subscribe' }, 'keywords', { tid: '998' })
  act(() => {
    client.setQueryData(key, { items: [{ kid: 2, name: '最新事项', rule: '文本', example: '新版' }], total: 1 })
  })
  expect(await screen.findByRole('checkbox', { name: '最新事项' })).toBeChecked()
  expect(screen.queryByRole('checkbox', { name: '时间' })).toBeNull()
  expect(screen.getByLabelText('手机微信预览')).toHaveTextContent('最新事项新版')
  expect(await button('确认添加')).toBeDisabled()
  act(() => { client.setQueryData(key, { items: [], total: 0 }) })
  await screen.findByText('暂无关键词')
  expect(await button('确认添加')).toBeDisabled()
})
