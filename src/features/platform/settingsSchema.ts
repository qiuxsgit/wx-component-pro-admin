import { z } from 'zod'

// 对齐服务端以 Unicode 字符计数的官网名称和配置备注。
const platformName = z.string().trim().refine((value) => [...value].length <= 60, '平台名称最多 60 个字符')
const remark = z.string().trim().refine((value) => [...value].length <= 500, '备注最多 500 个字符')
const url = z.string().trim().max(255, '地址最多 255 个字符')
  .refine((value) => value === '' || z.url().safeParse(value).success, '请输入有效的站点地址')

export const publicSiteSchema = z.object({
  platform_name: platformName,
  console_url: url,
  wechat_name: z.string().trim().refine(value => [...value].length <= 64, '公众号名称最多 64 个字符'),
  wechat_guide: z.string().trim().refine(value => [...value].length <= 80, '关注引导语最多 80 个字符'),
})

export function settingLimit(key: string): number | undefined {
  if (key === 'tenant_quota_default') return 1_000
  if (key === 'sms_daily_limit') return 1_000_000
}

const hostname = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i

function validOrigin(input: string, key: string): boolean {
  if (!input) return true
  const parsed = URL.parse(input)
  if (!parsed || input.length > 255 || !hostname.test(parsed.hostname) ||
    /[?#\\\s@,]/.test(input) || !/^https?:\/\/[^/]+\/?$/i.test(input) || /:\/?$/.test(input)) return false
  if (key === 'oa_console_origin') return parsed.protocol === 'https:' && !input.slice(8).includes(':')
  if (key === 'oa_auth_origin' || key === 'wechat_callback_origin') return parsed.protocol === 'https:' && parsed.hostname.includes('.')
  return parsed.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(parsed.hostname)
}

export const wechatCallbackOriginSchema = url
  .refine(input => validOrigin(input, 'wechat_callback_origin'), '请填写微信回调的 HTTPS 根地址，不含路径、查询参数或片段')
  .transform(input => input ? new URL(input).origin : '')

export function systemSettingSchema(key: string) {
  if (key === 'wechat_callback_origin') return z.object({ value: wechatCallbackOriginSchema, remark })
  const limit = settingLimit(key)
  let value = z.string().trim()
  if (limit !== undefined) {
    value = value.refine(
      (input) => /^\d+$/.test(input) && Number(input) <= limit,
      `请填写 0 至 ${limit} 的整数`,
    )
  } else if (key === 'platform_name') {
    value = platformName
  } else if (key === 'user_auth_public_origins') {
    value = value.refine(input => input.split(',').every(part => validOrigin(part.trim(), key)),
      '请填写用英文逗号分隔的官网根地址')
  } else if (key === 'user_auth_redirect_hosts') {
    value = value.refine(input => input.split(',').every(part => {
      const host = part.trim()
      return !host || (host.length <= 253 && hostname.test(host))
    }), '请填写逗号分隔的主机名，不含协议、端口或路径')
  } else if (['console_origin', 'oa_console_origin', 'project_mcp_origin', 'oa_auth_origin'].includes(key)) {
    value = url.refine(input => validOrigin(input, key), '请填写有效的 HTTPS 根地址，不含路径、用户名、查询参数或片段')
  } else if (key === 'gfs_url') {
    value = url
  } else if (key === 'toapis_callback_url') {
    value = value.refine((input) => {
      if (!input) return true
      const parsed = URL.parse(input)
      return parsed?.protocol === 'https:' && parsed.username === '' && parsed.password === '' &&
        !parsed.hostname.includes('*') && !/[#\s\\]/.test(input) && [...input].length <= 1024
    }, '请输入有效的 ToAPIs HTTPS 回调地址，最多 1024 个字符')
  } else if (key === 'platform_base_url') {
    value = url.refine((input) => {
      if (input === '') return true
      try {
        const parsed = new URL(input)
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.username === '' && parsed.password === '' && parsed.pathname === '/' &&
          parsed.search === '' && parsed.hash === ''
      } catch {
        return false
      }
    }, '请输入有效的平台地址')
  }
  return z.object({ value, remark })
}

// 与官网配置、案例接口一致，按 Unicode 字符数限制。
const siteText = (label: string, limit: number) => z.string().trim()
  .refine(value => [...value].length <= limit, `${label}最多 ${limit} 个字符`)

export const caseSchema = z.object({
  name: siteText('案例名称', 128).min(1, '请填写案例名称'),
  label: siteText('展示标签', 64),
  description: siteText('案例简介', 1024).min(1, '请填写案例简介'),
})

export const filingDefaults = {
  icp_url: 'https://beian.miit.gov.cn/',
  police_url: 'https://beian.mps.gov.cn/#/query/webSearch',
}

export function validFilingURL(value: string) {
  const parsed = URL.parse(value)
  const host = /^https:\/\/([^/?#]+)/i.exec(value)?.[1]
  return !!host && !host.endsWith(':') && !host.includes('@') && parsed?.protocol === 'https:' &&
    parsed.port !== '0' && !/[\s\\]/.test(value) && [...value].length <= 2048
}

const filingURL = (fallback: string) => z.string().trim().transform(value => value || fallback)
  .refine(validFilingURL, '请填写完整的 HTTPS 链接，或恢复默认地址。')

export const filingSchema = z.object({
  icp_number: siteText('ICP 备案号', 128).min(1, '请填写当前官网的 ICP 备案号。'),
  icp_url: filingURL(filingDefaults.icp_url),
  police_number: siteText('公安备案号', 128),
  police_url: filingURL(filingDefaults.police_url),
})
