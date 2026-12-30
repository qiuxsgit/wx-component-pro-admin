import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { MiniProgramRegistrationPage } from './MiniProgramRegistrationPage'
import { registrationSchema } from './registrationSchema'

const tenant = { tenant_id: '9007199254740993', name: '青禾工作空间', status: 1, authorizers: [] }
const base = '/tenants/' + tenant.tenant_id
const attempts = base + '/mini-program-registrations'
const id = '9007199254740994'
const appid = 'wx0123456789abcdef'
const pending = {
  id, kind: 'personal', actor_name: '张＊', source_name: 'te＊＊st', status: 'awaiting_confirmation',
  verification: 'unknown', created_at: '2026-12-30T10:00:00Z', expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  events: [{ created_at: '2026-12-30T10:00:00Z', actor_name: '张＊', message: '提交个人注册' }],
}

function renderPage(
  attempt: Record<string, unknown>,
  start = false,
  submit?: (path: string, body: unknown) => unknown,
  workspace: { status: number; authorizers: { appid: string }[] } = tenant,
) {
  let current = attempt
  const post = vi.fn((path: string, body: unknown) => submit?.(path, body))
  const fetchMock = vi.fn(async (input: string, init: RequestInit) => {
    const path = new URL(input, 'https://admin.test').pathname.slice('/api/admin/v1'.length)
    const ok = (data: unknown) => Response.json({ code: 200, data })
    if (init.method === 'POST') {
      const result = post(path, init.body ? JSON.parse(String(init.body)) : undefined)
      if (path !== attempts && result) current = result as Record<string, unknown>
      return ok(result)
    }
    if (path === base) return ok(workspace)
    if (path === base + '/mini-program-registration-sources') return ok({ items: [{ appid, nick_name: '青禾服务号', service_type: 2 }] })
    if (path === attempts) return ok({ items: [current], total: 6 })
    if (path === attempts + '/' + id) return ok(current)
    throw new Error('Unexpected request ' + path)
  })
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/customers' + base + '/mini-program-registration' + (start ? '' : '/' + id)]}>
        <Routes>
          <Route element={<Outlet context={{ username: '平台经办人' }} />}>
            <Route path="/customers/tenants/:tid/mini-program-registration/:attemptId?" element={<MiniProgramRegistrationPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), post, fetchMock }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('企业代码按类型校验，拒绝用手机号代替微信号', () => {
  const form = { kind: 'enterprise', name: '青禾', code: '12345678-X', code_type: 2, legal_persona_name: '张三', legal_persona_wechat: 'zhangsan' }
  expect(registrationSchema.safeParse(form).success).toBe(true)
  expect(registrationSchema.safeParse({ ...form, code_type: 1 }).success).toBe(false)
  expect(registrationSchema.safeParse({ kind: 'personal', wxuser: '13800000000' }).success).toBe(false)
})

it('核对目标空间和平台经办人后仅提交本人微信号，单笔详情可下载核验码及查看操作记录', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const png = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA==')
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const { user, post } = renderPage({ ...pending, authorize_url: 'https://example.test/confirm' }, true, () => ({ attempt: pending }))
  const method = await screen.findByRole('button', { name: /个人注册/ })
  expect(screen.queryByRole('img', { name: '本人核验码' })).toBeNull()
  await user.click(method)
  await user.type(screen.getByRole('textbox', { name: '本人微信号' }), '  test_user  ')
  await user.click(screen.getByText('核对信息'))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText(tenant.name)).toBeVisible()
  expect(dialog.getByText('平台经办人')).toBeVisible()
  expect(post).not.toHaveBeenCalled()
  await user.click(dialog.getByText('确认提交'))
  expect(await screen.findByRole('img', { name: '本人核验码' })).toBeVisible()
  expect(post).toHaveBeenCalledWith(attempts, { kind: 'personal', wxuser: 'test_user' })
  await user.click(screen.getByText('下载核验码'))
  expect(png).toHaveBeenCalled()
  expect(download).toHaveBeenCalledOnce()
  expect(screen.queryByText('取消申请')).toBeNull()
  await user.click(screen.getByText('操作记录'))
  expect(await screen.findByText('提交个人注册')).toBeVisible()
})

it('过期不再提供核验码，手动刷新原单，不能凭本地时间重办', async () => {
  const { user, post } = renderPage({ ...pending, authorize_url: 'https://example.test/confirm', expires_at: '2020-12-31T10:00:00Z' }, false, () => pending)
  await user.click(await screen.findByText('刷新进度'))
  expect(post).toHaveBeenCalledWith(attempts + '/' + id + '/refresh', undefined)
  expect(screen.queryByText('下载核验码')).toBeNull()
  expect(screen.queryByText('重新发起')).toBeNull()
})

it('原发起人打开公众号详情时只自动接续一次，无明文票据', async () => {
  const { post } = renderPage({ ...pending, kind: 'official', can_resume: true }, false,
    () => ({ ...pending, kind: 'official', status: 'partial', recovery: 'authorize_existing', appid }))
  await waitFor(() => expect(post).toHaveBeenCalledWith(attempts + '/' + id + '/resume', undefined))
  expect(await screen.findByText('补充授权')).toBeVisible()
  expect(post).toHaveBeenCalledOnce()
})

it('人工核实要求结果和依据，确认未创建后才允许重办', async () => {
  const { user, post } = renderPage({ ...pending, status: 'unknown' }, false, () => ({ ...pending, status: 'failed' }))
  await user.click(await screen.findByText('核实结果'))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('下一步')).toBeDisabled()
  await user.click(dialog.getByLabelText('微信未创建'))
  expect(dialog.getByText('下一步')).toBeDisabled()
  await user.type(dialog.getByLabelText('核实依据'), '微信核实未创建')
  await user.click(dialog.getByText('下一步'))
  expect(post).not.toHaveBeenCalled()
  await user.click(dialog.getByText('确认核实'))
  expect(post).toHaveBeenCalledWith(attempts + '/' + id + '/resolve', { created: false, evidence: '微信核实未创建' })
  expect(await screen.findByText('重新发起')).toBeVisible()
})

it('企业两列资料提交时传数字类型与法人信息，待核验仅引导法人办理', async () => {
  const attempt = { ...pending, kind: 'enterprise', source_name: '青禾企业' }
  const { user, post } = renderPage(attempt, true, () => ({ attempt }))
  await user.click(await screen.findByRole('button', { name: /企业注册/ }))
  await user.type(screen.getByRole('textbox', { name: '企业或个体工商户名称' }), '青禾企业')
  await user.selectOptions(screen.getByLabelText('代码类型'), '2')
  await user.type(screen.getByRole('textbox', { name: '企业代码' }), '12345678-x')
  await user.type(screen.getByRole('textbox', { name: '法人姓名' }), '张三')
  await user.type(screen.getByRole('textbox', { name: '法人微信号' }), 'test_user')
  await user.click(screen.getByText('核对信息'))
  await user.click(await screen.findByText('确认提交'))
  expect(await screen.findByText('等待法人微信核验')).toBeVisible()
  expect(post).toHaveBeenCalledWith(attempts, {
    kind: 'enterprise', name: '青禾企业', code_type: 2, code: '12345678-X',
    legal_persona_name: '张三', legal_persona_wechat: 'test_user',
  })
  expect(screen.queryByText('下载核验码')).toBeNull()
  expect(screen.queryByText('取消申请')).toBeNull()
})

it('公众号历史单须勾选核对后才可重办，被拦截时可手动打开确认页，取消需再次确认', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null)
  const attempt = { ...pending, kind: 'official', source_appid: appid }
  const url = 'https://console.test/confirm'
  const { user, post } = renderPage(attempt, true, (path, body) => {
    if (path.endsWith('/cancel')) return { ...attempt, status: 'cancelled' }
    return (body as { acknowledge_attempt_id?: string }).acknowledge_attempt_id
      ? { attempt, url } : { conflict: { kind: 'review_required', attempt_id: '9007199254740995', own_attempt: true } }
  })
  await user.click(await screen.findByRole('button', { name: /复用公众号主体/ }))
  await user.click(await screen.findByRole('radio', { name: /青禾服务号/ }))
  await user.click(screen.getByText('核对信息'))
  await user.click(await screen.findByText('确认提交'))
  const ack = await screen.findByRole('checkbox', { name: '我已核对上一笔注册结果' })
  expect(screen.getByText('确认提交')).toBeDisabled()
  await user.click(ack)
  await user.click(screen.getByText('确认提交'))
  expect((await screen.findByRole('link', { name: '打开微信确认页' })).getAttribute('href')).toBe(url)
  expect(post).toHaveBeenLastCalledWith(attempts, {
    kind: 'official', source_appid: appid, return_origin: window.location.origin, acknowledge_attempt_id: '9007199254740995',
  })
  await user.click(screen.getByText('取消申请'))
  expect(post).toHaveBeenCalledTimes(2)
  await user.click(await screen.findByText('确认取消'))
  expect(post).toHaveBeenLastCalledWith(attempts + '/' + id + '/cancel', undefined)
  expect(await screen.findByText('申请已取消')).toBeVisible()
})

it('共享历史分页编号连续，切换筛选回到第一页', async () => {
  const { user, fetchMock } = renderPage(pending, true)
  await user.click(await screen.findByText('下一页'))
  expect(await screen.findByRole('cell', { name: '6' })).toBeVisible()
  await user.selectOptions(screen.getByLabelText('注册方式'), 'enterprise')
  await user.selectOptions(screen.getByLabelText('注册状态'), 'contact_platform')
  await user.type(screen.getByLabelText('搜索注册记录'), '青禾')
  await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => {
    const query = new URL(path, 'https://admin.test').searchParams
    return query.get('keyword') === '青禾' && query.get('kind') === 'enterprise' &&
      query.get('status') === 'contact_platform' && query.get('offset') === '0'
  })).toBe(true))
})

it('核实微信已创建时校验 AppID，提交后仍需正常授权', async () => {
  const { user, post } = renderPage({ ...pending, status: 'unknown' }, false, () => (
    { ...pending, status: 'partial', appid, recovery: 'authorize_existing' }
  ))
  await user.click(await screen.findByText('核实结果'))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByLabelText('微信已创建'))
  await user.type(dialog.getByLabelText('核实依据'), '微信工单')
  expect(dialog.getByText('下一步')).toBeDisabled()
  await user.type(dialog.getByLabelText('小程序 AppID'), appid)
  await user.click(dialog.getByText('下一步'))
  await user.click(dialog.getByText('确认核实'))
  expect(post).toHaveBeenCalledWith(attempts + '/' + id + '/resolve', { created: true, appid, evidence: '微信工单' })
  await user.click(await screen.findByText('补充授权'))
  expect(await screen.findByText(/添加微信账号/)).toBeVisible()
  expect(post).toHaveBeenCalledOnce()
})

it('工作空间已停用时，直达单笔页不加载注册资源', async () => {
  const { fetchMock } = renderPage(pending, false, undefined, { ...tenant, status: 0 })
  expect(await screen.findByText(/工作空间已停用/)).toBeVisible()
  expect(fetchMock).toHaveBeenCalledOnce()
})

it('加入工作空间后可从原单进入账号详情和认证备案', async () => {
  renderPage({ ...pending, status: 'succeeded', appid }, false, undefined, { ...tenant, authorizers: [{ appid }] })
  const account = '/customers' + base + '/authorizers/' + appid
  expect(await screen.findByRole('link', { name: '查看小程序' })).toHaveAttribute('href', account)
  expect(screen.getByRole('link', { name: '认证与备案' })).toHaveAttribute('href', account + '/filing')
})

it('账号移出后保留注册成功记录，隐藏不再可用的后续入口', async () => {
  renderPage({ ...pending, status: 'succeeded', appid })
  expect(await screen.findByText('已加入「青禾工作空间」')).toBeVisible()
  expect(screen.queryByText('查看小程序')).toBeNull()
  expect(screen.queryByText('认证与备案')).toBeNull()
})

it('归属待核对时按 AppID 查看回调流水，不能人工直接认领', async () => {
  const { user } = renderPage({ ...pending, status: 'partial', recovery: 'contact_platform', appid })
  await user.click(await screen.findByText('核对归属'))
  expect(screen.getByRole('link', { name: '查看回调流水' })).toHaveAttribute('href', '/platform/callback-events?appid=' + appid)
  expect(screen.queryByText('核实结果')).toBeNull()
})
