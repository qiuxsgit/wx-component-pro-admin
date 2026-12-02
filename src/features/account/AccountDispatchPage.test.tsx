import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccountDispatchPage } from './AccountDispatchPage'

/**
 * 「事件下推」页的三态（设计 §13 点名要覆盖的）：未配置 / 已配置 / 刚生成密钥。
 *
 * 三态之所以值得单测：它们的区别不在「加载中 vs 加载好」，而在**服务端回了 null
 * 也是一种正常状态**。写成 isError 分支的话，一个还没配下推的账号打开这页会看到
 * 一条报错 —— 而那恰恰是最常见的初始状态。
 *
 * 另外钉住「明文密钥只出现在生成的那一次」：它是本轮唯一一处刻意返回明文的地方，
 * 边界写错就是一次泄露。
 */

const APPID = 'wx1234567890abcdef'

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useParams: () => ({ appid: APPID }) }
})

/** 已配置状态下服务端会回的那份配置。 */
const configured = {
  authorizer_appid: APPID,
  url: 'https://downstream.example/wx',
  secret_masked: 'wxc_ep_9f2b••••••••3c7a',
  enabled: true,
  created_at: '2026-08-17T10:00:00Z',
  updated_at: '2026-08-17T10:00:00Z',
}

const PLAINTEXT_SECRET =
  'wxc_ep_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'

/**
 * 按「方法 + 路径」分派的 fetch 桩。
 * 未登记的调用一律 404 信封，免得测试悄悄依赖了没写的端点。
 */
function stubApi(handlers: Record<string, () => unknown>) {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      calls.push(`${method} ${url}`)
      for (const [key, make] of Object.entries(handlers)) {
        const [wantMethod, wantPath] = key.split(' ')
        if (method === wantMethod && url.endsWith(wantPath)) {
          return new Response(JSON.stringify({ code: 200, data: make() }), { status: 200 })
        }
      }
      return new Response(JSON.stringify({ code: 404, message: `未登记的桩 ${method} ${url}` }), {
        status: 200,
      })
    }),
  )
  return calls
}

function renderPage() {
  // retry: false 与生产一致 —— 信封错误重试一次也不会变对。
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AccountDispatchPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('事件下推页', () => {
  it('未配置时渲染空表单，不当成加载失败', async () => {
    stubApi({ 'GET /endpoint': () => null })

    renderPage()

    // 空态的说明文案，而不是 ErrorBanner 的「加载失败」。
    expect(await screen.findByText(/还没有配置事件下推/)).toBeInTheDocument()
    expect(screen.queryByText(/下推配置加载失败/)).not.toBeInTheDocument()
    // 首次保存的按钮文案要说清会顺带生成密钥。
    expect(screen.getByRole('button', { name: '保存并生成密钥' })).toBeInTheDocument()
    // 没配过就没有密钥卡片可显示。
    expect(screen.queryByText('签名密钥')).not.toBeInTheDocument()
  })

  it('已配置时回填地址与掩码，且不出现明文密钥', async () => {
    stubApi({ 'GET /endpoint': () => configured })

    renderPage()

    expect(await screen.findByDisplayValue('https://downstream.example/wx')).toBeInTheDocument()
    expect(screen.getByText('wxc_ep_9f2b••••••••3c7a')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /重置密钥/ })).toBeInTheDocument()
    // 掩码里绝不该出现完整密钥。
    expect(screen.queryByText(PLAINTEXT_SECRET)).not.toBeInTheDocument()
  })

  it('首次保存后内联展开明文密钥，并说明关闭后无法再看', async () => {
    stubApi({
      'GET /endpoint': () => null,
      'PUT /endpoint': () => ({ ...configured, secret: PLAINTEXT_SECRET }),
    })

    renderPage()

    const input = await screen.findByLabelText('接收地址')
    await userEvent.type(input, 'https://downstream.example/wx')
    await userEvent.click(screen.getByRole('button', { name: '保存并生成密钥' }))

    // 明文内联展开，**不用会自动消失的 toast** —— 这个还要留时间给人复制。
    expect(await screen.findByText(PLAINTEXT_SECRET)).toBeInTheDocument()
    expect(screen.getByText(/关闭后无法再次查看/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '复制密钥' })).toBeInTheDocument()
  })

  it('http:// 给明文传输提示但不阻止保存', async () => {
    stubApi({ 'GET /endpoint': () => null })

    renderPage()

    const input = await screen.findByLabelText('接收地址')
    await userEvent.type(input, 'http://10.0.0.5:8080/wx')

    expect(screen.getByText(/消息明文会以明文传输/)).toBeInTheDocument()
    // 提示不等于禁止：内网 http 是正当用法。
    expect(screen.getByRole('button', { name: '保存并生成密钥' })).toBeEnabled()
  })

  it('地址为空时保存按钮不可点', async () => {
    stubApi({ 'GET /endpoint': () => null })

    renderPage()

    expect(await screen.findByRole('button', { name: '保存并生成密钥' })).toBeDisabled()
  })

  it('把启用状态如实传给服务端', async () => {
    const calls: { body: unknown }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const method = init?.method ?? 'GET'
        if (method === 'PUT') {
          calls.push({ body: JSON.parse(String(init?.body)) })
          return new Response(
            JSON.stringify({ code: 200, data: { ...configured, enabled: false } }),
            { status: 200 },
          )
        }
        if (url.endsWith('/endpoint')) {
          return new Response(JSON.stringify({ code: 200, data: null }), { status: 200 })
        }
        return new Response(JSON.stringify({ code: 404, message: 'unexpected' }), { status: 200 })
      }),
    )

    renderPage()

    await userEvent.type(await screen.findByLabelText('接收地址'), 'https://a.example/wx')
    // 默认是启用；取消勾选后保存，服务端必须收到 enabled:false。
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: '保存并生成密钥' }))

    expect(calls).toHaveLength(1)
    expect(calls[0].body).toEqual({ url: 'https://a.example/wx', enabled: false })
  })

  it('加载失败时给常驻错误条与重试入口，而不是 toast', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 500, message: '读库失败', requestId: 'req-1' }), {
            status: 200,
          }),
      ),
    )

    renderPage()

    expect(await screen.findByText('下推配置加载失败')).toBeInTheDocument()
    expect(screen.getByText('读库失败')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /重试/ })).toBeInTheDocument()
  })
})
