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
 * 服务端校验凭据后，在同一事务中写入服务商配置和所有者账号。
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
        首次初始化时将创建所有者账号。恢复服务商配置时，请填写现任所有者的用户名。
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
