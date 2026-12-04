import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { FieldError } from '@/features/setup/FieldError'
import { useSaveSmsProviders, useSmsProviders } from '@/lib/queries'
import type { SmsProviderSettings } from '@/lib/types'

import { smsProvidersSchema, type SmsProvidersValues } from './smsProvidersSchema'

const TEXT_FIELDS = [
  { key: 'access_key_id', label: 'AccessKey ID', configured: 'access_key_id_configured' },
  { key: 'access_key_secret', label: 'AccessKey Secret', configured: 'access_key_secret_configured' },
  { key: 'sign_name', label: '短信签名', configured: null },
  { key: 'template_code', label: '模板编号', configured: null },
] as const

function SmsProvidersForm({ initial }: { initial: SmsProviderSettings[] }) {
  const save = useSaveSmsProviders()
  const [saved, setSaved] = useState(false)
  const { control, register, handleSubmit, reset, formState } = useForm<SmsProvidersValues>({
    resolver: zodResolver(smsProvidersSchema),
    defaultValues: {
      providers: initial.map((provider) => ({
        ...provider,
        access_key_id: '',
        access_key_secret: '',
      })),
    },
  })
  const { fields, move } = useFieldArray({ control, name: 'providers' })
  const busy = formState.isSubmitting

  function submit(event: FormEvent<HTMLFormElement>) {
    if (busy) {
      event.preventDefault()
      return
    }

    setSaved(false)
    void handleSubmit(async ({ providers }) => {
      const updates = providers.map((provider) => ({
        provider: provider.provider,
        enabled: provider.enabled,
        access_key_id: provider.access_key_id || undefined,
        access_key_secret: provider.access_key_secret || undefined,
        sign_name: provider.sign_name,
        template_code: provider.template_code,
      }))
      try {
        await save.mutateAsync({ providers: updates })
      } catch {
        return
      }

      reset({
        providers: providers.map((provider) => ({
          ...provider,
          access_key_id_configured: provider.access_key_id_configured || !!provider.access_key_id,
          access_key_secret_configured: provider.access_key_secret_configured || !!provider.access_key_secret,
          access_key_id: '',
          access_key_secret: '',
        })),
      })
      save.reset()
      setSaved(true)
    })(event)
  }

  if (fields.length === 0) {
    return <Alert>暂无可用的短信供应商。</Alert>
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {fields.map((provider, index) => {
          const name = provider.provider === 'aliyun' ? '阿里云短信' : provider.provider

          return (
            <Card key={provider.id} role="group" aria-labelledby={`${provider.id}-name`}>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle id={`${provider.id}-name`}>{name}</CardTitle>
                {fields.length > 1 ? (
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => move(index, index - 1)}>
                      <ArrowUp /> 上移
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>
                      <ArrowDown /> 下移
                    </Button>
                  </div>
                ) : null}
              </CardHeader>

              <CardContent>
                <Label className="mb-4 flex w-fit items-center gap-2">
                  <input type="checkbox" className="size-4 accent-accent" {...register(`providers.${index}.enabled`)} />
                  启用供应商
                </Label>
                <div className="grid gap-4 lg:grid-cols-2">
                  {TEXT_FIELDS.map(({ key, label, configured }) => {
                    const id = `${provider.id}-${key}`
                    const error = formState.errors.providers?.[index]?.[key]?.message
                    return (
                      <div key={key} className="min-w-0">
                        <Label htmlFor={id}>{label}</Label>
                        <Input
                          id={id}
                          className="mt-1.5"
                          type={key === 'access_key_secret' ? 'password' : 'text'}
                          autoComplete={key === 'access_key_secret' ? 'new-password' : 'off'}
                          spellCheck={false}
                          aria-invalid={!!error}
                          aria-describedby={configured ? `${id}-hint` : undefined}
                          {...register(`providers.${index}.${key}`)}
                        />
                        {configured ? (
                          <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
                            {label} {provider[configured] ? '已配置' : '未配置'}
                          </p>
                        ) : null}
                        <FieldError message={error} />
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </fieldset>
      {save.isError ? <ErrorBanner title="短信供应商设置保存失败" error={save.error} /> : null}
      {saved && !formState.isDirty ? <Alert tone="ok">短信供应商设置已保存</Alert> : null}
      <Button type="submit" disabled={busy}>{busy ? '保存中…' : '保存设置'}</Button>
    </form>
  )
}

export function SmsProvidersPage() {
  const query = useSmsProviders()

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="短信供应商"
        description="验证码短信按手机号在已启用的供应商中轮换。多家供应商按列表顺序轮换，停用的供应商会跳过。AccessKey 留空会沿用已有凭据。"
      />
      {query.data ? (
        <SmsProvidersForm initial={query.data.providers} />
      ) : query.isError ? (
        <ErrorBanner title="短信供应商设置加载失败" error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Skeleton className="h-56 w-full" />
      )}
    </div>
  )
}
