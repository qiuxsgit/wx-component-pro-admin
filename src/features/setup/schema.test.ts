import { describe, expect, it } from 'vitest'

import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_BYTES,
  adminSchema,
  byteLength,
  credentialsSchema,
  unlockSchema,
} from './schema'

function firstError(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? '' : (result.error?.issues[0]?.message ?? '')
}

describe('初始 token', () => {
  it('接受 64 位 hex', () => {
    expect(unlockSchema.safeParse({ token: 'a'.repeat(64) }).success).toBe(true)
  })

  it.each([
    ['空', ''],
    ['长度不足', 'a'.repeat(63)],
    ['长度超出', 'a'.repeat(65)],
    ['非 hex', 'z'.repeat(64)],
  ])('拒绝%s', (_name, token) => {
    expect(unlockSchema.safeParse({ token }).success).toBe(false)
  })
})

describe('管理员账号', () => {
  const ok = { username: 'admin', password: 'a'.repeat(16), confirm: 'a'.repeat(16) }

  it('接受合法输入', () => {
    expect(adminSchema.safeParse(ok).success).toBe(true)
  })

  // 密码长度数的是字节不是字符：服务端用 Go 的 len(string)。
  it('2 个汉字（6 字节）刚好达到下限', () => {
    const pw = '密码' // 2 * 3 = 6 字节
    expect(byteLength(pw)).toBe(MIN_PASSWORD_BYTES)
    expect(adminSchema.safeParse({ username: 'admin', password: pw, confirm: pw }).success).toBe(
      true,
    )
  })

  it('1 个汉字（3 字节）虽然"看着是 1 个字"但要被拒', () => {
    const pw = '密'
    expect(byteLength(pw)).toBe(3)
    expect(adminSchema.safeParse({ username: 'admin', password: pw, confirm: pw }).success).toBe(
      false,
    )
  })

  it('5 字节被拒、6 字节通过', () => {
    const short = 'a'.repeat(MIN_PASSWORD_BYTES - 1)
    const exact = 'a'.repeat(MIN_PASSWORD_BYTES)
    expect(adminSchema.safeParse({ username: 'a', password: short, confirm: short }).success).toBe(
      false,
    )
    expect(adminSchema.safeParse({ username: 'a', password: exact, confirm: exact }).success).toBe(
      true,
    )
  })

  it('72 字节通过、73 字节被拒（bcrypt 硬上限）', () => {
    const exact = 'a'.repeat(MAX_PASSWORD_BYTES)
    const over = 'a'.repeat(MAX_PASSWORD_BYTES + 1)
    expect(adminSchema.safeParse({ username: 'a', password: exact, confirm: exact }).success).toBe(
      true,
    )
    expect(adminSchema.safeParse({ username: 'a', password: over, confirm: over }).success).toBe(
      false,
    )
  })

  it('两次密码不一致时把错误挂在 confirm 上', () => {
    const r = adminSchema.safeParse({ ...ok, confirm: 'b'.repeat(16) })
    expect(r.success).toBe(false)
    expect(r.success ? [] : r.error.issues[0].path).toEqual(['confirm'])
  })

  it('用户名不能为空或含空格', () => {
    expect(adminSchema.safeParse({ ...ok, username: '' }).success).toBe(false)
    expect(adminSchema.safeParse({ ...ok, username: 'a b' }).success).toBe(false)
  })
})

describe('服务商四件套', () => {
  const ok = {
    component_appid: 'wx1234567890abcdef',
    wechat_callback_origin: 'https://wx.example.com',
    app_secret: 'a'.repeat(32),
    token: 'myToken123',
    encoding_aes_key: 'a'.repeat(43),
  }

  it('接受合法输入', () => {
    expect(credentialsSchema.safeParse(ok).success).toBe(true)
  })

  it('EncodingAESKey 必须正好 43 位字母数字', () => {
    expect(credentialsSchema.safeParse({ ...ok, encoding_aes_key: 'a'.repeat(42) }).success).toBe(
      false,
    )
    expect(credentialsSchema.safeParse({ ...ok, encoding_aes_key: 'a'.repeat(44) }).success).toBe(
      false,
    )
    // base64 字母表里没有 '+'/'/'，微信这一项就是纯字母数字。
    expect(
      credentialsSchema.safeParse({ ...ok, encoding_aes_key: '+'.repeat(43) }).success,
    ).toBe(false)
  })

  it('Token 为 3–32 位字母数字', () => {
    expect(credentialsSchema.safeParse({ ...ok, token: 'ab' }).success).toBe(false)
    expect(credentialsSchema.safeParse({ ...ok, token: 'a'.repeat(33) }).success).toBe(false)
    expect(credentialsSchema.safeParse({ ...ok, token: 'tok-en' }).success).toBe(false)
  })

  it('AppID 拒绝非法字符', () => {
    expect(credentialsSchema.safeParse({ ...ok, component_appid: 'wx 123456' }).success).toBe(false)
    expect(credentialsSchema.safeParse({ ...ok, component_appid: 'wx12' }).success).toBe(false)
  })

  it('AppSecret 太短时给出可操作的提示', () => {
    const r = credentialsSchema.safeParse({ ...ok, app_secret: 'short' })
    expect(firstError(r)).toContain('复制完整')
  })
})
