import { Globe, Server } from 'lucide-react'

import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/lib/api'
import { usePublishComponentDomains } from '@/lib/queries'
import type { DomainPublishInput } from '@/lib/types'

import { difference, domainKinds, domainNames } from './domainValues'

const statuses = {
  published: '已发布', unchanged: '无变化', failed: '失败', unknown: '待核实', not_run: '未执行',
}

export function PublishDomainsDialog({ snapshots, onClose, onPublished, returnFocus }: {
  snapshots: DomainPublishInput
  onClose: () => void
  onPublished: (message: string) => void
  returnFocus: () => void
}) {
  const publish = usePublishComponentDomains()
  const groups = domainKinds.map(kind => {
    const { testing, published } = snapshots[kind]
    return { kind, testing, published, ...difference(published, testing) }
  })
  const count = groups.reduce((sum, x) => sum + x.removed.length, 0)
  const finished = publish.isSuccess || publish.isError

  function submit() {
    publish.mutate(snapshots, {
      onSuccess: result => {
        if (domainKinds.every(kind => ['published', 'unchanged'].includes(result[kind].status))) {
          onPublished(domainKinds.map(kind => domainNames[kind] + statuses[result[kind].status]).join('，') + '。两版已核对一致。')
        }
      },
    })
  }

  return (
    <Dialog open onOpenChange={open => !open && !publish.isPending && onClose()}>
      <DialogContent className="w-[min(40rem,calc(100vw-2rem))]" closeDisabled={publish.isPending}
        onCloseAutoFocus={event => { event.preventDefault(); returnFocus() }}>
        <DialogHeader>
          <DialogTitle>{finished ? '全网发布结果' : '确认发布至全网'}</DialogTitle>
          <DialogDescription>按测试版完整列表更新两类服务商域名。已一致的类别会跳过，搜索和勾选不影响范围。</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {groups.map(({ kind, testing, published, added, removed }) => {
            const result = publish.data?.[kind]
            return <Card key={kind} className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-raised px-3 py-2.5">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {kind === 'server' ? <Server className="size-4" /> : <Globe className="size-4" />}{domainNames[kind]}
                </div>
                {result ? <Badge tone={result.status === 'published' ? 'ok' : result.status === 'failed' ? 'bad' : result.status === 'unknown' ? 'warn' : 'idle'}>{statuses[result.status]}</Badge>
                  : added.length + removed.length ? <span className="text-xs text-muted">全网 {published.length} 个 → {testing.length} 个</span>
                    : <Badge tone="idle">无变化，跳过</Badge>}
              </div>
              {result?.message && <p className="break-all p-3 text-[13px]">{result.message}</p>}
              {!finished && !!(added.length + removed.length) && <div className="grid grid-cols-2 divide-x divide-border">
                {([['新增', added], ['移除', removed]] as const).map(([label, names]) => (
                  <div key={label} className="space-y-1.5 p-3">
                    <div className={label === '移除' && names.length ? 'text-[13px] font-medium text-warn' : 'text-[13px] font-medium'}>{label} {names.length} 个</div>
                    {names.length ? names.map(name => <Mono key={name} className="block break-all">{name}</Mono>) : <div className="text-xs text-faint">无</div>}
                  </div>
                ))}
              </div>}
            </Card>
          })}
          {publish.error && <Alert tone="bad">{errorMessage(publish.error)}</Alert>}
          {finished ? <Alert tone="warn">请核对最新状态。再次发布时将重新获取两类域名。</Alert>
            : !!count && <Alert tone="warn">移除后，依赖这些域名的小程序下次发布时可能无法访问它们。</Alert>}
          <p className="text-xs leading-relaxed text-muted">仅适用于已首次全网发布的平台。先发布服务器域名，再发布业务域名。两类分别核对结果，不会发布小程序代码。</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={publish.isPending} onClick={onClose}>{finished ? '完成' : '取消'}</Button>
          {!finished && <Button disabled={publish.isPending} variant={count ? 'danger' : 'default'} onClick={submit}>
            {count ? '确认发布并移除 ' + count + ' 个域名' : '确认发布'}
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
