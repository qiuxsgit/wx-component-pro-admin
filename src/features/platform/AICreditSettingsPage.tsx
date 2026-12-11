import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useController, useForm } from 'react-hook-form'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useAICreditSettings, useSaveAICreditSettings } from '@/lib/queries'
import type { AICreditSettings } from '@/lib/types'

import { aiCreditSettingsSchema } from './aiCreditSettingsSchema'

function CreditSettingsForm({ settings }: { settings: AICreditSettings }) {
  const [notice, setNotice] = useState('')
  const save = useSaveAICreditSettings()
  const { control, register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(aiCreditSettingsSchema),
    values: settings,
  })
  const { field: enabled } = useController({ name: 'enabled', control })
  const submit = handleSubmit((input) => {
    setNotice('')
    save.mutate(input, { onSuccess: () => setNotice('计费设置已保存') })
  })

  return (
    <Card className="max-w-xl p-4">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {save.isError && <ErrorBanner title="保存计费设置失败" error={save.error} />}
        <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <Label id="ai-credit-enabled-label" htmlFor="ai-credit-enabled" className="text-fg">工作空间 AI 计费</Label>
            <p id="ai-credit-enabled-help" className="mt-1 text-[13px] text-muted">保存后对所有工作空间新发起的 AI 操作生效。</p>
          </div>
          <button
            id="ai-credit-enabled"
            type="button"
            role="switch"
            aria-checked={enabled.value}
            aria-labelledby="ai-credit-enabled-label"
            aria-describedby="ai-credit-enabled-help"
            className="inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border-strong bg-raised p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-accent aria-checked:border-accent aria-checked:bg-accent [&[aria-checked=true]>span]:translate-x-5"
            disabled={save.isPending}
            onClick={() => { enabled.onChange(!enabled.value); setNotice('') }}
          >
            <span className="size-4 rounded-full bg-fg transition-transform motion-reduce:transition-none" />
          </button>
        </div>
        <div className="max-w-68 space-y-1">
          <Label htmlFor="ai-point-value">每点金额（人民币元）</Label>
          <Input id="ai-point-value" inputMode="decimal" required aria-invalid={Boolean(errors.point_value)}
            aria-describedby={errors.point_value ? 'ai-point-value-error' : undefined}
            disabled={save.isPending}
            {...register('point_value', { onChange: () => setNotice('') })} />
          {errors.point_value && <p id="ai-point-value-error" className="text-[13px] text-bad">{errors.point_value.message}</p>}
        </div>
        <p className="text-[13px] text-muted">每次操作结束后结算，整笔向上取整一次。</p>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={save.isPending}>保存计费设置</Button>
          <span role="status" className="text-[13px] text-ok">{notice}</span>
        </div>
      </form>
    </Card>
  )
}

export function AICreditSettingsPage() {
  const query = useAICreditSettings()
  return (
    <>
      <PageHeader title="AI 计费" description={query.data && <>
        <span>{query.data.enabled ? '工作空间 AI 计费已启用。' : '工作空间 AI 计费尚未启用。'}</span>
        {'关闭期间仍记录 AI 用量和模型成本。'}
      </>} />
      {query.isPending && <Skeleton className="h-32 max-w-xl" />}
      {query.isError && <ErrorBanner title="加载 AI 计费设置失败" error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && <CreditSettingsForm settings={query.data} />}
    </>
  )
}
