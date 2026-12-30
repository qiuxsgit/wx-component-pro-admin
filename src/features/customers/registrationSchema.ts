import { z } from 'zod'

export const codeTypes = { 1: '统一社会信用代码', 2: '组织机构代码', 3: '营业执照注册号' }
// 与服务端 DirectInput.normalize 的微信号和证照格式保持一致。
const wechat = z.string().trim().min(1, '请填写微信号').regex(/^[a-zA-Z][a-zA-Z0-9_-]{5,19}$/, '微信号需以字母开头，由 6 至 20 位字母、数字、下划线或短横线组成')

export const registrationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('enterprise'),
    name: z.string().trim().min(1, '请填写企业或个体工商户名称'),
    code_type: z.literal([1, 2, 3]),
    code: z.string().trim().toUpperCase(),
    legal_persona_name: z.string().trim().min(1, '请填写法人姓名'),
    legal_persona_wechat: wechat,
  }).superRefine(({ code, code_type }, ctx) => {
    // 微信组织机构代码允许保留校验位前的连字符。
    const formats = { 1: /^[A-Z0-9]{18}$/, 2: /^[A-Z0-9]{8}-?[A-Z0-9]$/, 3: /^\d{15}$/ }
    if (!formats[code_type].test(code)) ctx.addIssue({ code: 'custom', path: ['code'], message: '请检查' + codeTypes[code_type] + '的格式和长度' })
  }),
  z.object({ kind: z.literal('personal'), wxuser: wechat }),
  z.object({ kind: z.literal('official'), source_appid: z.string().min(1, '请选择来源账号') }),
])

export type RegistrationDraft = z.infer<typeof registrationSchema>
