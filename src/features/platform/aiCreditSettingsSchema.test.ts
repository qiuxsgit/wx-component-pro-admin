import { expect, it } from 'vitest'

import { aiCreditSettingsSchema } from './aiCreditSettingsSchema'

it('按服务端点值精度校验，并保留字符串', () => {
  expect(aiCreditSettingsSchema.parse({ enabled: true, point_value: ' 0.00000001 ' })).toEqual({ enabled: true, point_value: '0.00000001' })
  for (const point_value of ['0', '-0.01', '1e-8', '0.000000001', '10000000000']) {
    expect(aiCreditSettingsSchema.safeParse({ enabled: false, point_value }).success).toBe(false)
  }
})
