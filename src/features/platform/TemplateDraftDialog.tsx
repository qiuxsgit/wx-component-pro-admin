import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { templateTypeLabel } from '@/lib/enums'
import { useAddTemplate } from '@/lib/queries'
import type { TemplateDraft, TemplateImport, TemplateProject } from '@/lib/types'

import { TemplateProjectDialog } from './TemplateProjectDialog'
import { TemplateProjectScopeSummary, TemplateProjectSelect } from './TemplateProjectsPanel'

export function TemplateDraftDialog({ draft, projects, projectsError, retryProjects, onClose, onAdded, onRestoreFocus }: {
  draft: TemplateDraft
  projects?: TemplateProject[]
  projectsError: Error | null
  retryProjects: () => void
  onClose: () => void
  onAdded: (result: TemplateImport, project: TemplateProject) => void
  onRestoreFocus: () => void
}) {
  const [type, setType] = useState<0 | 1 | null>(null)
  const [projectID, setProjectID] = useState('')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<TemplateProject>()
  const add = useAddTemplate()
  const choices = created && !projects?.some((project) => project.project_id === created.project_id)
    ? [...(projects ?? []), created]
    : projects ?? []
  const project = choices.find((option) => option.project_id === projectID)

  if (creating) {
    return <TemplateProjectDialog
      onClose={() => setCreating(false)}
      onSaved={(next) => { setCreated(next); setProjectID(next.project_id); setCreating(false) }}
      onRestoreFocus={() => document.getElementById('draft-template-project')?.focus()}
    />
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !add.isPending) onClose() }}>
      <DialogContent className="max-w-[470px]" closeDisabled={add.isPending}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}>
        <DialogHeader>
          <DialogTitle className="text-lg">加入模板库</DialogTitle>
          <DialogDescription>版本 <Mono>{draft.user_version || '—'}</Mono> · 草稿 ID <Mono>{draft.draft_id}</Mono></DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <fieldset className="space-y-2" disabled={add.isPending}>
            <legend className="mb-2 text-[13px] font-semibold">微信类型</legend>
            {([0, 1] as const).map((option) => (
              <label key={option} className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border-strong p-3 has-[:checked]:border-accent has-[:checked]:bg-raised">
                <input type="radio" name="template-type" className="mt-1 accent-accent" checked={type === option} onChange={() => setType(option)} />
                <span className="text-[13px]">
                  <strong>{templateTypeLabel(option)}</strong>
                  <span className="mt-0.5 block text-xs text-muted">
                    {option === 0 ? '加入后即可用于小程序代码上传。' : '通过微信审核后，才可用于小程序代码上传。'}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-semibold" htmlFor="draft-template-project">所属项目</label>
              <Button size="sm" variant="link" className="p-0" disabled={add.isPending} onClick={() => setCreating(true)}>新建项目</Button>
            </div>
            <TemplateProjectSelect id="draft-template-project" projects={choices} value={projectID}
              onChange={setProjectID} disabled={add.isPending || !choices.length} />
            {projectsError ? <ErrorBanner title="项目加载失败" error={projectsError} onRetry={retryProjects} /> : null}
            {!projects && !projectsError ? <p className="text-xs text-muted">正在读取模板项目…</p> : null}
            {projects?.length === 0 && !created ? <p className="text-xs text-muted">请先新建模板项目。</p> : null}
            {project ? (
              <div className="rounded-md border border-border bg-raised p-2.5 text-[13px]">
                <strong>继承项目可见范围</strong>
                <p><TemplateProjectScopeSummary project={project} /></p>
              </div>
            ) : null}
          </div>
          {add.isError ? <ErrorBanner title="加入模板库失败" error={add.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose} disabled={add.isPending}>取消</Button>
          <Button size="sm" disabled={type === null || !project || add.isPending} onClick={() => {
            if (type !== null && project) add.mutate({
              draft_id: draft.draft_id,
              draft_created_at: draft.create_time,
              template_type: type,
              project_id: project.project_id,
            }, { onSuccess: (result) => onAdded(result, project) })
          }}>
            {add.isPending ? '加入中…' : '确认加入'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
