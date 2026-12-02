import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthorizePage } from './AuthorizePage'

/**
 * 「授权新账号」页只钉一件事：**两种形态的结果卡片不是同一张**。
 *
 * 移动端链接只能在微信里打开，把那串 URL 印在屏幕上没有用途 —— 商户拿到的是一台
 * 手机，他要的是能扫的二维码。电脑端反过来：链接原文要看得见，且必须用页面上的
 * 按钮打开（微信拿请求的 Referer 当「授权入口页所在域名」校验，粘地址栏会报空）。
 *
 * 分叉依据是**响应里的 kind**，不是表单当前选的值 —— 生成完再去动那个下拉框，
 * 已经生成的结果卡片不该跟着变形。
 */

const URL_PC =
  'https://mp.weixin.qq.com/cgi-bin/componentloginpage?auth_type=3&component_appid=wx1234567890abcdef&pre_auth_code=preauthcode%40%40%40abc'
const URL_MOBILE =
  'https://mp.weixin.qq.com/safe/bindcomponent?action=bindcomponent&auth_type=3&component_appid=wx1234567890abcdef&no_scan=1&pre_auth_code=preauthcode%40%40%40abc#wechat_redirect'

function stubAuthURL(kind: string, url: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 200, data: { url, kind, auth_type: 3 } }), {
          status: 200,
        }),
    ),
  )
}

function renderPage() {
  // retry: false 与生产一致 —— 每次重试都要向微信换一个新预授权码，不该悄悄发生。
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthorizePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function generate() {
  await userEvent.click(screen.getByRole('button', { name: '生成授权链接' }))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('授权新账号页', () => {
  it('移动端只给二维码，不把链接原文印出来', async () => {
    stubAuthURL('mobile', URL_MOBILE)

    renderPage()
    await generate()

    expect(await screen.findByTitle('移动端授权二维码')).toBeInTheDocument()
    // 印出来只会诱使人去复制粘贴 —— 那条路在手机上走不通。
    expect(screen.queryByText(URL_MOBILE)).not.toBeInTheDocument()
    // 桌面浏览器打开 bindcomponent 只会得到「请在微信客户端打开」。
    expect(screen.queryByRole('link', { name: /在新窗口打开/ })).not.toBeInTheDocument()
    // 复制仍要留着：把链接发进微信会话给商户，是扫码之外的另一条正经路子。
    expect(screen.getByRole('button', { name: '复制链接' })).toBeInTheDocument()
  })

  it('电脑端保留链接原文与打开按钮，不出二维码', async () => {
    stubAuthURL('pc', URL_PC)

    renderPage()
    await generate()

    expect(await screen.findByText(URL_PC)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /在新窗口打开/ })).toBeInTheDocument()
    // 电脑端的二维码由微信自己在授权页里出，本页再出一个是错的。
    expect(screen.queryByTitle('移动端授权二维码')).not.toBeInTheDocument()
  })
})
