import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAssignTemplateProject } from '@/lib/queries'
import type { CodeTemplate, TemplateProject } from '@/lib/types'

import { TemplateProjectScopeSummary, TemplateProjectSelect } from './TemplateProjectsPanel'

export function TemplateProjectAssignmentDialog({ template, projects, onClose, onSaved, onRestoreFocus }: {
  template: CodeTemplate
  projects: TemplateProject[]
  onClose: () => void
  onSaved: () => void
  onRestoreFocus: () => void
}) {
  const [projectID, setProjectID] = useState('')
  const save = useAssignTemplateProject()
  const current = template.project
  const target = projects.find((project) => project.project_id === projectID)
  const compareTenants = current?.visibility !== 1 && target?.visibility === 2
  const added = compareTenants
    ? target.tenants.filter((tenant) => !current?.tenants.some((before) => tenant.tenant_id === before.tenant_id))
    : []
  const removed = compareTenants
    ? (current?.tenants ?? []).filter((tenant) => !target.tenants.some((after) => tenant.tenant_id === after.tenant_id))
    : []

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose() }}>
      <DialogContent className="max-w-[520px]" closeDisabled={save.isPending}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}>
        <DialogHeader>
          <DialogTitle>设置所属项目</DialogTitle>
          <DialogDescription>版本 <Mono>{template.user_version || '—'}</Mono> · 模板 ID <Mono>{template.template_id}</Mono></DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-[13px]">
          <Alert tone="idle">
            <strong>当前范围</strong>
            <p>{current?.name ?? '未归项目'} · <TemplateProjectScopeSummary project={current} /></p>
          </Alert>
          <div className="space-y-1.5">
            <label className="font-semibold" htmlFor="assign-template-project">目标项目</label>
            <TemplateProjectSelect id="assign-template-project" projects={projects} value={projectID}
              onChange={setProjectID} disabled={save.isPending} />
          </div>
          {target ? (
            <Alert tone={added.length || removed.length || current?.visibility !== target.visibility ? 'warn' : 'idle'}>
              <strong>保存后 · {target.name}</strong>
              <p><TemplateProjectScopeSummary project={target} /></p>
              {added.length ? <p>新增可见：{added.map((tenant) => tenant.name).join('、')}</p> : null}
              {removed.length ? <p>取消可见：{removed.map((tenant) => tenant.name).join('、')}</p> : null}
            </Alert>
          ) : null}
          {save.isError ? <ErrorBanner title="保存所属项目失败" error={save.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose} disabled={save.isPending}>取消</Button>
          <Button size="sm" onClick={() => save.mutate({ template, projectID }, { onSuccess: onSaved })}
            disabled={!target || projectID === current?.project_id || save.isPending}>保存归属</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
