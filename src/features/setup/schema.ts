import { z } from 'zod'

import { wechatCallbackOriginSchema } from '@/features/platform/settingsSchema'

/**
 * [重要] 服务端的 MinPasswordLen / MaxPasswordLen 数的是**字节**（Go 的 len(string)），
 * 不是字符数 —— 一个汉字 3 字节。前端用 .length 校验会出现「界面说够了、服务端说太短」
 * 这种没法自查的失败，所以这里也数字节。
 */
export const MIN_PASSWORD_BYTES = 6
/** 72 是 bcrypt 的硬约束，不是产品选择。 */
export const MAX_PASSWORD_BYTES = 72

export function byteLength(s: string): number {
  return new TextEncoder().encode(s).length
}

export const unlockSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, '请填写初始 token')
    // 服务端生成的是 32 字节随机值的 hex 编码。长度对不上多半是复制时漏了字符。
    .regex(/^[0-9a-fA-F]{64}$/, '初始 token 是 64 位十六进制字符，请完整复制'),
})

export const adminSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(1, '请填写用户名')
      .max(64, '用户名最长 64 字符')
      .regex(/^\S+$/, '用户名不能含空白字符'),
    password: z
      .string()
      .refine((s) => byteLength(s) >= MIN_PASSWORD_BYTES, {
        message: `密码至少 ${MIN_PASSWORD_BYTES} 字节（一个汉字算 3 字节）`,
      })
      .refine((s) => byteLength(s) <= MAX_PASSWORD_BYTES, {
        message: `密码最长 ${MAX_PASSWORD_BYTES} 字节（bcrypt 的硬上限）`,
      }),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: '两次输入的密码不一致',
    path: ['confirm'],
  })

export const credentialsSchema = z.object({
  wechat_callback_origin: wechatCallbackOriginSchema,
  component_appid: z
    .string()
    .trim()
    .min(1, '请填写 AppID')
    .regex(/^[A-Za-z0-9_-]{6,32}$/, 'AppID 只含字母数字与 -_，长度 6–32'),
  app_secret: z
    .string()
    .trim()
    .min(16, 'AppSecret 看起来太短，请核对是否复制完整')
    .max(128, 'AppSecret 过长，请核对')
    .regex(/^\S+$/, 'AppSecret 不能含空白字符'),
  token: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{3,32}$/, 'Token 为 3–32 位英文字母或数字（与微信后台填的一致）'),
  encoding_aes_key: z
    .string()
    .trim()
    // 43 位是微信的硬规定：base64 解码后正好 32 字节，wxcrypto.New 据此构造 AES 密钥。
    .regex(/^[A-Za-z0-9]{43}$/, 'EncodingAESKey 为 43 位字母数字（与微信后台填的一致）'),
})

export type UnlockValues = z.infer<typeof unlockSchema>
export type AdminValues = z.infer<typeof adminSchema>
export type CredentialValues = z.infer<typeof credentialsSchema>
