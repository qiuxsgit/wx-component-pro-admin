import { expect, it } from 'vitest'

import { publicSiteSchema, systemSettingSchema } from './settingsSchema'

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
  const schema = systemSettingSchema('gfs_url')
  const remark = '备'.repeat(500)
  expect(schema.safeParse({ value: '', remark }).success).toBe(true)
  expect(schema.safeParse({ value: '', remark: remark + '注' }).success).toBe(false)
})

it('ToAPIs 回调允许留空或填写完整 HTTPS 地址', () => {
  const schema = systemSettingSchema('toapis_callback_url')
  for (const value of ['', 'https://open.example.com/callback/toapis']) {
    expect(schema.safeParse({ value, remark: '' }).success).toBe(true)
  }
  for (const value of ['http://example.com/callback', 'https://user@example.com/callback', 'https://example.com/callback#fragment', '/callback/toapis']) {
    expect(schema.safeParse({ value, remark: '' }).success).toBe(false)
  }
})
