import { zodResolver } from '@hookform/resolvers/zod'
import { LockKeyhole, Sun } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { ApiError, errorMessage } from '@/lib/api'
import { useLogin } from '@/lib/queries'
import type { Theme } from '@/lib/theme'

import loginIllustration from './login-illustration.webp'
import './login-page.css'

const schema = z.object({
  username: z.string().trim().min(1, '请填写用户名'),
  password: z.string().min(1, '请填写密码'),
})

type Values = z.infer<typeof schema>

type LoginPageProps = {
  brandName: string
  brandIcon?: string
  onBrandIconError: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

export function LoginPage({
  brandName, brandIcon, onBrandIconError, theme, onThemeChange,
}: LoginPageProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { username: '', password: '' },
  })
  const login = useLogin()
  const err = login.error
  const rateLimited = err instanceof ApiError && err.code === 429

  return (
    <main className="login-page">
      <div className="login-brand">
        <div role="group" aria-label="平台品牌" className="flex min-w-0 items-center gap-3 font-semibold">
          <img
            src={brandIcon ?? brandMark}
            alt=""
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-lg object-contain"
            onError={brandIcon ? onBrandIconError : undefined}
          />
          <span className="min-w-0 break-words">{brandName}</span>
        </div>
        <div>
          <p className="text-[clamp(2.125rem,4.1vw,4.375rem)] leading-tight font-semibold tracking-tight">
            微信服务商管理
          </p>
          <p className="mt-3 text-[15px] text-muted">管理客户工作空间与已授权的微信账号。</p>
        </div>
        <div className="login-art" aria-hidden="true">
          <img src={loginIllustration} alt="" className="absolute inset-0 h-full w-full object-contain" />
        </div>
      </div>

      <div className="relative grid min-w-0 place-items-center px-7 py-[4.5rem]">
        <div className="absolute top-8 right-8 flex items-center gap-1.5 rounded-lg border border-border-strong px-2 py-1 text-xs text-muted">
          <Sun className="size-4" aria-hidden="true" />
          <select
            aria-label="外观"
            className="cursor-pointer bg-bg py-1 text-muted"
            value={theme}
            onChange={(event) => onThemeChange(event.target.value as Theme)}
          >
            <option value="light">浅色</option>
            <option value="dark">深色</option>
            <option value="system">跟随系统</option>
          </select>
        </div>

        <Card className="login-card w-full max-w-[368px] rounded-[17px] px-6 pt-6 pb-[26px]">
          <div className="mb-[22px] flex items-center gap-2.5">
            <span className="grid size-[34px] shrink-0 place-items-center rounded-lg border border-border-strong bg-raised text-muted">
              <LockKeyhole className="size-4" aria-hidden="true" />
            </span>
            <h1 className="text-[25px] leading-tight font-semibold">管理员登录</h1>
          </div>
          <form className="grid gap-3.5" onSubmit={handleSubmit((values) => login.mutate(values))}>
            <div>
              <Label htmlFor="username">用户名</Label>
              <Input
                id="username"
                className="login-input mt-1.5 h-10"
                autoComplete="username"
                autoFocus
                aria-invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? 'login-username-error' : undefined}
                {...register('username')}
              />
              {errors.username && <div id="login-username-error"><FieldError message={errors.username.message} /></div>}
            </div>

            <div>
              <Label htmlFor="password">密码</Label>
              <Input
                id="password"
                type="password"
                className="login-input mt-1.5 h-10"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                {...register('password')}
              />
              {errors.password && <div id="login-password-error"><FieldError message={errors.password.message} /></div>}
              <button type="button" disabled className="mt-1.5 block text-xs font-medium text-muted opacity-75">
                忘记密码
              </button>
            </div>

            {/* 401 使用服务端统一文案，避免通过提示区分用户名不存在与密码错误。 */}
            {err && (
              <Alert tone="bad" className="px-3 py-2">
                {rateLimited ? '尝试次数过多，请稍后再试。' : errorMessage(err)}
              </Alert>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
              {login.isPending ? '登录中…' : '登录'}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  )
}
