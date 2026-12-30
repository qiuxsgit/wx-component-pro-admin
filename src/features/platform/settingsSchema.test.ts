import { expect, it } from 'vitest'

import { caseSchema, filingSchema, publicSiteSchema, systemSettingSchema } from './settingsSchema'

it.each([
  ['tenant_quota_default', '1000', '1001'],
  ['sms_daily_limit', '1000000', '1000001'],
])('%s 接受 0 和上限，拒绝空值、小数和越界值', (key, limit, over) => {
  const schema = systemSettingSchema(key)
  for (const value of ['0', limit]) expect(schema.safeParse({ value, remark: '' }).success).toBe(true)
  for (const value of ['', '0.5', over]) expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
})

it('官网名称去掉两侧空白，并按 Unicode 字符限制长度', () => {
  const platform_name = '🌱'.repeat(60)
  expect(publicSiteSchema.parse({ platform_name: `  ${platform_name}  `, console_url: '', wechat_name: '', wechat_guide: '' }).platform_name)
    .toBe(platform_name)
  expect(publicSiteSchema.safeParse({ platform_name: platform_name + '🌱', console_url: '', wechat_name: '', wechat_guide: '' }).success)
    .toBe(false)
})

it('平台地址允许 HTTP/HTTPS 根地址，拒绝路径、用户信息、查询和片段', () => {
  const schema = systemSettingSchema('platform_base_url')
  expect(schema.safeParse({ value: 'https://example.com', remark: '' }).success).toBe(true)
  expect(schema.safeParse({ value: 'http://example.com/', remark: '' }).success).toBe(true)
  for (const value of ['https://example.com/app', 'https://user@example.com', 'https://example.com?x=1', 'https://example.com#fragment']) {
    expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
  }
})
it('系统配置备注最多接受 500 个字符', () => {
  const schema = systemSettingSchema('platform_name')
  const remark = '备'.repeat(500)
  expect(schema.safeParse({ value: '', remark }).success).toBe(true)
  expect(schema.safeParse({ value: '', remark: remark + '注' }).success).toBe(false)
})

it.each(['console_origin', 'oa_console_origin', 'project_mcp_origin'])('%s 只允许有效的工作台来源', key => {
  const schema = systemSettingSchema(key)
  expect(schema.safeParse({ value: 'https://console.example.com', remark: '' }).success).toBe(true)
  for (const value of ['https://console.example.com/app', 'https://user@example.com', 'http://example.com', 'https://*.example.com']) {
    expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
  }
})
it('回跳主机支持多个域名，不接受 URL 和通配符', () => {
  const schema = systemSettingSchema('user_auth_redirect_hosts')
  expect(schema.safeParse({ value: 'a.example.com, b.example.com', remark: '' }).success).toBe(true)
  for (const value of ['https://example.com', '*.example.com', 'a.example.com:443']) {
    expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
  }
})

it('官网来源可配置多项，网页授权地址只接受单个 HTTPS 来源', () => {
  const valid = (key: string, value: string) => systemSettingSchema(key).safeParse({ value, remark: '' }).success
  expect(valid('user_auth_public_origins', 'https://www.example.com, http://localhost:8082')).toBe(true)
  expect(valid('oa_auth_origin', 'https://auth.example.com')).toBe(true)
  expect(valid('integration_origin', 'https://api.example.com:8443')).toBe(true)
  expect(valid('integration_origin', 'http://localhost:8082')).toBe(false)
  for (const key of ['user_auth_public_origins', 'oa_auth_origin', 'integration_origin', 'wechat_callback_origin']) {
    expect(valid(key, '')).toBe(true)
    for (const value of ['https://*.example.com', 'https://user@www.example.com', 'https://example.com/x', 'https://example.com:99999']) {
      expect(valid(key, value)).toBe(false)
    }
  }
  expect(valid('user_auth_public_origins', 'https://www.example.com, *')).toBe(false)
  expect(valid('oa_auth_origin', 'https://a.example.com,https://b.example.com')).toBe(false)
  expect(valid('oa_auth_origin', 'http://localhost:8082')).toBe(false)
  expect(valid('wechat_callback_origin', 'http://localhost:8082')).toBe(false)
  expect(valid('wechat_callback_origin', 'https://wx.example.com/')).toBe(true)
})

it('备案地址必须是无账号密码的绝对 HTTPS 地址，可保留路径、参数及片段', () => {
  const value = { icp_number: ' 测试 ', police_number: '', icp_url: '', police_url: 'https://example.com/query?key=a#/b' }
  expect(filingSchema.parse(value)).toEqual({ ...value, icp_number: '测试', icp_url: 'https://beian.miit.gov.cn/' })
  for (const address of [
    'javascript:alert()', 'https:', 'https:///path', 'https://example.com:65536', 'https://user:pass@example.com',
    'https://@example.com', 'https://example.com:/x', 'https://example.com:0', 'http://example.com', 'https://a b', 'https://example.com/\\a',
  ]) expect(filingSchema.safeParse({ ...value, police_url: address }).success).toBe(false)
  expect(filingSchema.safeParse({ ...value, police_number: '例'.repeat(129) }).success).toBe(false)
})

it('案例必填字段去除两侧空白，显示标签可空，长度按字符计数', () => {
  const value = { name: '🌱'.repeat(128), label: '', description: ' 简介 ' }
  expect(caseSchema.parse(value)).toEqual({ ...value, description: '简介' })
  for (const change of [{ name: ' ' }, { description: '' }, { name: value.name + 'a' }, { label: 'a'.repeat(65) }, { description: 'a'.repeat(1025) }]) {
    expect(caseSchema.safeParse({ ...value, ...change }).success).toBe(false)
  }
})

it('服务商联系电话允许清空，要求至少七位数字，允许国际区号、空格和短横线', () => {
  const schema = systemSettingSchema('mp_filing_phone')
  for (const value of ['', '+86 0571-12345678', '13800000000']) expect(schema.safeParse({ value, remark: '' }).success).toBe(true)
  for (const value of ['123456', '12-3-456', 'abc1234567', '-12345678', '1'.repeat(21)]) expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
})
