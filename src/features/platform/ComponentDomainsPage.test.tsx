import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'

import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useComponentDomains } from '@/lib/queries'

import { ComponentDomainDialog } from './ComponentDomainDialog'
import { ComponentDomainsPage } from './ComponentDomainsPage'

const server = { testing: ['api.cn', 'video.cn'], published: ['api.cn', 'old.cn'] }
const business = { testing: ['shop.cn'], published: [] }
const empty = { testing: [], published: [] }
const ok = (data: unknown) => Response.json({ code: 200, data })
const fail = (code: number, message: string) => Response.json({ code, message })

function setup(handle?: (path: string, body: unknown) => Response | Promise<Response> | undefined) {
  const calls: string[] = []
  const writes: unknown[] = []
  let busy = false
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const path = input.split('/platform/domains/')[1]
    calls.push(busy ? 'overlap' : path)
    busy = true
    await Promise.resolve()
    busy = false
    const body = init.body && JSON.parse(String(init.body))
    if (body) writes.push(body)
    return handle?.(path, body) ?? ok({ ...(path === 'server' ? server : business), invalid: [] })
  })
  const user = userEvent.setup()
  render(<Providers><ComponentDomainsPage /></Providers>)
  return { user, calls, writes }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const button = (name: string | RegExp) => screen.findByRole('button', { name })

it('登记服务商域名时兼容 HTTPS 和 WSS，预览及提交只保留域名与显式端口', async () => {
  const { user, writes } = setup()
  await screen.findByText('api.cn')
  await user.click(await button('登记域名'))
  const input = screen.getByRole('textbox', { name: '域名' })
  await user.type(input, 'https://gateway.example.cn/path')
  expect(await button('确认登记')).toBeDisabled()
  await user.clear(input)
  await user.type(input, 'https://Gateway.example.cn/;gateway.example.cn;wss://ws.example.cn:443;api.cn')
  await user.click(screen.getByLabelText('测试版和全网发布版'))
  expect(within(await screen.findByRole('dialog')).getAllByText('gateway.example.cn、ws.example.cn:443')).toHaveLength(2)
  await user.click(await button('确认登记'))
  expect(writes).toEqual([{ action: 'add', domains: ['gateway.example.cn', 'ws.example.cn:443', 'api.cn'], include_published: true }])
})

it('两版忽略大小写和重复项，批量移除预览与提交一致且保留端口', async () => {
  const { user, writes } = setup((path, body) => path === 'server' && !body ? ok({
    testing: ['API.example.com:443', 'b.example.com', 'Api.example.com:443'],
    published: ['api.example.com:443', 'B.example.com', 'b.example.com'],
    invalid: [],
  }) : ok(empty))
  const table = within(await screen.findByRole('table'))
  expect(table.getAllByRole('row')).toHaveLength(3)
  expect(await button('发布至全网')).toBeDisabled()
  await user.click(table.getByLabelText('api.example.com:443'))
  await user.click(table.getByLabelText('b.example.com'))
  await user.click(await button('移除所选（2）'))
  await user.click(screen.getByLabelText('测试版和全网发布版'))
  expect(within(await screen.findByRole('dialog')).getAllByText('api.example.com:443、b.example.com')).toHaveLength(2)
  await user.click(await button('确认移除'))
  expect(writes).toEqual([{ action: 'delete', domains: ['api.example.com:443', 'b.example.com'], include_published: true }])
})

it('并集按结果编号，重新串行读取两类，搜索和勾选不裁剪发布快照，取消不提交', async () => {
  const { user, calls, writes } = setup(path => path === 'publish' ? fail(409, '两版快照已变化') : undefined)
  const table = within(await screen.findByRole('table'))
  expect(table.getAllByRole('row')).toHaveLength(4)
  expect(table.getByRole('row', { name: /3 old.cn .*未登记 已登记/ })).toBeVisible()
  await user.click(table.getByLabelText('video.cn'))
  await user.type(screen.getByRole('searchbox'), 'api')
  expect(table.getAllByRole('row')).toHaveLength(2)
  await user.click(await button('发布至全网'))
  const dialog = within(await screen.findByRole('dialog'))
  for (const name of ['video.cn', 'old.cn', 'shop.cn']) expect(dialog.getByText(name)).toBeVisible()
  expect(calls).toEqual(['server', 'business', 'server', 'business'])
  expect(dialog.getByText('取消')).toHaveFocus()
  await user.click(dialog.getByText('取消'))
  expect(writes).toHaveLength(0)
  await user.click(await button('发布至全网'))
  await user.click(await button('确认发布并移除 1 个域名'))
  expect(await screen.findByText(/两版快照已变化/)).toBeVisible()
  expect(writes).toEqual([{ server, business }])
})

it.each([
  [empty, '暂无登记域名'],
  [{ testing: [], published: null }, '微信未返回全网发布版'],
  [{ testing: [], published: ['old.cn'] }, '批量移除'],
])('两类一致、未知或将清空时禁止发布 %j', async (snapshot, title) => {
  setup(() => ok(snapshot))
  expect((await screen.findAllByText(new RegExp(title)))[0]).toBeVisible()
  expect(await button('发布至全网')).toBeDisabled()
})

it('部分失败保留逐类结果，重新发布先刷新并跳过已发布的一组', async () => {
  let sent = false
  const { user, writes } = setup(path => {
    if (path === 'publish') {
      sent = true
      return ok({ server: { status: 'published' }, business: { status: 'failed', message: '微信拒绝' } })
    }
    if (sent && path === 'server') return ok({ ...server, published: server.testing })
  })
  await screen.findByText('old.cn')
  await user.click(await button('发布至全网'))
  await user.click(await button(/确认发布并移除/))
  expect(await screen.findByText(/微信拒绝/)).toBeVisible()
  expect(screen.getByText('已发布')).toBeVisible()
  await user.click(await button('完成'))
  await user.click(await button('发布至全网'))
  expect(await screen.findByText('无变化，跳过')).toBeVisible()
  expect(await button('确认发布')).toBeEnabled()
  expect(writes).toHaveLength(1)
})

it('登记仅提交一次测试版，未知结果保留草稿且禁止直接重发', async () => {
  const { user, writes } = setup((_, body) => body ? fail(502, '结果待核实，无效域名 bad.cn') : undefined)
  await screen.findByText('api.cn')
  await user.click(await button('登记域名'))
  const input = screen.getByRole('textbox', { name: '域名' })
  await user.type(input, 'bad.cn;bad.cn')
  await user.click(await button('确认登记'))
  expect(await screen.findByText(/结果待核实.*bad.cn/)).toBeVisible()
  expect(input).toHaveValue('bad.cn;bad.cn')
  expect(await button('确认登记')).toBeDisabled()
  expect(writes).toEqual([{ action: 'add', domains: ['bad.cn'], include_published: false }])
})

it('覆盖前重读，冲突时保留输入且不写入', async () => {
  let reads = 0
  const { user, writes } = setup(path => path === 'server' && ++reads > 1 ? ok(empty) : undefined)
  await screen.findByText('api.cn')
  await user.click(await button('覆盖列表'))
  const input = screen.getByLabelText('完整域名列表')
  await user.type(input, ';new.cn')
  await user.click(await button('核对变更'))
  expect(await screen.findByText(/列表已变化/)).toBeVisible()
  expect(input).toHaveValue('api.cn\nvideo.cn;new.cn')
  expect(writes).toHaveLength(0)
})

it('业务域名下载按原名和原内容保存', async () => {
  const file = { file_name: 'verify.txt', file_content: ' abc\r\n' }
  const { user } = setup(path => path === 'business/confirm-file' ? ok(file) : undefined)
  const create = vi.fn((_blob: Blob) => 'blob:download')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = create
    static revokeObjectURL = vi.fn()
  })
  let name = ''
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download })
  await user.click(await screen.findByRole('tab', { name: /业务域名/ }))
  await user.click(await button('下载校验文件'))
  expect(name).toBe(file.file_name)
  const reader = new FileReader()
  const content = new Promise(resolve => { reader.onload = () => resolve(reader.result) })
  reader.readAsText(create.mock.calls[0]![0])
  expect(await content).toBe(file.file_content)
})

it('两版覆盖用完整原列表，必须二次确认，成功刷新列表', async () => {
  const { user, writes } = setup((_, body) => body ? ok({ testing: ['new.cn'], published: ['new.cn'] }) : undefined)
  await screen.findByText('api.cn')
  await user.type(screen.getByRole('searchbox'), 'api')
  await user.click(await button('覆盖列表'))
  const input = screen.getByLabelText('完整域名列表')
  expect(input).toHaveValue('api.cn\nvideo.cn')
  await user.clear(input)
  expect(await button('核对变更')).toBeDisabled()
  await user.type(input, 'new.cn')
  await user.click(screen.getByLabelText('测试版和全网发布版'))
  await user.click(await button('核对变更'))
  expect(writes).toHaveLength(0)
  expect(within(await screen.findByRole('dialog')).getByText(/old.cn/)).toBeVisible()
  await user.click(await button('确认覆盖'))
  expect(await screen.findByText(/服务器域名已更新至测试版和全网发布版/)).toBeVisible()
  expect(writes).toEqual([{ action: 'set', domains: ['new.cn'], include_published: true, expected: server }])
  expect(screen.getByText('new.cn')).toBeVisible()
})

it('未知写入后可主动刷新，已登记的域名不能重复提交', async () => {
  let saved = false
  const { user, writes } = setup((path, body) => {
    if (body) {
      saved = true
      return fail(502, '待核实')
    }
    if (saved && path === 'server') return ok({ ...server, testing: [...server.testing, 'new.cn'] })
  })
  await screen.findByText('api.cn')
  await user.click(await button('登记域名'))
  await user.type(screen.getByRole('textbox', { name: '域名' }), 'new.cn')
  await user.click(await button('确认登记'))
  await user.click(await button('刷新核对'))
  expect(await screen.findByText('无变化')).toBeVisible()
  expect(await button('确认登记')).toBeDisabled()
  expect(writes).toHaveLength(1)
})

it('统一发布完成后两类重新读取，取消待发布标记并回焦页签', async () => {
  let sent = false
  const { user, calls } = setup(path => {
    if (path === 'publish') {
      sent = true
      return ok({ server: { status: 'published' }, business: { status: 'published' } })
    }
    if (sent) return ok(empty)
  })
  await screen.findByText('api.cn')
  await user.click(await button('发布至全网'))
  await user.click(await button(/确认发布并移除/))
  expect(await screen.findByText(/两版已核对一致/)).toBeVisible()
  expect(screen.queryByText('待发布')).toBeNull()
  expect(await button('发布至全网')).toBeDisabled()
  expect(calls.slice(-3)).toEqual(['publish', 'server', 'business'])
  expect(await screen.findByRole('tab', { selected: true })).toHaveFocus()
})

it('写入超时后关闭弹窗会重新核对，核对失败不能用旧快照登记、覆盖或发布', async () => {
  let finish!: (response: Response) => void
  const pending = new Promise<Response>(resolve => { finish = resolve })
  let reads = 0
  const { user, writes } = setup((path, body) => {
    if (body) return fail(502, '写入超时，待核实')
    if (path !== 'server') return
    if (++reads === 2) return pending
    if (reads === 3) return ok({ ...server, testing: [...server.testing, 'new.cn'] })
  })
  await screen.findByText('api.cn')
  await user.click(await button('登记域名'))
  await user.type(screen.getByRole('textbox', { name: '域名' }), 'new.cn')
  await user.click(await button('确认登记'))
  await screen.findByText(/写入超时/)
  await user.keyboard('{Escape}')
  expect(await button('登记域名')).toBeDisabled()
  expect(await button('发布至全网')).toBeDisabled()
  finish(fail(502, '核对失败'))
  await screen.findByText('核对失败')
  expect(await button('登记域名')).toBeDisabled()
  expect(screen.queryByRole('button', { name: '覆盖列表' })).toBeNull()
  await user.click(await button('刷新'))
  await screen.findByText('new.cn')
  await user.click(await button('登记域名'))
  await user.type(screen.getByRole('textbox', { name: '域名' }), 'new.cn')
  expect(await screen.findByText('无变化')).toBeVisible()
  expect(await button('确认登记')).toBeDisabled()
  expect(writes).toHaveLength(1)
})

it('就地登记写入超时后返回选择，重新读取该类域名', async () => {
  function Picker() {
    const query = useComponentDomains('business')
    const [editing, setEditing] = useState(true)
    if (!query.isSuccess) return null
    if (!editing) return <span>{query.data.testing?.join('、')}</span>
    return <Dialog open><DialogContent>
      <ComponentDomainDialog inline kind="business" operation="add" snapshot={query.data}
        initialValues={['new.cn']} onClose={() => setEditing(false)} onSaved={vi.fn()} />
    </DialogContent></Dialog>
  }

  let saved = false
  const api = vi.fn(async (_url: string, init: RequestInit) => {
    if (init.body) {
      saved = true
      throw new Error('timeout')
    }
    return ok({ ...business, testing: saved ? ['shop.cn', 'new.cn'] : ['shop.cn'] })
  })
  vi.stubGlobal('fetch', api)
  const user = userEvent.setup()
  render(<Providers><Picker /></Providers>)
  await user.click(await button('确认登记'))
  await screen.findByText(/请先刷新核对结果/)
  await user.click(await button('返回选择'))
  expect(await screen.findByText('shop.cn、new.cn')).toBeVisible()
  expect(api.mock.calls.map(([, init]) => init.method)).toEqual(['GET', 'POST', 'GET'])
})
