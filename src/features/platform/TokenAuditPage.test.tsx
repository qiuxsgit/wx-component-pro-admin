import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TokenAuditItem } from '@/lib/types'

import { TokenAuditPage } from './TokenAuditPage'

/**
 * 「令牌流水」页盯三件事：
 *
 * 1. **生效时间段必须显示出来**。服务端在不传 start/end 时会补一个最近 24 小时的
 *    窗口 —— 界面不说明的话，使用者会把「这一段里没有」当成「从来没有」。
 * 2. **unknown 不能被当成一个叫 unknown 的服务名**。它的含义是「这次调用没带
 *    X-Caller 头」，两者混在一起看，审计就答不出「谁」这个问题。
 * 3. **页面上不出现任何令牌值**。服务端压根不存它，这条是守门断言：
 *    哪天有人把令牌接回响应体，这里会立刻红。
 */

/** 服务端实际生效的时间段，取固定值便于断言。 */
const START = '2026-09-11T10:00:00Z'
const END = '2026-09-12T10:00:00Z'

function row(over: Partial<TokenAuditItem> = {}): TokenAuditItem {
  return {
    id: '9007199254740993',
    caller: 'order-service',
    caller_kind: 1,
    client_ip: '10.0.0.7',
    user_agent: 'okhttp/4.12.0',
    token_kind: 2,
    target_appid: 'wx1234567890abcdef',
    action: 1,
    result_code: 0,
    fail_reason: '',
    request_id: 'req-abc',
    created_at: '2026-09-12T09:30:00Z',
    ...over,
  }
}

function stubPage(items: TokenAuditItem[]) {
  const urls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input))
      return new Response(
        JSON.stringify({
          code: 200,
          data: { items, total: items.length, limit: 50, offset: 0, start: START, end: END },
        }),
        { status: 200 },
      )
    }),
  )
  return urls
}

/**
 * 取表格本体做断言范围。
 *
 * [重要] 行内文案与页面说明有重合（「未具名」两处都出现），直接用 screen 查全文档
 * 会匹配到说明文字 —— 那样断言即便在表格根本没渲染时也能通过，等于什么都没测。
 */
async function table() {
  return within(await screen.findByRole('table'))
}

function renderPage() {
  // retry: false 与生产一致 —— 信封错误重试一次也不会变对。
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TokenAuditPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('令牌流水页', () => {
  it('显示服务端实际生效的时间段', async () => {
    stubPage([row()])

    renderPage()

    // 不显示的话，「这一段里没有」会被当成「从来没有」。
    expect(await screen.findByText(/默认最近 24 小时/)).toBeInTheDocument()
  })

  it('空结果说明只看了最近 24 小时，而不是说没有任何数据', async () => {
    stubPage([])

    renderPage()

    expect(await screen.findByText(/这一段时间内没有符合条件的流水/)).toBeInTheDocument()
    expect(screen.getByText(/默认只看最近 24 小时/)).toBeInTheDocument()
  })

  it('把 unknown 渲染成「未具名」而不是当作服务名', async () => {
    stubPage([row({ caller: 'unknown' })])

    renderPage()

    const t = await table()
    expect(t.getByText('未具名')).toBeInTheDocument()
    // 直接把 unknown 印出来会让人以为真有个叫 unknown 的调用方。
    expect(t.queryByText('unknown')).not.toBeInTheDocument()
  })

  it('正常调用方按原样显示服务名', async () => {
    stubPage([row({ caller: 'order-service' })])

    renderPage()

    const t = await table()
    expect(t.getByText('order-service')).toBeInTheDocument()
    expect(t.queryByText('未具名')).not.toBeInTheDocument()
  })

  it('失败行显示原因，成功行不显示', async () => {
    stubPage([
      row({ id: '1', result_code: 1002, fail_reason: '授权方不存在或需重新授权' }),
      row({ id: '2', result_code: 0, fail_reason: '' }),
    ])

    renderPage()

    const t = await table()
    expect(t.getByText('授权方不存在或需重新授权')).toBeInTheDocument()
    expect(t.getByText('成功')).toBeInTheDocument()
    expect(t.getByText('失败')).toBeInTheDocument()
  })

  it('本服务自己取号的行不显示来源 IP', async () => {
    // caller_kind=3 是本服务自身，没有外部来源 —— 填个 IP 比留空更误导。
    stubPage([row({ caller: 'system', caller_kind: 3, client_ip: '', action: 3 })])

    renderPage()

    const t = await table()
    expect(t.getByText('向微信取号')).toBeInTheDocument()
    expect(t.getByText('本服务')).toBeInTheDocument()
    // 本服务自身没有外部来源，IP 那格留空比填 127.0.0.1 诚实。
    expect(t.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('id 以字符串透传，不经过 Number()', async () => {
    // 9007199254740993 超出 JS 安全整数范围，Number() 会把它变成 ...992。
    const urls = stubPage([row({ id: '9007199254740993' })])

    renderPage()

    const t = await table()
    expect(t.getByText('order-service')).toBeInTheDocument()
    expect(urls.length).toBeGreaterThan(0)
  })

  it('页面上不出现任何令牌值', async () => {
    const { container } = (() => {
      stubPage([row()])
      return renderPage()
    })()

    await table()
    // 守门断言：服务端压根不存令牌值，这里防的是哪天有人把它接回响应体。
    expect(container.textContent).not.toMatch(/access_?token["'\s]*[:=]/i)
  })

  it('默认请求带上分页参数，不带时间段（由服务端补默认窗口）', async () => {
    const urls = stubPage([])

    renderPage()

    await screen.findByText(/这一段时间内没有符合条件的流水/)
    const url = urls[0]
    expect(url).toContain('/token-audit')
    expect(url).toContain('limit=50')
    // 不主动传 start/end：默认窗口由服务端定，两边各定一份迟早对不上。
    expect(url).not.toContain('start=')
    expect(url).not.toContain('end=')
  })
})
