import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { AccountAuditsPage } from './AccountAuditsPage'
import { AccountVersionsPage } from './AccountVersionsPage'
import { AuditScreenshots } from './AuditScreenshots'

const appid = 'wxmini0001'
const versionId = '9007199254740997'
const auditId = '9007199254740995'
const path = `/api/admin/v1/authorizers/${appid}/versions/${versionId}/audits/${auditId}/screenshots`
const ready = (position: number, suffix = '') => ({
  position, status: 'ready',
  preview_url: `https://storage.test/preview-${position}${suffix}`,
  fetch_url: `https://storage.test/download-${position}${suffix}`,
})
const ok = (data: unknown) => Response.json({ code: 200, data })
const results = (...items: unknown[]) => ok({ items })
const post = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
const button = (name: string) => screen.getByRole('button', { name })

function renderPage(page: 'audits' | 'versions', count: number, reason = '') {
  const record = {
    id: versionId, authorizer_appid: appid, audit_id: auditId, stage: 'audit_fail', template_id: '3',
    user_version: '2.0.0', user_desc: '', note: '', created_at: '2026-10-15T00:00:00Z',
    auto_release: false, auto_release_status: 'none', audit_reason: reason,
    audit_screenshot: 'private-material', audit_screenshot_count: count,
  }
  const calls = vi.fn(async (url: string, _init: RequestInit) => {
    if (url.endsWith('/slots')) return ok({ trial: record, auditing: null, approved: null, released: null })
    if (/\/(versions|audits)\?/.test(url)) return ok({ items: [record], total: 1, offset: 0, limit: 20 })
    return results(ready(1))
  })
  vi.stubGlobal('fetch', calls)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/accounts/${appid}/${page}`]}>
        <Routes>
          <Route path="/accounts/:appid/versions" element={<AccountVersionsPage />} />
          <Route path="/accounts/:appid/audits" element={<AccountAuditsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, screenshots: () => calls.mock.calls.filter(([url]) => url.includes('/screenshots')) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('没有可见截图时保留文字反馈，不渲染素材 ID、原因里的图片或截图入口', async () => {
  const reason = '反馈 <img src="invalid">'
  const { screenshots } = renderPage('versions', 0, reason)
  expect(await screen.findByRole('table')).toHaveTextContent(reason)
  expect(screen.getByRole('region', { name: '体验版' })).toHaveTextContent(reason)
  expect(screen.queryByText(/media_id/)).toBeNull()
  expect(screen.queryByText(/private-material|审核截图/)).toBeNull()
  expect(document.querySelector('img')).toBeNull()
  expect(screenshots()).toHaveLength(0)
})

it('审核记录纯图只显示数量，展开才补建，查询按账号、版本和审核单隔离', async () => {
  const { screenshots, client } = renderPage('audits', 1)
  await screen.findByRole('table')
  expect(screen.queryByText(/media_id/)).toBeNull()
  expect(screenshots()).toHaveLength(0)
  fireEvent.click(button('审核截图（1）'))
  expect(await screen.findByAltText('审核截图 1')).toHaveAttribute('src', ready(1).preview_url)
  expect(screenshots()).toEqual([[`${path}/ensure`, expect.objectContaining(post)]])
  const keys = client.getQueryCache().getAll().map(query => query.queryKey)
  expect(keys).toContainEqual(expect.arrayContaining([appid, versionId, auditId]))
})

it('体验版纯图直接加载，版本记录单独展开', async () => {
  const { screenshots } = renderPage('versions', 1)
  const card = within(await screen.findByRole('region', { name: '体验版' }))
  expect(await card.findByAltText('审核截图 1')).toHaveAttribute('src', ready(1).preview_url)
  const list = within(screen.getByRole('table'))
  expect(list.queryByAltText('审核截图 1')).toBeNull()
  expect(screenshots()).toHaveLength(1)
  fireEvent.click(list.getByRole('button', { name: '审核截图（1）' }))
  expect(await list.findByAltText('审核截图 1')).toHaveAttribute('src', ready(1).preview_url)
  expect(screenshots().map(([url]) => url)).toEqual([`${path}/ensure`, `${path}/ensure`])
})

const props = { base: appid, versionId, auditId, count: 1 }
const pending = { position: 2, status: 'pending' }
const denied = () => Response.json({ code: 403, subCode: 40301 })
const image = () => new Response('image', { headers: { 'Content-Type': 'image/png' } })
const thumb = (position = 1) => screen.getByAltText(`审核截图 ${position}`)
const preview = () => within(screen.getByRole('dialog')).getByRole('img')
const tick = async (ms: number) => { await act(() => vi.advanceTimersByTimeAsync(ms)) }

function fixture() {
  const requests = vi.fn(async (_url: string, _init: RequestInit) => results(ready(1)))
  vi.stubGlobal('fetch', requests)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const show = (options = {}) => <QueryClientProvider client={client}><AuditScreenshots {...props} {...options} /></QueryClientProvider>
  return { requests, show, client }
}

it('失败图按原位置重试，其他图可预览，只有一张就绪图不翻页', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results({ position: 1, status: 'failed' }, ready(2)))
    .mockResolvedValueOnce(results(ready(1), ready(2)))
  render(show({ count: 2 }))
  fireEvent.click(await screen.findByAltText('审核截图 2'))
  expect(preview()).toHaveAttribute('src', ready(2).preview_url)
  expect(screen.queryByText(/上一张|下一张/)).toBeNull()
  fireEvent.click(button('关闭'))
  expect(screen.getByText('获取失败')).toBeVisible()
  fireEvent.click(button('重试'))
  expect(await screen.findByAltText('审核截图 1')).toBeVisible()
  expect(requests.mock.calls[1]).toEqual([`${path}/1/retry`, expect.objectContaining(post)])
})

it('就绪图签发失败不影响其他图，每次手动重试只 GET 本地状态', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  const unsigned = { position: 1, status: 'ready' }
  requests.mockResolvedValueOnce(results(unsigned, ready(2))).mockResolvedValueOnce(results(unsigned, ready(2)))
    .mockResolvedValueOnce(results(ready(1), ready(2)))
  render(show({ count: 2 }))
  await tick(10)
  for (let attempt = 0; attempt < 2; attempt++) {
    expect(thumb(2)).toBeVisible()
    expect(screen.queryByAltText('审核截图 1')).toBeNull()
    fireEvent.click(button('重试'))
    await tick(10)
  }
  expect(requests.mock.calls.slice(1)).toEqual(Array(2).fill([path, expect.objectContaining({ method: 'GET' })]))
  expect(thumb()).toHaveAttribute('src', ready(1).preview_url)
})

it('仅展开时每两秒 GET 本地状态，30 秒后停止，刷新后收起取消轮询', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  requests.mockImplementation(async () => results({ position: 1, status: 'pending' }))
  render(show({ collapsible: true }))
  await tick(4000)
  expect(requests).not.toHaveBeenCalled()
  fireEvent.click(button('审核截图（1）'))
  await tick(1999)
  expect(screen.getByText('获取中')).toBeVisible()
  expect(requests).toHaveBeenCalledTimes(1)
  await tick(1)
  expect(requests).toHaveBeenCalledTimes(2)
  await tick(28_000)
  const total = requests.mock.calls.length
  expect(total).toBeGreaterThanOrEqual(15)
  expect(total).toBeLessThanOrEqual(16)
  expect(button('刷新')).toBeVisible()
  await tick(5000)
  expect(requests).toHaveBeenCalledTimes(total)
  fireEvent.click(button('刷新'))
  await tick(10)
  expect(requests).toHaveBeenCalledTimes(total + 1)
  fireEvent.click(button('审核截图（1）'))
  await tick(5000)
  expect(requests).toHaveBeenCalledTimes(total + 1)
  for (const call of requests.mock.calls.slice(1)) expect(call).toEqual([path, expect.objectContaining({ method: 'GET' })])
})

it('切换账号取消补建，迟到的旧图不显示，审核单或可见性变化即清空预览', async () => {
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { rerender } = render(show())
  await waitFor(() => expect(requests).toHaveBeenCalledOnce())
  rerender(show({ base: 'wx-next' }))
  await screen.findByAltText('审核截图 1')
  expect(requests.mock.calls[0][1].signal?.aborted).toBe(true)
  await act(async () => finish(results(ready(1, '-old'))))
  expect(thumb()).toHaveAttribute('src', ready(1).preview_url)
  fireEvent.click(thumb())
  expect(preview()).toBeVisible()
  rerender(show({ base: 'wx-next', auditId: '99' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  expect(requests.mock.calls[2][0]).toContain(`/wx-next/versions/${versionId}/audits/99/screenshots/ensure`)
  rerender(show({ base: 'wx-next', auditId: '99', count: 0 }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.querySelector('img')).toBeNull()
})

it('预览跟随位置，不因前一张图就绪而错位', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results({ position: 1, status: 'pending' }, ready(2)))
    .mockResolvedValueOnce(results(ready(1), ready(2)))
  render(show({ count: 2 }))
  await tick(10)
  fireEvent.click(thumb(2))
  await tick(2020)
  expect(preview()).toHaveAttribute('src', ready(2).preview_url)
  expect(button('上一张')).toBeEnabled()
  await tick(4000)
  expect(requests).toHaveBeenCalledTimes(2)
})

it('续签后的预览和缩略图更新为新地址，二次失败不重复请求', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1))).mockResolvedValueOnce(results(ready(1, '-new')))
  render(show())
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-new').preview_url))
  expect(thumb()).toHaveAttribute('src', ready(1, '-new').preview_url)
  fireEvent.error(thumb())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('获取失败')).toBeVisible()
  expect(requests).toHaveBeenCalledTimes(2)
})

it('收起时取消未完成的轮询，迟到结果不复用', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockResolvedValueOnce(results(ready(1), pending))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  render(show({ count: 2, collapsible: true }))
  fireEvent.click(button('审核截图（2）'))
  await tick(2010)
  fireEvent.click(button('审核截图（2）'))
  expect(requests.mock.calls[1][1].signal?.aborted).toBe(true)
  await act(async () => finish(results(ready(1, '-old'), ready(2))))
  await tick(5000)
  expect(document.querySelector('img')).toBeNull()
  expect(requests).toHaveBeenCalledTimes(2)
})

it('补建返回 404 时清空同单的预览，不影响其他审核单', async () => {
  const { requests, client } = fixture()
  requests.mockResolvedValueOnce(results(ready(1))).mockResolvedValueOnce(results(ready(1, '-other')))
    .mockResolvedValueOnce(Response.json({ code: 404, subCode: 40401 }))
  render(<QueryClientProvider client={client}>
    <AuditScreenshots {...props} />
    <AuditScreenshots {...props} collapsible />
    <AuditScreenshots {...props} auditId="99" />
  </QueryClientProvider>)
  await waitFor(() => expect(screen.getAllByAltText('审核截图 1')).toHaveLength(2))
  const toggle = button('审核截图（1）')
  fireEvent.click(screen.getAllByAltText('审核截图 1')[0])
  expect(preview()).toBeVisible()
  fireEvent.click(toggle)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(thumb()).toHaveAttribute('src', ready(1, '-other').preview_url)
  expect(screen.getAllByText('无权查看截图')).toHaveLength(2)
})

it('单图重试受限时原位显示失败原因，其他图和重试入口仍可用', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results({ position: 1, status: 'failed' }, ready(2)))
    .mockResolvedValueOnce(Response.json({ code: 429, message: '请稍后再重试截图' }))
  render(show({ count: 2 }))
  fireEvent.click(await screen.findByRole('button', { name: '重试' }))
  expect(await screen.findByText('请稍后再重试截图')).toBeVisible()
  expect(button('重试')).toBeEnabled()
  expect(thumb(2)).toBeVisible()
  expect(screen.queryByText('刷新')).toBeNull()
})

it('缩略图和预览同时报错只续签一次，返回同一地址也重载，再失败不循环', async () => {
  const { requests, show } = fixture()
  render(show())
  const original = await screen.findByAltText('审核截图 1')
  fireEvent.click(original)
  const current = preview()
  act(() => {
    current.dispatchEvent(new Event('error'))
    original.dispatchEvent(new Event('error'))
  })
  await waitFor(() => expect(thumb()).not.toBe(original))
  expect(preview()).not.toBe(current)
  fireEvent.error(preview())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('获取失败')).toBeVisible()
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, path])
})

it.each(['network', '500'])('续签失败 %s 关闭坏图且不影响另一张，手动重试仅 GET', async failure => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1), ready(2)))
  if (failure === 'network') requests.mockRejectedValueOnce(new TypeError('network'))
  else requests.mockResolvedValueOnce(Response.json({ code: 500 }))
  requests.mockRejectedValueOnce(new TypeError('retry failed'))
    .mockResolvedValueOnce(results(ready(1, '-new'), ready(2)))
  render(show({ count: 2 }))
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.error(preview())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.queryByAltText('审核截图 1')).toBeNull()
  expect(thumb(2)).toBeVisible()
  fireEvent.click(button('重试'))
  expect(screen.queryByAltText('审核截图 1')).toBeNull()
  fireEvent.click(await screen.findByRole('button', { name: '重试' }))
  expect(await screen.findByAltText('审核截图 1')).toHaveAttribute('src', ready(1, '-new').preview_url)
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, path, path, path])
})

it('换图重置缩放，下载当前图，签名失败只续签一次且不转发会话，释放对象 URL', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1), ready(2)))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(results(ready(1), ready(2, '-new')))
    .mockResolvedValueOnce(image())
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const release = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = () => 'blob:download'
    static revokeObjectURL = release
  })
  render(show({ count: 2 }))
  await tick(10)
  fireEvent.click(thumb())
  const initial = preview().style.cssText
  fireEvent.click(button('放大'))
  expect(preview().style.cssText).not.toEqual(initial)
  fireEvent.click(button('下一张'))
  expect(preview().style.cssText).toEqual(initial)
  expect(preview()).toHaveAttribute('src', ready(2).preview_url)
  fireEvent.click(button('下载'))
  await tick(10)
  expect(requests.mock.calls.slice(1).map(([url]) => url)).toEqual([ready(2).fetch_url, path, ready(2, '-new').fetch_url])
  for (const index of [1, 3]) expect(requests.mock.calls[index][1]).toMatchObject({ credentials: 'omit', redirect: 'error' })
  expect(clicked.mock.instances[0]).toMatchObject({ href: 'blob:download', download: expect.stringContaining('2.png') })
  await tick(1000)
  expect(release).toHaveBeenCalledWith('blob:download')
  fireEvent.click(button('上一张'))
  expect(preview()).toHaveAttribute('src', ready(1).preview_url)
})

it('关闭预览取消下载，迟到的文件不保存也不续签', async () => {
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockResolvedValueOnce(results(ready(1))).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(show())
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.click(button('下载'))
  await waitFor(() => expect(requests).toHaveBeenCalledTimes(2))
  fireEvent.click(button('关闭'))
  expect(requests.mock.calls[1][1].signal?.aborted).toBe(true)
  await act(async () => finish(image()))
  expect(clicked).not.toHaveBeenCalled()
  expect(requests).toHaveBeenCalledTimes(2)
})

it('补建挂起 30 秒中止请求，刷新可重新补建，迟到响应不覆盖新图', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  render(show())
  await tick(30_000)
  expect(requests.mock.calls[0][1].signal?.aborted).toBe(true)
  fireEvent.click(button('刷新'))
  await tick(10)
  expect(requests.mock.calls[1][0]).toBe(`${path}/ensure`)
  await act(async () => finish(results({ position: 1, status: 'failed' })))
  await tick(10)
  expect(thumb()).toBeVisible()
})

it('单图重试挂起 30 秒中止并允许再次重试', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results({ position: 1, status: 'failed' }))
    .mockImplementationOnce(() => new Promise(() => {}))
  render(show())
  await tick(10)
  fireEvent.click(button('重试'))
  await tick(30_010)
  expect(requests.mock.calls[1][1].signal?.aborted).toBe(true)
  expect(button('重试')).toBeEnabled()
  fireEvent.click(button('重试'))
  await tick(10)
  expect(thumb()).toBeVisible()
})

it('迟到的旧补建不能覆盖同单另一入口的重试结果或阻止轮询', async () => {
  vi.useFakeTimers()
  const { requests, client } = fixture()
  let finish!: (response: Response) => void
  const failed = { position: 1, status: 'failed' }
  requests.mockResolvedValueOnce(results(failed))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce(results({ position: 1, status: 'pending' }))
  render(<QueryClientProvider client={client}>
    <AuditScreenshots {...props} />
    <AuditScreenshots {...props} collapsible />
  </QueryClientProvider>)
  await tick(10)
  fireEvent.click(button('审核截图（1）'))
  await tick(10)
  fireEvent.click(button('重试'))
  await tick(10)
  await act(async () => finish(results(failed)))
  await tick(2100)
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, `${path}/ensure`, `${path}/1/retry`, path])
  expect(screen.getAllByAltText('审核截图 1')).toHaveLength(2)
})

it('重试响应丢失后 GET 核对本地状态，不重复写入', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results({ position: 1, status: 'failed' }))
    .mockRejectedValueOnce(new TypeError('network'))
  render(show())
  fireEvent.click(await screen.findByRole('button', { name: '重试' }))
  expect(await screen.findByAltText('审核截图 1')).toBeVisible()
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, `${path}/1/retry`, path])
})

it('其他图轮询时已就绪缩略图和预览地址保持稳定', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1), pending))
    .mockResolvedValueOnce(results(ready(1, '-new'), ready(2)))
  render(show({ count: 2 }))
  await tick(10)
  fireEvent.click(thumb())
  await tick(2010)
  expect(thumb(2)).toBeInTheDocument()
  expect(thumb()).toHaveAttribute('src', ready(1).preview_url)
  expect(preview()).toHaveAttribute('src', ready(1).preview_url)
})

it('续签的新图加载成功后可处理下一次独立过期，连续失败则只刷新一次', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1))).mockResolvedValueOnce(results(ready(1, '-a')))
    .mockResolvedValueOnce(results(ready(1, '-b')))
  render(show())
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-a').preview_url))
  const loaded = preview()
  fireEvent.load(loaded)
  expect(preview()).toBe(loaded)
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-b').preview_url))
  fireEvent.error(preview())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, path, path])
})

it('缩略图单独续签成功后，首次预览遇到独立过期可再续签一次', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1))).mockResolvedValueOnce(results(ready(1, '-thumbnail')))
    .mockResolvedValueOnce(results(ready(1, '-preview')))
  render(show())
  fireEvent.error(await screen.findByAltText('审核截图 1'))
  await waitFor(() => expect(thumb()).toHaveAttribute('src', ready(1, '-thumbnail').preview_url))
  fireEvent.load(thumb())
  fireEvent.click(thumb())
  expect(preview()).toHaveAttribute('src', ready(1, '-thumbnail').preview_url)
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-preview').preview_url))
  fireEvent.error(preview())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, path, path])
})

it('续签期间已关闭的预览没有尝试新地址，再次打开时可独立续签', async () => {
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockResolvedValueOnce(results(ready(1)))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce(results(ready(1, '-preview')))
  render(show())
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.error(preview())
  fireEvent.click(button('关闭'))
  await act(async () => finish(results(ready(1, '-thumbnail'))))
  await waitFor(() => expect(thumb()).toHaveAttribute('src', ready(1, '-thumbnail').preview_url))
  fireEvent.load(thumb())
  fireEvent.click(thumb())
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-preview').preview_url))
  expect(requests).toHaveBeenCalledTimes(3)
})

it('预览连续加载失败时，缩略图成功不能触发重复续签', async () => {
  const { requests, show } = fixture()
  requests.mockResolvedValueOnce(results(ready(1))).mockResolvedValueOnce(results(ready(1, '-a')))
  render(show())
  fireEvent.click(await screen.findByAltText('审核截图 1'))
  fireEvent.error(preview())
  await waitFor(() => expect(preview()).toHaveAttribute('src', ready(1, '-a').preview_url))
  fireEvent.load(thumb())
  fireEvent.error(preview())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests).toHaveBeenCalledTimes(2)
})

it('同单卡片与表格共同展开时只读一次本地状态', async () => {
  vi.useFakeTimers()
  const { requests, client } = fixture()
  requests.mockImplementation(async () => results(ready(1), pending))
  render(<QueryClientProvider client={client}>
    <AuditScreenshots {...props} count={2} />
    <AuditScreenshots {...props} count={2} collapsible />
  </QueryClientProvider>)
  await tick(500)
  fireEvent.click(button('审核截图（2）'))
  await tick(3000)
  expect(requests.mock.calls.map(([url]) => url)).toEqual([`${path}/ensure`, `${path}/ensure`, path])
})

it('同单双入口任一撤权，关闭另一处的预览并取消下载与轮询，迟到的响应不恢复图片', async () => {
  vi.useFakeTimers()
  const { requests, client } = fixture()
  let download!: (response: Response) => void
  let poll!: (response: Response) => void
  requests.mockResolvedValueOnce(results(ready(1), pending)).mockResolvedValueOnce(results(ready(1), pending))
    .mockImplementationOnce(() => new Promise(resolve => { download = resolve }))
    .mockImplementationOnce(() => new Promise(resolve => { poll = resolve }))
    .mockResolvedValueOnce(denied())
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<QueryClientProvider client={client}>
    <AuditScreenshots {...props} count={2} />
    <AuditScreenshots {...props} count={2} collapsible />
  </QueryClientProvider>)
  await tick(10)
  fireEvent.click(button('审核截图（2）'))
  await tick(10)
  const [card, row] = screen.getAllByAltText('审核截图 1')
  fireEvent.click(card)
  fireEvent.click(button('下载'))
  await tick(2010)
  fireEvent.error(row)
  await tick(10)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getAllByText('无权查看截图')).toHaveLength(2)
  expect(requests.mock.calls[2][1].signal?.aborted).toBe(true)
  expect(requests.mock.calls[3][1].signal?.aborted).toBe(true)
  await act(async () => { download(image()); poll(results(ready(1), ready(2))) })
  await tick(5000)
  expect(document.querySelector('img')).toBeNull()
  expect(clicked).not.toHaveBeenCalled()
  expect(requests).toHaveBeenCalledTimes(5)
})

it('下载续签被拒绝时停止在途轮询，迟到响应不恢复图片', async () => {
  vi.useFakeTimers()
  const { requests, show } = fixture()
  let finish!: (response: Response) => void
  requests.mockResolvedValueOnce(results(ready(1), pending))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce(new Response(null, { status: 403 })).mockResolvedValueOnce(denied())
  render(show({ count: 2 }))
  await tick(10)
  fireEvent.click(thumb())
  await tick(2010)
  fireEvent.click(button('下载'))
  await tick(10)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests.mock.calls[1][1].signal?.aborted).toBe(true)
  await act(async () => finish(results(ready(1), ready(2))))
  await tick(5000)
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText('无权查看截图')).toBeVisible()
})
