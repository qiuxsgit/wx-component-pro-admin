import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { ApiError, errorMessage } from '@/lib/api'
import { useLogin } from '@/lib/queries'

const schema = z.object({
  username: z.string().trim().min(1, '请填写用户名'),
  password: z.string().min(1, '请填写密码'),
})

type Values = z.infer<typeof schema>

export function LoginPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } })
  const login = useLogin()

  const err = login.error
  const code = err instanceof ApiError ? err.code : 0

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>登录 wx-component-pro 管理端</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit((v) => login.mutate(v))}>
            <div>
              <Label htmlFor="username">用户名</Label>
              <Input
                id="username"
                className="mt-1.5"
                autoComplete="username"
                autoFocus
                aria-invalid={Boolean(errors.username)}
                {...register('username')}
              />
              <FieldError message={errors.username?.message} />
            </div>

            <div>
              <Label htmlFor="password">密码</Label>
              <Input
                id="password"
                type="password"
                className="mt-1.5"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                {...register('password')}
              />
              <FieldError message={errors.password?.message} />
            </div>

            {/* 401 的文案原样透出服务端的话。它刻意不区分「用户名不存在」与
                「密码错误」—— 区分开等于免费送一个用户名枚举接口。前端不要"帮忙"细化。 */}
            {err ? (
              <Alert tone="bad">
                {code === 429 ? (
                  <>
                    尝试过于频繁。同一 (用户名, IP) 5 分钟内最多 10 次失败，稍后再试。
                  </>
                ) : (
                  errorMessage(err)
                )}
              </Alert>
            ) : null}

            <Button type="submit" className="w-full" disabled={login.isPending}>
              {login.isPending ? '登录中…' : '登录'}
            </Button>
          </form>

          <p className="mt-4 text-[12px] leading-relaxed text-faint">
            会话是 <Mono>HttpOnly</Mono> Cookie，带 <Mono>Secure</Mono>：
            <strong>必须经 HTTPS 访问</strong>（浏览器对 <Mono>localhost</Mono> 例外）。
            纯 HTTP 下浏览器不会存这个 Cookie，表现为"看着登录成功、下一个请求就 401"。
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
