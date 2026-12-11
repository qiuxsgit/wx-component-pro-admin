import { z } from 'zod'

export const aiCreditSettingsSchema = z.object({
  enabled: z.boolean(),
  // 对应服务端 DECIMAL(18,8) 与正数检查。
  point_value: z.string().trim()
    .regex(/^\d{1,10}(\.\d{1,8})?$/, '请输入有效金额，最多保留 8 位小数')
    .refine((value) => /[1-9]/.test(value), '每点金额必须大于 0'),
})
