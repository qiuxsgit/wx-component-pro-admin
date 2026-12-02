import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'

import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, errorMessage } from '@/lib/api'
import { useSetupUnlock } from '@/lib/queries'

import { FieldError } from './FieldError'
import { unlockSchema, type UnlockValues } from './schema'

export function StepUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UnlockValues>({ resolver: zodResolver(unlockSchema), defaultValues: { token: '' } })
  const unlock = useSetupUnlock()

  const failure = unlock.error
  const badToken = failure instanceof ApiError && failure.code === 401

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit((v) => unlock.mutate(v.token, { onSuccess: onUnlocked }))}
    >
      <p className="text-[13px] leading-relaxed text-muted">
        服务以未初始化状态启动时会生成一个一次性初始 token。它在服务端日志里，
        格式固定便于 grep：
      </p>
      <pre className="overflow-x-auto rounded-md border border-border bg-bg p-3 font-mono text-[12px] text-muted">
        grep &apos;INITIAL SETUP TOKEN&apos; /path/to/app.log
      </pre>
      <p className="text-[13px] leading-relaxed text-muted">
        它同时落盘在 <Mono>SETUP_TOKEN_FILE</Mono>（默认 <Mono>./data/initial-setup-token</Mono>，
        权限 0600）。多实例部署时，<strong>任意一台日志里的 token 都能解锁任意一台</strong>。
      </p>

      <div>
        <Label htmlFor="token">初始 token</Label>
        <Input
          id="token"
          className="mt-1.5 font-mono"
          autoComplete="off"
          spellCheck={false}
          placeholder="64 位十六进制字符"
          aria-invalid={Boolean(errors.token)}
          {...register('token')}
        />
        <FieldError message={errors.token?.message} />
      </div>

      {failure ? (
        <Alert tone="bad">
          {badToken
            ? '初始 token 不正确。请确认复制的是最新一次以未初始化状态启动时打出的那一条。'
            : errorMessage(failure)}
        </Alert>
      ) : null}

      <Button type="submit" disabled={unlock.isPending} className="w-full">
        {unlock.isPending ? '校验中…' : '解锁'}
      </Button>

      <p className="text-[12px] leading-relaxed text-faint">
        解锁后会拿到一个 <strong>15 分钟</strong>有效的初始化会话。超时只需重新解锁 ——
        初始 token 不会因为重启而轮换（它的摘要在缓存里带 30 天 TTL）。
        若 token 曾外泄，重启是空操作，必须
        <Mono> redis-cli DEL wxcp:setup:token </Mono>后再重启。
      </p>
    </form>
  )
}
