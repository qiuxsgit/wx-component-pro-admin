import { z } from 'zod'

const smsProviderSchema = z.object({
  provider: z.string(),
  enabled: z.boolean(),
  access_key_id: z.string().trim(),
  access_key_secret: z.string().trim(),
  access_key_id_configured: z.boolean(),
  access_key_secret_configured: z.boolean(),
  sign_name: z.string().trim(),
  template_code: z.string().trim(),
}).superRefine((provider, ctx) => {
  // 启用时四项都必须齐全，留空的 AccessKey 由服务端沿用已保存的值。
  if (!provider.enabled) return

  if (!provider.access_key_id && !provider.access_key_id_configured) {
    ctx.addIssue({ code: 'custom', path: ['access_key_id'], message: '启用前请填写 AccessKey ID' })
  }
  if (!provider.access_key_secret && !provider.access_key_secret_configured) {
    ctx.addIssue({ code: 'custom', path: ['access_key_secret'], message: '启用前请填写 AccessKey Secret' })
  }
  if (!provider.sign_name) {
    ctx.addIssue({ code: 'custom', path: ['sign_name'], message: '启用前请填写短信签名' })
  }
  if (!provider.template_code) {
    ctx.addIssue({ code: 'custom', path: ['template_code'], message: '启用前请填写模板编号' })
  }
})

export const smsProvidersSchema = z.object({ providers: z.array(smsProviderSchema) })

export type SmsProvidersValues = z.infer<typeof smsProvidersSchema>
