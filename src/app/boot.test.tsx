import { render, screen, waitFor, within } from '@testing-library/react'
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

    expect(await screen.findByText('登录 wx-component-pro 管理端')).toBeInTheDocument()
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
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
        if (url.endsWith('/setup/status')) return reply({ code: 200, data: { initialized } })
        if (url.endsWith('/setup/unlock')) return reply({ code: 200, data: { unlocked: true } })
        if (url.endsWith('/setup/complete')) {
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
    await user.click(screen.getByRole('button', { name: '完成初始化' }))

    expect(await screen.findByText(/所有者账号已就绪/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: '去登录' }))

    expect(await screen.findByText('登录 wx-component-pro 管理端')).toBeInTheDocument()
    expect(screen.queryByText('初始化 wx-component-pro')).not.toBeInTheDocument()
  })

  it('已登录时根路径重定向到服务商状态页并渲染左栏', async () => {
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

    // 左栏账号 + 主区页面标题都出来了才算真的进了工作台。
    expect(await screen.findByText('测试小程序')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '服务商状态' })).toBeInTheDocument()
    expect(screen.getByText('ops')).toBeInTheDocument()
    // ticket 还没到：等待态必须显式说出来，否则会被当成配错了（设计 §5.2）。
    expect(
      await screen.findByText(/正在等待微信推送 component_verify_ticket/),
    ).toBeInTheDocument()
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

describe('客户管理入口', () => {
  it.each([
    ['/customers/accounts', '客户账号', '客户账号'],
    ['/customers/tenants', '租户管理', '租户管理'],
    ['/customers/tenants/1048', '租户管理', '栖岸测试租户'],
  ])('进入 %s 时展开客户管理并选中所属菜单', async (path, link, title) => {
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
    expect(navigation.closest('details')).toHaveAttribute('open')
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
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
    ['/platform/settings', '系统设置'],
    ['/platform/public-site', '官网设置'],
  ])('进入 %s 时展开平台设置并选中所属菜单', async (path, title) => {
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': { username: 'ops', role: 'admin' },
      '/authorizers': { items: [] },
      '/platform/system-settings': { items: [] },
      '/platform/public-site': { console_url: '', platform_name: '', icon_url: null, icon_file_id: '' },
    })

    renderAt(path)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    const navigation = screen.getByRole('navigation', { name: '平台设置' })
    expect(navigation.closest('details')).toHaveAttribute('open')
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

  it('登录页使用公开站配置的 PNG favicon', async () => {
    stubImage('load')
    const icon = document.createElement('link')
    icon.rel = 'icon'
    icon.type = 'image/svg+xml'
    document.head.append(icon)
    stubApi({
      '/setup/status': { initialized: true },
      '/auth/me': 401,
      '/api/public/v1/site': { icon_url: 'https://gfs.example.com/brand.png' },
    })

    try {
      renderAt('/login')
      expect(await screen.findByText('登录 wx-component-pro 管理端')).toBeInTheDocument()
      await waitFor(() => expect(icon).toHaveAttribute('href', 'https://gfs.example.com/brand.png'))
      expect(icon).toHaveAttribute('type', 'image/png')
    } finally {
      icon.remove()
    }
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
