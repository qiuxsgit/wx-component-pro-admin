import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { PhoneDisplay, PhoneDisplayScope } from './PhoneDisplay'

const accountId = '9007199254740993'
const fullPhone = '19958000001'
const maskedPhone = '199****0001'

function response(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

function phones(scope: string) {
  return (
    <PhoneDisplayScope key={scope}>
      <div aria-label="所有者" role="group">
        <PhoneDisplay accountId={accountId} maskedPhone={maskedPhone} />
      </div>
      <div aria-label="成员" role="group">
        <PhoneDisplay accountId={accountId} maskedPhone={maskedPhone} />
      </div>
    </PhoneDisplayScope>
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('仅在用户点击的位置显示号码，每次重新展开都请求审计接口', async () => {
  const user = userEvent.setup()
  const fetchPhone = vi.fn(async () => response({ code: 200, data: { phone: fullPhone } }))
  vi.stubGlobal('fetch', fetchPhone)
  render(phones('detail'))
  const owner = within(screen.getByRole('group', { name: '所有者' }))
  const member = within(screen.getByRole('group', { name: '成员' }))
  expect(owner.getByText(maskedPhone)).toBeInTheDocument()
  expect(fetchPhone).not.toHaveBeenCalled()

  await user.click(owner.getByRole('button', { name: '查看完整手机号' }))
  expect(await owner.findByText(fullPhone)).toBeInTheDocument()
  expect(member.getByText(maskedPhone)).toBeInTheDocument()
  expect(fetchPhone).toHaveBeenCalledWith(
    '/api/admin/v1/accounts/9007199254740993/phone',
    expect.objectContaining({ method: 'POST' }),
  )

  await user.click(member.getByRole('button', { name: '查看完整手机号' }))
  expect(await member.findByText(fullPhone)).toBeInTheDocument()
  expect(owner.getByText(maskedPhone)).toBeInTheDocument()
  await user.click(member.getByRole('button', { name: '隐藏完整手机号' }))
  expect(member.getByText(maskedPhone)).toBeInTheDocument()
  await user.click(member.getByRole('button', { name: '查看完整手机号' }))
  expect(await member.findByText(fullPhone)).toBeInTheDocument()
  expect(fetchPhone).toHaveBeenCalledTimes(3)
})

it('审计写入失败时只显示脱敏号码和重试提示', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('fetch', vi.fn(async () => response({ code: 500, message: '审计写入失败' })))
  render(
    <PhoneDisplayScope>
      <PhoneDisplay accountId={accountId} maskedPhone={maskedPhone} />
    </PhoneDisplayScope>,
  )
  await user.click(screen.getByRole('button', { name: '查看完整手机号' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('请重试')
  expect(screen.getByText(maskedPhone)).toBeInTheDocument()
  expect(screen.queryByText(fullPhone)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '查看完整手机号' })).toBeEnabled()
})

it('切换页面范围时取消等待，迟到的响应不会出现在新页面', async () => {
  const user = userEvent.setup()
  let reply: (value: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => { reply = resolve })
  const fetchPhone = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => pending)
  vi.stubGlobal('fetch', fetchPhone)
  const page = render(phones('page=1'))

  await user.click(screen.getAllByRole('button', { name: '查看完整手机号' })[0])
  const signal = fetchPhone.mock.calls[0][1]?.signal
  page.rerender(phones('page=2'))
  expect(signal?.aborted).toBe(true)
  await act(async () => { reply(response({ code: 200, data: { phone: fullPhone } })) })
  expect(screen.queryByText(fullPhone)).not.toBeInTheDocument()
  expect(screen.getAllByText(maskedPhone)).toHaveLength(2)
})

it('同一行换成另一账号时，旧账号的迟到响应不会显示', async () => {
  const user = userEvent.setup()
  let reply: (value: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => { reply = resolve })
  vi.stubGlobal('fetch', vi.fn(() => pending))
  const number = (id: string, mask: string) => (
    <PhoneDisplayScope><PhoneDisplay accountId={id} maskedPhone={mask} /></PhoneDisplayScope>
  )
  const page = render(number(accountId, maskedPhone))

  await user.click(screen.getByRole('button', { name: '查看完整手机号' }))
  page.rerender(number('9007199254740994', '199****0002'))
  await act(async () => { reply(response({ code: 200, data: { phone: fullPhone } })) })

  expect(screen.getByText('199****0002')).toBeInTheDocument()
  expect(screen.queryByText(fullPhone)).not.toBeInTheDocument()
})
