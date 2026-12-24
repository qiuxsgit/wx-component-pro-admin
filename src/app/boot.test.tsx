import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import brandMark from './brand-mark.svg?no-inline'
import { Providers } from './Providers'
import { AppRoutes } from './router'

/**
 * 引导三态（设计 §5.1）。这段逻辑最容易写错，且错了以后表现是
 * "白屏"或"死循环跳转"——两种都不好从线上现象反推，所以单测钉住它。
 */

type Route = Record<string, unknown>

/** 按 URL 分派的 fetch 桩。未登记的路径一律 404 信封，避免测试悄悄依赖没写的端点。 */
function stubApi(routes: Record<string, Route | number>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      for (const [path, value] of Object.entries(routes)) {
        if (url.split('?')[0].endsWith(path)) {
          const body =
            typeof value === 'number'
              ? { code: value, message: `stub ${value}`, requestId: '' }
              : { code: 200, data: value }
          return new Response(JSON.stringify(body), { status: 200 })
        }
      }
      return new Response(JSON.stringify({ code: 404, message: `未登记的桩路径 ${url}` }), {
        status: 200,
      })
    }),
  )
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <Providers>
      <AppRoutes />
    </Providers>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('引导', () => {
  it('未初始化时把任何受保护路径都送进初始化向导', async () => {
    stubApi({ '/setup/status': { initialized: false } })

    renderAt('/platform/status')

    expect(await screen.findByText('初始化 wx-component-pro')).toBeInTheDocument()
    // 未初始化时不该有工作台外壳。
    expect(screen.queryByText('服务商状态')).not.toBeInTheDocument()
  })

  it('已初始化但未登录时进登录页', async () => {
    stubApi({ '/setup/status': { initialized: true }, '/auth/me': 401 })

    renderAt('/platform/status')

    expect(await screen.findByRole('heading', { name: '管理员登录' })).toBeInTheDocument()
    const brand = screen.getByRole('group', { name: '平台品牌' })
    expect(within(brand).getByText('微信第三方平台')).toBeVisible()
    expect(brand.querySelector('img')).toHaveAttribute('src', brandMark)
    expect(screen.getByRole('button', { name: '忘记密码' })).toBeDisabled()
    expect(screen.getByLabelText('密码')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.queryByText(/HttpOnly/)).not.toBeInTheDocument()
  })

  it('键盘登录时就地显示空字段与限流提示', async () => {
    const user = userEvent.setup()
    stubApi({ '/setup/status': { initialized: true }, '/auth/me': 401, '/auth/login': 429 })

    renderAt('/login')

    const username = await screen.findByLabelText('用户名')
    const password = screen.getByLabelText('密码')
    const submit = screen.getByRole('button', { name: '登录' })
    expect(username).toHaveFocus()
    await user.tab()
    expect(password).toHaveFocus()
    await user.tab()
    expect(submit).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('请填写用户名')).toBeVisible()
    expect(screen.getByText('请填写密码')).toBeVisible()
    expect(username).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAttribute('aria-invalid', 'true')

    await waitFor(() => expect(username).toHaveFocus())
    await user.keyboard('ops')
    await user.tab()
    await user.keyboard('demo-password')
    await user.tab()
    expect(submit).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('尝试次数过多，请稍后再试。')
    expect(submit).toBeEnabled()
  })

  // 403 与 401 分流：未初始化时库里没有管理员账号，跳登录页是死路。
  //
  // 这里模拟的是恢复流程（清空 system_config 后重启）：前端手上那份
  // initialized:true 已经过期了，403 必须先作废它再跳，否则会在
  // /setup 与 /login 之间来回弹。
  it('受保护接口回 403 时作废缓存并进初始化向导，而不是弹回登录页', async () => {
    let statusCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
        if (url.endsWith('/setup/status')) {
          statusCalls += 1
          // 第一次还说"已初始化"（就是那份过期缓存的来源），之后如实说未初始化。
          return reply({ code: 200, data: { initialized: statusCalls === 1 } })
        }
        if (url.endsWith('/auth/me')) {
          return reply({ code: 403, subCode: 40304, message: '系统尚未初始化，请先完成初始化' })
        }
        return reply({ code: 404, message: `未登记的桩路径 ${url}` })
      }),
    )

    renderAt('/platform/status')

    expect(await screen.findByText('初始化 wx-component-pro')).toBeInTheDocument()
    expect(statusCalls).toBeGreaterThan(1)
  })

  // 走完向导点「去登录」必须真的到登录页。
  //
  // setup 状态是 staleTime: Infinity 缓存的，而这一轮会话里那份缓存正是把人送进
  // 向导的 initialized:false。初始化成功只改了服务端，向导不就地改写缓存的话，
  // /login 那道门会拿着旧值把人原样弹回 /setup —— 向导从第 1 步重新开始，
  // 现象是"初始化完了却又回到初始化页"，从线上看根本不像缓存问题。
  it('初始化完成后点去登录进登录页，而不是弹回向导', async () => {
    const user = userEvent.setup()
    let initialized = false
    let callbackOrigin = ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
        if (url.endsWith('/setup/status')) return reply({ code: 200, data: { initialized } })
        if (url.endsWith('/setup/unlock')) return reply({ code: 200, data: { unlocked: true } })
        if (url.endsWith('/setup/complete')) {
          callbackOrigin = JSON.parse(String(init?.body)).wechat_callback_origin
          initialized = true
          return reply({ code: 200, data: { initialized: true } })
        }
        if (url.endsWith('/auth/me')) return reply({ code: 401, message: '未登录' })
        return reply({ code: 404, message: `未登记的桩路径 ${url}` })
      }),
    )

    renderAt('/setup')

    await user.type(await screen.findByLabelText('初始 token'), 'a'.repeat(64))
    await user.click(screen.getByRole('button', { name: '解锁' }))

    expect(await screen.findByText(/首次初始化时将创建所有者账号/)).toBeInTheDocument()
    await user.type(await screen.findByLabelText('用户名'), 'ops')
    await user.type(screen.getByLabelText('密码'), 'passw0rd')
    await user.type(screen.getByLabelText('确认密码'), 'passw0rd')
    await user.click(screen.getByRole('button', { name: '下一步' }))

    await user.type(await screen.findByLabelText('AppID'), 'wxcomp0001')
    await user.type(screen.getByLabelText('AppSecret'), 'x'.repeat(32))
    await user.type(screen.getByLabelText('Token'), 'tok123')
    await user.type(screen.getByLabelText('EncodingAESKey'), 'k'.repeat(43))
    const origin = screen.getByLabelText('微信回调根地址')
    await user.clear(origin)
    await user.type(origin, 'https://events.example.com/')
    await user.click(screen.getByRole('button', { name: '完成初始化' }))

    expect(await screen.findByText(/所有者账号已就绪/)).toBeInTheDocument()
    expect(callbackOrigin).toBe('https://events.example.com')
    await user.click(await screen.findByRole('button', { name: '去登录' }))

    expect(await screen.findByRole('heading', { name: '管理员登录' })).toBeInTheDocument()
    expect(screen.queryByText('初始化 wx-component-pro')).not.toBeInTheDocument()
  })

  it('已登录时首页显示数据看板和可打开的顶栏状态', async () => {
    const user = userEvent.setup()
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops' },
      '/authorizers': {
        items: [
          {
            appid: 'wxmini0001',
            account_type: 2,
            nick_name: '测试小程序',
            head_img: '',
            auth_status: 1,
          },
        ],
      },
      '/platform/status': {
        initialized: true,
        component_appid: 'wxcomp0001',
        ticket_received_at: null,
        ticket_stale: true,
        component_token_expires_at: null,
        db_ok: true,
        cache_ok: true,
      },
    })

    renderAt('/')

    expect(await screen.findByRole('heading', { name: '数据看板' })).toBeInTheDocument()
    expect(screen.queryByText('测试小程序')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '授权新账号' })).not.toBeInTheDocument()
    expect(screen.getByText('ops')).toBeInTheDocument()
    const trigger = await screen.findByRole('button', { name: /服务商状态.*待就绪/ })
    await user.click(trigger)
    const status = screen.getByRole('dialog', { name: '服务商状态' })
    expect(within(status).getByText(/正在等待微信推送/)).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(trigger).toHaveFocus()
  })

  it('工作空间与微信账号不匹配时不读取账号详情', async () => {
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops' },
      '/tenants/17': { tenant_id: '17', name: '青禾零售', authorizers: [] },
    })
    renderAt('/customers/tenants/17/authorizers/wxmini0001/versions')

    expect(await screen.findByText('此工作空间没有这个微信账号')).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/authorizers/wxmini0001'))).toBe(false)
  })

  it('setup/status 本身失败时给出可重试的连接失败页，不白屏', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    renderAt('/platform/status')

    expect(await screen.findByText('无法连接管理端服务')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument()
  })
})

it('左栏按亮色、跟随系统、暗色排列，并保存所选模式', async () => {
  const user = userEvent.setup()
  const system = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => system)
  stubApi({
    '/setup/status': { initialized: true },
    '/auth/me': { username: 'ops', role: 'admin' },
    '/authorizers': { items: [] },
  })
  localStorage.setItem('wxc-theme', 'dark')

  try {
    const page = renderAt('/unknown')
    const control = await screen.findByRole('group', { name: '外观主题' })
    const [light, followSystem, dark] = within(control).getAllByRole('button')
    expect(light).toHaveAccessibleName('亮色')
    expect(followSystem).toHaveAccessibleName('跟随系统')
    expect(dark).toHaveAccessibleName('暗色')
    expect(dark).toHaveAttribute('aria-pressed', 'true')

    await user.click(light)
    expect(light).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem('wxc-theme')).toBe('light')

    await user.click(followSystem)
    expect(followSystem).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    system.matches = true
    system.dispatchEvent(new Event('change'))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('wxc-theme')).toBe('system')

    page.unmount()
    renderAt('/unknown')
    const restored = await screen.findByRole('button', { name: '跟随系统' })
    expect(restored).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: '暗色' }))
    system.matches = false
    system.dispatchEvent(new Event('change'))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('wxc-theme')).toBe('dark')
  } finally {
    localStorage.removeItem('wxc-theme')
    delete document.documentElement.dataset.theme
  }
})

describe('小程序设置页签', () => {
  const accountPath = '/customers/tenants/17/authorizers/wxmini0001'
  const workspace = { tenant_id: '17', name: '青禾零售', authorizers: [{ appid: 'wxmini0001' }] }

  it('保存失败后保留补充文件并复用微信文件 ID', async () => {
    const authorizer = '/authorizers/wxmini0001'
    const privacy = {
      owner_setting: { contact_email: 'ops@example.com', notice_method: '小程序内公告', ext_file_media_id: 'old-file' },
      privacy_list: [], privacy_desc: [], setting_list: [],
    }
    stubApi({
      '/setup/status': { initialized: true }, '/auth/me': { username: 'ops' },
      '/authorizers': { items: [] },
      '/tenants/17': workspace,
      [authorizer]: { appid: 'wxmini0001', account_type: 2, auth_status: 1 },
      [authorizer + '/privacy']: privacy,
    })
    const fallback = fetch
    const uploaded: File[] = []
    const saved: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const reply = (body: unknown) => new Response(JSON.stringify(body))
      if (url.endsWith('/privacy/file')) {
        expect(init?.headers).toBeUndefined()
        uploaded.push((init?.body as FormData).get('file') as File)
        return reply({ code: 200, data: { ext_file_media_id: 'new-file' } })
      }
      if (url.endsWith('/privacy') && init?.method === 'POST') {
        const body = JSON.parse(init.body as string)
        saved.push(body.owner_setting.ext_file_media_id)
        if (saved.length === 1) return reply({ code: 400, message: '模拟保存失败' })
        return reply({ code: 200, data: { ...privacy, owner_setting: body.owner_setting } })
      }
      return fallback(input, init)
    }))

    const user = userEvent.setup()
    renderAt(accountPath + '/privacy')
    await user.click(await screen.findByRole('tab', { name: '开发版' }))
    await user.click(await screen.findByRole('button', { name: '编辑开发版指引' }))
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByLabelText('补充文件（选填）')
    await user.upload(input, new File(['补充说明'], 'policy.txt', { type: 'text/plain' }))
    expect(uploaded).toHaveLength(0)
    const submit = within(dialog).getByRole('button', { name: '保存隐私指引' })
    await user.click(submit)
    expect(await screen.findByText('模拟保存失败')).toBeInTheDocument()
    expect((input as HTMLInputElement).files?.[0]?.name).toBe('policy.txt')
    await user.click(submit)
    expect(await screen.findByText('开发版隐私指引已保存。')).toBeInTheDocument()
    expect(uploaded.map((file) => file.name)).toEqual(['policy.txt'])
    expect(saved).toEqual(['new-file', 'new-file'])
  })

  it.each([
    ['domain', '域名', 'privacy'],
    ['privacy', '用户隐私保护指引', 'domain'],
    ['settings', '域名', 'privacy'],
  ])('%s 加载单独的设置页', async (path, title, inactive) => {
    const empty = { requestdomain: [], wsrequestdomain: [], uploaddomain: [], downloaddomain: [] }
    stubApi({
      '/setup/status': { initialized: true }, '/auth/me': { username: 'ops' },
      '/authorizers': { items: [] },
      '/tenants/17': workspace,
      '/authorizers/wxmini0001': { appid: 'wxmini0001', account_type: 2, auth_status: 1 },
      '/authorizers/wxmini0001/domain': { configured: empty, effective: empty },
      '/authorizers/wxmini0001/privacy': { owner_setting: {}, privacy_list: [], privacy_desc: [], setting_list: [] },
    })
    renderAt(`${accountPath}/${path}`)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: path === 'privacy' ? '隐私' : title })).toHaveAttribute('aria-current', 'page')
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).split('?')[0].endsWith(`/authorizers/wxmini0001/${inactive}`))).toBe(false)
  })
})

describe('侧栏分组', () => {
  it('首页只显示看板和分组，展开新分组时收起上一组', async () => {
    const user = userEvent.setup()
    stubApi({ '/setup/status': { initialized: true }, '/auth/me': { username: 'ops', role: 'admin' } })
    renderAt('/')

    const sidebar = within(await screen.findByRole('complementary'))
    expect(sidebar.getByRole('link', { name: '数据看板' })).toHaveAttribute('aria-current', 'page')
    expect(sidebar.getAllByRole('button', { expanded: false })).toHaveLength(5)
    const wechat = sidebar.getByRole('button', { name: '微信服务' })
    await user.click(wechat)
    expect(sidebar.getByRole('link', { name: '回调流水' })).toBeVisible()
    const billing = sidebar.getByRole('button', { name: 'AI 用量与计费' })
    await user.click(billing)
    expect(wechat).toHaveAttribute('aria-expanded', 'false')
    expect(sidebar.queryByRole('link', { name: '回调流水' })).not.toBeInTheDocument()
    for (const name of ['消耗记录', '模型访问记录', '成本分析', '模型定价', '计费设置']) {
      expect(sidebar.getByRole('link', { name })).toBeVisible()
    }
    await user.click(billing)
    expect(billing).toHaveAttribute('aria-expanded', 'false')
  })

  it('直接进入提示词分类时展开 AI 配置，侧栏只有一个提示词入口', async () => {
    stubApi({
      '/setup/status': { initialized: true }, '/auth/me': { username: 'ops', role: 'admin' },
      '/platform/ai-assets/scene': { items: [] },
    })
    renderAt('/platform/ai-assets/scene')

    const sidebar = within(await screen.findByRole('complementary'))
    expect(sidebar.getByRole('button', { name: 'AI 配置' })).toHaveAttribute('aria-expanded', 'true')
    expect(sidebar.getByRole('link', { name: '提示词库' })).toHaveAttribute('aria-current', 'page')
    expect(sidebar.queryByRole('link', { name: '场景补充' })).not.toBeInTheDocument()
    const tabs = within(await screen.findByRole('navigation', { name: '提示词分类' }))
    expect(tabs.getAllByRole('link')).toHaveLength(8)
    expect(tabs.getByRole('link', { name: '场景补充' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('客户管理入口', () => {
  it.each([
    ['/customers/accounts', '客户账号', '客户账号'],
    ['/customers/tenants', '工作空间', '工作空间'],
    ['/customers/tenants/1048', '工作空间', '栖岸测试租户'],
  ])('进入 %s 时选中客户管理下的所属菜单', async (path, link, title) => {
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops' },
      '/authorizers': { items: [] },
      '/platform/settings': { tenant_quota_default: 3, sms_daily_limit: 100 },
      '/accounts': { items: [], limit: 20, offset: 0, total: 0 },
      '/tenants': { items: [], limit: 20, offset: 0, total: 0 },
      '/tenants/1048': {
        tenant_id: '1048',
        name: '栖岸测试租户',
        status: 1,
        owner_account_id: '2068',
        owner_phone: '199****0001',
        creator_account_id: null,
        created_at: '2026-12-04T02:00:00Z',
        updated_at: '2026-12-04T02:00:00Z',
        members: [],
        authorizers: [],
        role_permissions: { admin: [], user: [] },
      },
    })

    renderAt(path)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    const navigation = screen.getByRole('navigation', { name: '客户管理' })
    expect(within(navigation).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
  })
})

describe('平台设置入口', () => {
  function stubImage(event: 'load' | 'error') {
    const requested = vi.fn<(url: string) => void>()
    vi.stubGlobal('Image', class {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(url: string) {
        requested(url)
        queueMicrotask(() => {
          if (event === 'load') this.onload?.()
          else this.onerror?.()
        })
      }
    })
    return requested
  }

  it.each([
    ['/platform/mcp-tokens', 'MCP 令牌'],
    ['/platform/settings', '系统设置'],
    ['/platform/file-storage', '文件存储'],
    ['/platform/public-site', '官网设置'],
  ])('进入 %s 时选中平台设置下的所属菜单', async (path, title) => {
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops', role: 'admin' },
      '/authorizers': { items: [] },
      '/platform/system-settings': { items: [] },
      '/platform/file-storage': { configured: false },
      '/platform/mcp-tokens': { items: [] },
      '/platform/public-site': { console_url: '', platform_name: '', icon_url: null, icon_file_id: '' },
    })

    renderAt(path)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    const navigation = screen.getByRole('navigation', { name: '平台设置' })
    expect(navigation).toBeVisible()
    expect(within(navigation).queryByRole('link', { name: '平台管理员' })).not.toBeInTheDocument()
    expect(within(navigation).getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page')
  })

  it('管理端侧栏和标签页使用已配置的平台名称', async () => {
    const platformName = '栖岸测试平台'
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops', role: 'admin' },
      '/authorizers': { items: [] },
      '/platform/public-site': { console_url: '', platform_name: platformName, icon_url: null, icon_file_id: '' },
      '/api/public/v1/site': { platform_name: platformName },
    })

    renderAt('/platform/public-site')

    const sidebar = await screen.findByRole('complementary')
    expect(await within(sidebar).findByText(platformName)).toBeInTheDocument()
    expect(within(sidebar).queryByText('微信第三方平台 · 管理端')).not.toBeInTheDocument()
    expect(document.title).toBe(platformName)
    const preview = await screen.findByRole('region', { name: '管理端预览' })
    expect(within(preview).getByTitle(platformName)).toHaveTextContent(platformName)
    expect(within(preview).queryByText(/wx-component-pro/)).not.toBeInTheDocument()
  })

  it('登录页和 favicon 使用已配置的品牌图标，渲染失败后共同回退', async () => {
    stubImage('load')
    const icon = document.createElement('link')
    icon.rel = 'icon'
    icon.type = 'image/svg+xml'
    document.head.append(icon)
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': 401,
      '/api/public/v1/site': { platform_name: '栖岸测试平台', icon_url: 'https://gfs.example.com/brand.png' },
    })

    try {
      renderAt('/login')
      expect(await screen.findByRole('heading', { name: '管理员登录' })).toBeInTheDocument()
      await waitFor(() => expect(icon).toHaveAttribute('href', 'https://gfs.example.com/brand.png'))
      expect(icon).toHaveAttribute('type', 'image/png')
      const brand = screen.getByRole('group', { name: '平台品牌' })
      expect(await within(brand).findByText('栖岸测试平台')).toBeVisible()
      const brandImage = brand.querySelector('img')!
      await waitFor(() => expect(brandImage).toHaveAttribute('src', 'https://gfs.example.com/brand.png'))
      fireEvent.error(brandImage)
      await waitFor(() => {
        expect(brandImage).toHaveAttribute('src', brandMark)
        expect(icon).toHaveAttribute('href', brandMark)
      })
    } finally {
      icon.remove()
    }
  })

  it('品牌图标预加载失败时，登录页使用内置图标', async () => {
    const brokenIcon = 'https://gfs.example.com/unavailable.png'
    const requested = stubImage('error')
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': 401,
      '/api/public/v1/site': { platform_name: '栖岸测试平台', icon_url: brokenIcon },
    })

    renderAt('/login')

    const brand = await screen.findByRole('group', { name: '平台品牌' })
    await waitFor(() => expect(requested).toHaveBeenCalledWith(brokenIcon))
    expect(brand.querySelector('img')).toHaveAttribute('src', brandMark)
    expect(within(brand).getByText('栖岸测试平台')).toBeVisible()
  })

  it('已配置的图标加载失败时，侧栏和 favicon 使用内置 SVG', async () => {
    const brokenIcon = 'https://gfs.example.com/unavailable.png'
    const requested = stubImage('error')
    const favicon = document.createElement('link')
    favicon.rel = 'icon'
    document.head.append(favicon)
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops', role: 'admin' },
      '/authorizers': { items: [] },
      '/platform/system-settings': { items: [] },
      '/api/public/v1/site': { icon_url: brokenIcon },
    })

    try {
      renderAt('/platform/settings')
      await screen.findByRole('heading', { name: '系统设置' })
      await waitFor(() => expect(requested).toHaveBeenCalledWith(brokenIcon))
      expect(screen.getByRole('complementary').querySelector('img')).toHaveAttribute('src', brandMark)
      expect(favicon).toHaveAttribute('href', brandMark)
      expect(favicon).toHaveAttribute('type', 'image/svg+xml')
    } finally {
      favicon.remove()
    }
  })
})
