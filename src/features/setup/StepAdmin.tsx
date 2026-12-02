import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { FieldError } from './FieldError'
import { MAX_PASSWORD_BYTES, MIN_PASSWORD_BYTES, adminSchema, type AdminValues } from './schema'

/**
 * 第 2 步只在浏览器内存里暂存，随第 3 步一起提交。
 *
 * 服务端 Complete 的四步顺序是「校验凭据 → 建管理员 → 写配置 → 装配」：
 * 凭据非法要在留下任何痕迹之前失败，所以账号不能单独先建。
 */
export function StepAdmin({
  initial,
  onNext,
  onBack,
}: {
  initial: AdminValues | null
  onNext: (v: AdminValues) => void
  onBack: () => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminValues>({
    resolver: zodResolver(adminSchema),
    defaultValues: initial ?? { username: '', password: '', confirm: '' },
  })

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onNext)}>
      <p className="text-[13px] leading-relaxed text-muted">
        这是<strong>唯一</strong>的管理员账号。本服务不做多用户、不做角色 ——
        它只是"管理这个服务的人"，与微信侧的业务用户体系无关。
      </p>

      <div>
        <Label htmlFor="username">用户名</Label>
        <Input
          id="username"
          className="mt-1.5"
          autoComplete="username"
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
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          {...register('password')}
        />
        <FieldError message={errors.password?.message} />
        <p className="mt-1 text-[12px] text-faint">
          {MIN_PASSWORD_BYTES}–{MAX_PASSWORD_BYTES} 字节。数的是字节不是字符：一个汉字 3 字节，
          上限来自 bcrypt 本身。
        </p>
      </div>

      <div>
        <Label htmlFor="confirm">确认密码</Label>
        <Input
          id="confirm"
          type="password"
          className="mt-1.5"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirm)}
          {...register('confirm')}
        />
        <FieldError message={errors.confirm?.message} />
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onBack}>
          上一步
        </Button>
        <Button type="submit" className="flex-1">
          下一步
        </Button>
      </div>
    </form>
  )
}
