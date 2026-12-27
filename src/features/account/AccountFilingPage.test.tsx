import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'
import { clearSubject, editPerson, emptyForm, type Draft, type Overview } from '@/lib/mpFiling'
import { AccountFilingPage } from './AccountFilingPage'
import { WorkspaceAccountLayout } from './AccountLayout'

const options: Record<string, unknown[]> = {
  subjects: [{ type: 4, name: '企业' }, { type: 17, name: '个体工商户' }],
  certificates: [{ type: 8, name: '测试证照', subject_type: 17 }],
  districts: [{ code: 10, name: '测试省', sub_list: [{ code: 11, name: '测试市', sub_list: [{ code: 12, name: '测试区' }] }] }],
}
const path = '/customers/tenants/7/authorizers/wxmini'
const app = { appid: 'wxmini', nick_name: '小店', account_type: 2, auth_status: 1 }
const ok = (data: unknown) => Response.json({ code: 200, data })
let overview: Overview, draft: Draft
const writes = (suffix: string) => request.mock.calls
  .filter(([url, init]) => url.includes('/filing/' + suffix + '?') && init.method === 'POST')
  .map(([, init]) => JSON.parse(String(init.body)))

const request = vi.fn(async (url: string, init: RequestInit) => {
  const target = new URL(url, location.origin)
  switch (target.pathname.replace('/api/admin/v1', '')) {
    case '/setup/status': return ok({ initialized: true })
    case '/auth/me': return ok({ username: 'ops', role: 'admin' })
    case '/tenants/7': return ok({ tenant_id: '7', name: '客户', owner_account_id: '8', owner_phone: '138****1234', authorizers: [app], members: [], role_permissions: { admin: [], user: [] } })
    case '/tenants/7/filing-materials': return ok({ total: 1, items: [
      { id: '9007199254741111', state: 'active', name: '李四', purpose: 'contact', updated_at: draft.updated_at },
    ] })
    case '/authorizers/wxmini': return ok(app)
    case '/authorizers/wxmini/filing':
    case '/authorizers/wxmini/filing/refresh': return ok(overview)
    case '/authorizers/wxmini/filing/options': return ok(options[target.searchParams.get('key')!] ?? [])
    case '/authorizers/wxmini/filing/draft': {
      const body = JSON.parse(String(init.body))
      draft = { ...draft, form: body.form, step: body.step, revision: draft.revision + 1 }
      const principal = draft.form.icp_subject.principal_info
      if (principal.mobile) principal.mobile = '****' + principal.mobile.slice(-4)
      for (const slot of body.remove ?? []) delete draft.refs[slot]
      return ok(draft)
    }
    case '/authorizers/wxmini/filing/draft/9007199254740993': return ok(null)
    case '/authorizers/wxmini/filing/actions': return ok(overview.current)
    case '/authorizers/wxmini/filing/upload-token': return ok({ provider: 'oss', fields: { key: 'private' }, url: 'https://storage.test', ticket: 'ticket' })
    case '/authorizers/wxmini/filing/upload-confirm': return ok({ bound: true, revision: 9, id: '42' })
    case '/': return new Response('')
    default: return Response.json({ code: 404, message: '未登记的测试路径' })
  }
})
beforeEach(() => {
  vi.stubGlobal('fetch', request.mockReset())
  history.replaceState(null, '', path + '/filing')
  const wechat = { subject: '示例公司', nickname: '小店', principal_type: 1, checked_at: '2026-12-23T02:00:00Z' }
  draft = { id: '9007199254740993', kind: 'auth', state: 'draft', step: 2, revision: 7, refs: { license: '42' },
    updated_by: '工作台成员', updated_at: wechat.checked_at, form: emptyForm('auth', wechat) }
  draft.form.auth_data.contact_info = { name: '张三', email: 'test@example.org', mobile: '****1234' }
  overview = { ownership: '1798250000123456', manage: true, view: true, delete: false, wechat, blocked: {}, history: [], actions: [],
    current: { ...draft, draft, actions: ['submit', 'delete'], paid: false, auth_passed: false } }
})
afterEach(() => {
  vi.unstubAllGlobals()
  for (const [url] of request.mock.calls) {
    if (url.includes('/authorizers/wxmini/filing')) {
      expect(url).toMatch(/^\/api\/admin\/v1\//)
      expect(new URL(url, location.origin).searchParams.get('tenant_id')).toBe('7')
    }
  }
})
function open() {
  render(<Providers><Routes>
    <Route path="/customers/tenants/:tid/authorizers/:appid" element={<WorkspaceAccountLayout />}>
      <Route path="filing" element={<AccountFilingPage />} />
      <Route path="basic-info" element={<Link to="../versions">打开版本</Link>} />
      <Route path="versions" element={<p>版本详情</p>} />
    </Route>
  </Routes></Providers>)
  return userEvent.setup()
}
const button = (name: string) => screen.findByRole('button', { name })

it('从工作台接续草稿，切页先保存输入，在原账号内继续相对导航', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  expect(screen.getByLabelText('联系电话')).toHaveValue('****1234')
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'other@example.com' } })
  await user.click(screen.getByText('基本信息'))
  expect(location.pathname).toBe(path + '/filing')
  await user.click(await button('保存并离开'))
  await user.click(await screen.findByText('打开版本'))
  expect(await screen.findByText('版本详情')).toBeVisible()
  expect(writes('draft')).toEqual([expect.objectContaining({ id: draft.id, revision: 7, form: draft.form })])
  expect(draft.form.auth_data.contact_info).toMatchObject({ email: 'other@example.com', mobile: '****1234' })
})

it('归属版本取自打开时的账号，草稿创建后才显示表单', async () => {
  overview.current = undefined
  overview.actions = ['auth']
  const user = open()
  await user.click(await button('开始办理'))
  expect(await screen.findByLabelText('认证主体类型')).toBeVisible()
  expect(writes('draft')[0]).toMatchObject({ ownership: '1798250000123456', id: '', revision: 0, kind: 'auth', step: 1 })
})

it('版本冲突后保留本地输入和另一端的操作人，不重试旧版本', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  overview.current!.updated_by = '另一位管理员'
  request.mockResolvedValueOnce(Response.json({ code: 409, subCode: 40900, message: '草稿已变更' }))
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'other@example.com' } })
  await user.click(await button('下一步'))
  expect(await screen.findByText(/另一位管理员/)).toHaveTextContent('草稿已变更')
  expect(screen.getByLabelText('电子邮箱')).toHaveValue('other@example.com')
  expect(screen.queryByText('重试保存')).toBeNull()
  expect(writes('draft')).toHaveLength(1)
})

it('申请上传只直传存储，确认绑定后推进修订号', async () => {
  draft.step = 1
  const user = open()
  await user.click(await button('继续填写'))
  await user.upload(screen.getByLabelText('主体证照（营业执照等）'), new File(['x'], 'x.png', { type: 'image/png' }))
  await screen.findByText('材料已入库')
  expect(writes('upload-token')[0]).toMatchObject({ slot: 'license', id: draft.id, revision: 7 })
  expect(writes('upload-confirm')[0]).toEqual({ slot: 'license', id: draft.id, revision: 7, key: 'private', ticket: 'ticket' })
  expect(request.mock.calls.find(([url]) => url === 'https://storage.test')![1].credentials).toBe('omit')
  await user.click(await button('下一步'))
  await waitFor(() => expect(writes('draft')[0]).toMatchObject({ step: 2, revision: 9 }))
})

it('服务商电话缺失有可到达的设置入口', async () => {
  overview.current = undefined
  overview.blocked.combined = '请平台管理员在系统设置中填写服务商联系电话'
  open()
  expect(await screen.findByText(/填写服务商联系电话/)).toBeVisible()
  expect(screen.getByRole('link', { name: '系统设置' })).toHaveAttribute('href', '/platform/settings')
})

it('草稿不随迁移，待支付禁止迁移并显示微信自付链接', async () => {
  const user = open()
  expect(await screen.findByText(/草稿不随账号迁移/)).toBeVisible()
  Object.assign(overview.current!, { state: 'paying', draft: undefined, actions: [], pay_url: 'https://pay.weixin.qq.com/' })
  await user.click(await button('刷新状态'))
  expect(await screen.findByText(/暂不能迁移/)).toBeVisible()
  expect(screen.getByText('前往微信支付')).toHaveAttribute('href', 'https://pay.weixin.qq.com/')
})

it('已支付二合一只按原单提交补件，不出现重复支付', async () => {
  Object.assign(draft, { kind: 'combined', state: 'refill', step: 4 })
  draft.form.icp_subject.base_info.type = 4
  draft.refs = { license: '42', subject: '2', subject_principal: '3', applet_principal: '4',
    subject_front: '5', subject_back: '6', applet_front: '7', applet_back: '8' }
  Object.assign(overview.current!, { kind: 'combined', state: 'refill', paid: true, auth_passed: true,
    actions: ['refill'], verification: 'verified', pay_url: 'https://pay.weixin.qq.com/' })
  const user = open()
  await user.click(await button('修改并重提'))
  expect(await screen.findByText(/修改认证资料不会影响已通过的认证/)).toBeVisible()
  expect(screen.queryByText('前往微信支付')).toBeNull()
  await user.click(await button('确认补件并重提'))
  await waitFor(() => expect(writes('actions')).toEqual([{ id: draft.id, revision: 7, action: 'refill' }]))
})

it('已支付结果未知时不能重发或强行结束，须确认微信未受理', async () => {
  Object.assign(overview.current!, { state: 'unknown', draft: undefined, paid: true, actions: ['resolve'], resolve_evidence: ['not_received'] })
  const user = open()
  await user.click(await button('核实结果'))
  const dialog = within(screen.getByRole('dialog'))
  const confirm = dialog.getByText('确认核实')
  expect(confirm).toBeDisabled()
  expect(dialog.queryByText(/原流程已结束/)).toBeNull()
  await user.click(dialog.getByLabelText(/微信未受理/))
  await user.click(confirm)
  await waitFor(() => expect(writes('actions')).toEqual([{ id: draft.id, revision: 7, action: 'resolve', confirm: true, evidence: 'not_received' }]))
})

it('取消失败的切步操作后，尚未保存的本地输入恢复自动保存', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  request.mockResolvedValueOnce(Response.json({ code: 502, message: '保存中断' }))
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'other@example.com' } })
  await user.click(await button('下一步'))
  await user.click(await button('取消本次操作'))
  await waitFor(() => expect(writes('draft')).toHaveLength(2), { timeout: 2000 })
  expect(writes('draft')[1]).toMatchObject({ step: 2, revision: 7 })
})

it('保存离开期间锁住弹窗，防止取消后仍跳转', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  let release!: (response: Response) => void
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { release = resolve }))
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'other@example.com' } })
  await user.click(screen.getByText('基本信息'))
  await user.click(await button('保存并离开'))
  expect(screen.getByText('继续编辑')).toBeDisabled()
  expect(screen.getByLabelText('关闭')).toBeDisabled()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog')).toBeVisible()
  release(ok({ ...draft, revision: 8 }))
  expect(await screen.findByText('打开版本')).toBeVisible()
})

it('仅查看时不能继续草稿和访问资料库，核验或支付链接不展示', async () => {
  overview.manage = false
  overview.view = false
  Object.assign(overview.current!, { state: 'paying', actions: [], pay_url: 'https://pay.weixin.qq.com/' })
  open()
  expect(await screen.findByText('仅可查看进度')).toBeVisible()
  expect(screen.queryByText(/前往微信支付|继续填写|资料库/)).toBeNull()
})

it('备案只读取对应字典，缺失的主体或证照先补充再核验', async () => {
  Object.assign(draft, { kind: 'icp', step: 4 })
  Object.assign(overview.current!, { kind: 'icp', actions: ['verify'] })
  const user = open()
  await user.click(await button('继续填写'))
  expect(screen.queryByText('发起管理员核验')).toBeNull()
  await user.click(await button('补充资料'))
  expect(await screen.findByLabelText('单位性质')).toBeVisible()
  await waitFor(() => expect(request.mock.calls.filter(([url]) => url.includes('/options?'))
    .map(([url]) => new URL(url, location.origin).searchParams.get('key')).sort()).toEqual(['certificates', 'districts', 'subjects']))
  expect(screen.queryByLabelText('认证主体类型')).toBeNull()
})

it('从实际账号深链进入工作空间资料库，再返回当前申请', async () => {
  const user = userEvent.setup()
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await screen.findByRole('link', { name: '资料库' }))
  expect(await screen.findByRole('tab', { name: '认证与备案资料库' })).toHaveAttribute('aria-selected', 'true')
  expect(location.pathname).toBe('/customers/tenants/7/filing-materials')
  await user.click(await screen.findByRole('link', { name: '返回小店' }))
  expect(await button('继续填写')).toBeVisible()
  expect(location.pathname).toBe(path + '/filing')
})

it('从资料库选择联系人，失败后原样保留 reuse 和版本', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  await user.click(await button('从资料库选择'))
  const choose = await button('选择')
  const [url] = request.mock.calls.find(([url]) => url.includes('/filing-materials?'))!
  const params = new URL(url, location.origin).searchParams
  expect(Object.fromEntries(params)).toMatchObject({ category: 'person', purpose: 'contact' })
  request.mockResolvedValueOnce(Response.json({ code: 502, message: '请重试' }))
  await user.click(choose)
  await user.click(await button('重试保存'))
  await waitFor(() => expect(writes('draft')).toHaveLength(2))
  expect(writes('draft')[0]).toMatchObject({ reuse: { contact: '9007199254741111' }, revision: 7 })
  expect(writes('draft')[1]).toEqual(writes('draft')[0])
})

it('慢保存期间修改后立即切步，串行推进版本并保留后一次输入', async () => {
  const user = open()
  await user.click(await button('继续填写'))
  let release!: (response: Response) => void
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { release = resolve }))
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'first@example.com' } })
  await waitFor(() => expect(writes('draft')).toHaveLength(1), { timeout: 2000 })
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'last@example.com' } })
  await user.click(await button('下一步'))
  expect(writes('draft')).toHaveLength(1)
  draft = { ...draft, revision: 8 }
  release(ok(draft))
  expect(await screen.findByLabelText('发票类型')).toBeVisible()
  expect(writes('draft').map(body => [body.revision, body.step, body.form.auth_data.contact_info.email]))
    .toEqual([[7, 2, 'first@example.com'], [8, 2, 'last@example.com'], [9, 3, 'last@example.com']])
  await user.selectOptions(screen.getByLabelText('发票类型'), '4')
  expect(screen.getByLabelText('企业电话')).toBeVisible()
})

it('删除草稿单独确认，仅删除当前申请，不删除资料', async () => {
  const user = open()
  await user.click(await button('删除草稿'))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText(/原件仍会保留/)).toBeVisible()
  await user.click(dialog.getByRole('button', { name: '删除草稿' }))
  await waitFor(() => expect(request.mock.calls.filter(([, init]) => init.method === 'DELETE').map(([url]) => url))
    .toEqual(['/api/admin/v1/authorizers/wxmini/filing/draft/9007199254740993?tenant_id=7&revision=7']))
})

it('草稿保存时会话失效，转到登录页，未保存弹窗不阻断会话处理', async () => {
  const user = userEvent.setup()
  render(<Providers><AppRoutes /></Providers>)
  await user.click(await button('继续填写'))
  request.mockResolvedValueOnce(Response.json({ code: 401, message: '登录过期' }))
    .mockResolvedValueOnce(Response.json({ code: 401, message: '登录过期' }))
  fireEvent.change(screen.getByLabelText('电子邮箱'), { target: { value: 'last@example.com' } })
  await user.click(await button('下一步'))
  await waitFor(() => expect(location.pathname).toBe('/login'))
  expect(screen.queryByText('离开当前申请？')).toBeNull()
})

it('二合一跨端接续旧草稿，按单位性质修正认证类型并保留已复用材料', async () => {
  Object.assign(draft, { kind: 'combined', step: 4 })
  draft.form.auth_data.customer_type = 1
  draft.form.auth_data.contact_info = { name: '张三', email: 'test@example.org' }
  draft.form.icp_subject.base_info = { name: '示例公司', type: 17, province: '10', city: '11', district: '12', address: '地址' }
  draft.form.icp_subject.organize_info = { certificate_type: 8, certificate_address: '地址', certificate_number: '****1234' }
  draft.refs = { license: '42', subject: '2', subject_principal: '3', applet_principal: '4',
    subject_front: '5', subject_back: '6', applet_front: '7', applet_back: '8' }
  Object.assign(overview.current!, { kind: 'combined', actions: ['verify'] })

  const user = open()
  await user.click(await button('继续填写'))
  await user.click(await button('核对主体'))
  expect(await screen.findByText('认证主体类型随单位性质确定 · 个体工商户')).toBeVisible()
  expect(screen.queryByLabelText('认证主体类型')).toBeNull()
  await user.click(await button('下一步'))
  await waitFor(() => expect(writes('draft').at(-1)).toMatchObject({ step: 2, form: {
    auth_data: { customer_type: 12 }, icp_subject: { organize_info: { certificate_number: '****1234' } },
  } }))
  expect(screen.getAllByText('已入库 · 已关联材料')).toHaveLength(4)
})

it('二合一尚未选择单位性质时不默认企业，单独认证保留主体选择', () => {
  expect(emptyForm('combined', overview.wechat).auth_data.customer_type).toBeUndefined()
  expect(emptyForm('auth', overview.wechat).auth_data.customer_type).toBe(1)
})

it.each([
  ['auth', 'closed_by_wechat', /原流程已结束/],
  ['icp', 'not_received', /微信未受理/],
] as const)('核实 %s 仅提供服务端允许的依据', async (kind, evidence, label) => {
  Object.assign(overview.current!, { kind, state: 'unknown', draft: undefined, actions: ['resolve'], resolve_evidence: [evidence] })
  const user = open()
  await user.click(await button('核实结果'))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getAllByRole('radio')).toHaveLength(1)
  await user.click(dialog.getByLabelText(label))
  await user.click(dialog.getByText('确认核实'))
  await waitFor(() => expect(writes('actions')).toEqual([{ id: draft.id, revision: 7, action: 'resolve', confirm: true, evidence }]))
})

it('更换兼任法人的主体负责人解除两份授权书，更换主体时解除居住证', () => {
  const f = emptyForm('combined', overview.wechat)
  f.icp_subject.principal_info = { name: '甲', certificate_number: '****5678' }
  const refs = { subject_authorization: '1', applet_authorization: '2', applet_front: '3', residence_permit: '4' }
  editPerson(f, refs, 'subject_principal', 'name', '乙')
  expect(refs).toEqual({ applet_front: '3', residence_permit: '4' })
  clearSubject(f, refs)
  expect(refs).toEqual({})
})

it.each(['姓名', '证件号码', '改为主体负责人'])('更改法人%s后立即解除两份授权书，保留其他证件', async field => {
  Object.assign(draft, { kind: 'icp', step: 2 })
  draft.form.icp_subject.legal_person_info = { name: '甲', certificate_number: '****5678' }
  draft.refs = { legal_person: '1', subject_authorization: '2', applet_authorization: '3', subject_front: '4' }
  overview.current!.kind = 'icp'
  const user = open()
  await user.click(await button('继续填写'))
  expect(screen.getAllByText('解除关联')).toHaveLength(3)
  if (field === '改为主体负责人') await user.click(screen.getByLabelText('法定代表人与主体负责人不同'))
  else fireEvent.change(screen.getAllByLabelText(field)[0], { target: { value: field === '姓名' ? '乙' : '987654' } })
  expect(screen.getAllByText('解除关联')).toHaveLength(1)
  if (field === '姓名') expect(screen.getAllByLabelText('证件号码')[0]).toHaveValue('')
})

it('先保存新手机号再解除证件关联，采用服务端掩码和清理后的引用', async () => {
  Object.assign(draft, { kind: 'icp', step: 2, refs: { subject_front: '71' } })
  overview.current!.kind = 'icp'
  const user = open()
  await user.click(await button('继续填写'))
  const mobile = () => screen.getAllByLabelText('联系电话')[0]
  fireEvent.change(mobile(), { target: { value: '13800005678' } })
  await user.click(await button('解除关联'))
  await waitFor(() => expect(mobile()).toHaveValue('****5678'))
  expect(screen.queryByText('解除关联')).toBeNull()
})
