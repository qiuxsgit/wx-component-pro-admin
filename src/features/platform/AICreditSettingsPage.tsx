import { useState, type FormEvent } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useAICreditSettings, useSaveAICreditSettings } from '@/lib/queries'

function PointValueForm({ value }: { value: string }) {
  const [input, setInput] = useState(/^0(?:\.0+)?$/.test(value) ? '' : value)
  const [notice, setNotice] = useState('')
  const save = useSaveAICreditSettings()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(input.trim(), { onSuccess: () => setNotice('点值已保存') })
  }

  return (
    <Card className="max-w-xl p-4">
      <form onSubmit={submit} className="space-y-3">
        {save.isError && <ErrorBanner title="保存点值失败" error={save.error} />}
        {notice && <p role="status" className="text-sm text-ok">{notice}</p>}
        <div className="space-y-1">
          <Label htmlFor="ai-point-value">每点金额（人民币元）</Label>
          <Input id="ai-point-value" inputMode="decimal" required value={input}
            onChange={(event) => { setInput(event.currentTarget.value); setNotice('') }} />
        </div>
        <p className="text-sm text-muted">扣点按实际用量计价，整次操作向上取整一次。</p>
        <Button type="submit" disabled={save.isPending}>保存点值</Button>
      </form>
    </Card>
  )
}

export function AICreditSettingsPage() {
  const query = useAICreditSettings()
  return (
    <>
      <PageHeader title="AI 计费" description={query.data?.enabled ? '工作空间 AI 计费已启用。' : '工作空间 AI 计费尚未启用。'} />
      {query.isPending && <Skeleton className="h-32 max-w-xl" />}
      {query.isError && <ErrorBanner title="加载 AI 计费设置失败" error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && <PointValueForm value={query.data.point_value} />}
    </>
  )
}
