import { Info, Search, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Pagination } from '@/components/Pagination'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { usePlatformTenants, useSaveTemplateProject } from '@/lib/queries'
import type { TemplateProject, TemplateVisibility } from '@/lib/types'

const choiceClass = 'flex cursor-pointer items-start gap-2.5 rounded-md border border-border-strong p-3 has-[:checked]:border-accent has-[:checked]:bg-raised'
const pageSize = 20

export function TemplateProjectDialog({ project, onClose, onSaved, onRestoreFocus }: {
  project?: TemplateProject
  onClose: () => void
  onSaved: (project: TemplateProject) => void
  onRestoreFocus: () => void
}) {
  const [name, setName] = useState('')
  const initialSources = project?.source_appids ?? []
  const [sources, setSources] = useState(initialSources.join(', '))
  const source_appids = [...new Set(sources.split(/[\s,，]+/).filter(Boolean))]
  const sourcesChanged = source_appids.join(',') !== initialSources.join(',')
  const [visibility, setVisibility] = useState<TemplateVisibility>(project?.visibility ?? 2)
  const [selected, setSelected] = useState(() => new Map(project?.tenants.map((tenant) => [tenant.tenant_id, tenant.name]) ?? []))
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const scopeOptions = useRef<HTMLFieldSetElement>(null)
  const isCommon = visibility === 1
  const tenants = usePlatformTenants({ q: query, limit: pageSize, offset }, !isCommon)
  const update = useSaveTemplateProject()
  const changed = project ? sourcesChanged || visibility !== project.visibility || (!isCommon && (
    selected.size !== project.tenants.length || project.tenants.some((tenant) => !selected.has(tenant.tenant_id))
  )) : Boolean(name.trim())

  function rememberTenantNames() {
    const page = tenants.data?.items ?? []
    setSelected((previous) => {
      const next = new Map(previous)
      for (const tenant of page) {
        if (next.has(tenant.tenant_id)) next.set(tenant.tenant_id, tenant.name)
      }
      return next
    })
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    rememberTenantNames()
    setQuery(String(new FormData(event.currentTarget).get('q') ?? '').trim())
    setOffset(0)
  }

  function selectTenant(id: string, name: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous)
      if (checked) next.set(id, name)
      else next.delete(id)
      return next
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !update.isPending) onClose() }}>
      <DialogContent
        className="max-w-[520px]"
        closeDisabled={update.isPending}
        onOpenAutoFocus={(event) => {
          if (!project) return
          event.preventDefault()
          scopeOptions.current?.querySelector<HTMLInputElement>('input:checked')?.focus()
        }}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}
      >
        <DialogHeader>
          <DialogTitle className="text-lg">{project ? '编辑模板项目' : '新建模板项目'}</DialogTitle>
          <DialogDescription>{project?.name ?? '项目范围适用于已有版本和以后加入的版本。'}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!project ? (
            <div className="space-y-1.5">
              <label htmlFor="template-project-name" className="text-[13px] font-semibold">项目名称</label>
              <Input id="template-project-name" value={name} maxLength={40} placeholder="例如，商城"
                onChange={(event) => setName(event.target.value)} disabled={update.isPending} />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <label htmlFor="template-project-sources" className="text-[13px] font-semibold">开发 AppID</label>
            <Input id="template-project-sources" value={sources} placeholder="多个 AppID 用逗号或空格分隔"
              onChange={(event) => setSources(event.target.value)} disabled={update.isPending} />
            <p className="text-xs text-muted">
              开启开发者模式的工作空间可查看本项目关联的草稿。共用同一开发 AppID 的不同产品的草稿会一起显示。
            </p>
          </div>
          <fieldset ref={scopeOptions} disabled={update.isPending} className="space-y-2">
            <legend className="mb-2 text-[13px] font-semibold">租户可见范围</legend>
            <label className={choiceClass}>
              <input className="mt-1 accent-accent" type="radio" name="visibility" checked={!isCommon} onChange={() => setVisibility(2)} />
              <span className="text-[13px]"><strong>专用</strong><span className="mt-0.5 block text-xs text-muted">仅分配的租户可见。未分配时，租户侧不显示。</span></span>
            </label>
            <label className={choiceClass}>
              <input className="mt-1 accent-accent" type="radio" name="visibility" checked={isCommon} onChange={() => setVisibility(1)} />
              <span className="text-[13px]"><strong>通用</strong><span className="mt-0.5 block text-xs text-muted">所有租户可见，包括今后创建的租户。</span></span>
            </label>
          </fieldset>

          {isCommon && project?.visibility === 2 ? (
            <Alert tone="warn" className="flex items-start gap-2">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              {project.tenants.length
                ? `保存后所有租户都可见，并清除原有 ${project.tenants.length} 个租户的分配。`
                : '保存后所有租户都可见。'}
            </Alert>
          ) : null}

          {!isCommon ? (
            <fieldset disabled={update.isPending} className="min-w-0 space-y-2.5">
              <legend className="sr-only">分配租户</legend>
              <div className="flex justify-between gap-2 text-[13px]">
                <h3 className="font-semibold">分配租户</h3>
                <span className="text-muted" aria-live="polite">已选 {selected.size} 个</span>
              </div>
              <form className="relative" onSubmit={search}>
                <Input name="q" type="search" defaultValue={query} aria-label="搜索租户名称或所有者手机号" placeholder="搜索租户名称或所有者手机号" className="pr-10 text-[13px]" />
                <Button type="submit" variant="ghost" size="icon" aria-label="搜索租户" className="absolute inset-y-0 right-0">
                  <Search />
                </Button>
              </form>
              {selected.size ? (
                <ul className="flex flex-wrap gap-1.5" aria-label="已选租户">
                  {[...selected].map(([id, knownName]) => {
                    const name = tenants.data?.items.find((tenant) => tenant.tenant_id === id)?.name || knownName
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          className="flex max-w-full items-center gap-1.5 rounded border border-border-strong bg-raised px-2 py-1 text-xs text-muted hover:text-fg"
                          aria-label={`移除 ${name || '租户'}，ID ${id}`}
                          onClick={() => selectTenant(id, '', false)}
                        >
                          {name || '租户 ID'} <Mono className="text-xs">{id}</Mono><X aria-hidden className="size-3.5" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {tenants.isPending ? <Skeleton className="h-32 w-full" /> : null}
              {tenants.isError ? <ErrorBanner title="租户加载失败" error={tenants.error} onRetry={() => void tenants.refetch()} /> : null}
              {tenants.isSuccess && !tenants.data.items.length && !tenants.data.total ? (
                <EmptyState title={query ? '没有匹配的租户' : '暂无租户'} />
              ) : null}
              {tenants.data?.total ? (
                <div className="overflow-hidden rounded-md border border-border">
                  {tenants.data.items.map((tenant) => (
                    <label key={tenant.tenant_id} className="flex cursor-pointer items-start gap-2.5 border-b border-border px-3 py-2.5 last:border-b-0 hover:bg-raised">
                      <input
                        type="checkbox"
                        className="mt-1 accent-accent"
                        checked={selected.has(tenant.tenant_id)}
                        onChange={(event) => selectTenant(tenant.tenant_id, tenant.name, event.target.checked)}
                      />
                      <span className="min-w-0 flex-1 text-[13px]">
                        <span className="block break-words">{tenant.name}</span>
                        <Mono className="mt-0.5 block text-xs text-muted">{tenant.owner_phone} · ID {tenant.tenant_id}</Mono>
                      </span>
                      {tenant.status === 0 ? <Badge tone="neutral">已停用</Badge> : null}
                    </label>
                  ))}
                  {tenants.data.total > pageSize ? (
                    <Pagination total={tenants.data.total} limit={pageSize} offset={offset} onChange={(next) => { rememberTenantNames(); setOffset(next) }} />
                  ) : null}
                </div>
              ) : null}
              <p className="text-xs text-muted">
                {selected.size ? '停用的租户恢复启用后，可使用已分配的模板。' : '尚未选择租户。保存后，项目下的模板对租户不可见。'}
              </p>
            </fieldset>
          ) : null}
          {project ? <p className="text-xs text-muted">保存后，范围将应用于项目下的 {project.template_count} 个版本和后续版本。</p> : null}
          {update.isError ? <ErrorBanner title="保存项目失败" error={update.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose} disabled={update.isPending}>取消</Button>
          <Button size="sm" disabled={!changed || update.isPending} onClick={() => update.mutate({
            project,
            name: name.trim(),
            scope: { source_appids, visibility, tenant_ids: isCommon ? [] : [...selected.keys()] },
          }, { onSuccess: onSaved })}>
            {update.isPending ? '保存中…' : project ? '保存项目' : '创建项目'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
