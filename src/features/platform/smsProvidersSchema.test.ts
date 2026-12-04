import { expect, it } from 'vitest'

import { smsProvidersSchema } from './smsProvidersSchema'

const provider = {
  provider: 'aliyun',
  enabled: true,
  access_key_id: '',
  access_key_secret: ' ',
  access_key_id_configured: true,
  access_key_secret_configured: false,
  sign_name: '',
  template_code: 'SMS_123',
}

it('启用时要求凭据、签名和模板齐备，已配置凭据可以沿用', () => {
  const result = smsProvidersSchema.safeParse({ providers: [provider] })

  expect(result.error?.issues.map((issue) => issue.path)).toEqual([
    ['providers', 0, 'access_key_secret'],
    ['providers', 0, 'sign_name'],
  ])
})

it('停用时可以保存未填写完整的设置', () => {
  expect(smsProvidersSchema.safeParse({
    providers: [{ ...provider, enabled: false }],
  }).success).toBe(true)
})
