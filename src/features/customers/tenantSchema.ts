import { z } from 'zod'

export const createTenantSchema = z.object({
  // 服务端按 Unicode 字符数校验 VARCHAR(64)。
  name: z.string().trim().min(1, '请输入租户名称').refine(
    (name) => Array.from(name).length <= 64,
    '租户名称最多 64 个字符',
  ),
  owner_phone: z.string().trim().regex(/^1[3-9][0-9]{9}$/, '请输入有效的中国大陆手机号'),
})

export type CreateTenantInput = z.infer<typeof createTenantSchema>
