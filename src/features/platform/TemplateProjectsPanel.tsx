import { Globe, Lock, Plus } from 'lucide-react'
import { useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { TemplateProject } from '@/lib/types'

export function TemplateProjectScope({ project }: { project: TemplateProject | null }) {
  if (!project) return <div className="flex items-center gap-1.5 text-muted"><Lock className="size-3.5" />租户不可见</div>
  const common = project.visibility === 1
  const count = project.tenants.length
  const Icon = common ? Globe : Lock
  return (
    <>
      <div className="flex items-center gap-1.5 font-medium">
        <Icon aria-hidden className="size-3.5" />
        {common ? '通用' : '专用'}
      </div>
      <div className={common || count ? 'mt-0.5 text-xs text-muted' : 'mt-0.5 text-xs text-warn'}>
        {common ? '所有租户可见' : count ? `已分配 ${count} 个租户` : '未分配'}
      </div>
    </>
  )
}

export function TemplateProjectScopeSummary({ project }: { project: TemplateProject | null }) {
  if (!project) return <>租户不可见</>
  if (project.visibility === 1) return <>所有租户可见，包括以后新建的租户</>
  return <>{project.tenants.map((tenant) => tenant.name).join('、') || '未分配，租户不可见'}</>
}

export function TemplateProjectSelect({ id, projects, value, onChange, disabled }: {
  id: string
  projects: TemplateProject[]
  value: string
  onChange: (projectID: string) => void
  disabled?: boolean
}) {
  return (
    <select id={id} className="h-9 w-full rounded-md border border-border-strong bg-bg px-2.5 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-accent"
      value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      <option value="">请选择项目</option>
      {projects.map((project) => (
        <option key={project.project_id} value={project.project_id}>
          {project.name} · {project.visibility === 1 ? '所有租户可见'
            : project.tenants.length ? `已分配 ${project.tenants.length} 个租户` : '未分配'}
        </option>
      ))}
    </select>
  )
}

export function TemplateProjectsPanel({ projects, onEdit, onCreate, onVersions }: {
  projects: TemplateProject[]
  onEdit: (project: TemplateProject, trigger: HTMLButtonElement) => void
  onCreate: (trigger: HTMLButtonElement) => void
  onVersions: (project: TemplateProject) => void
}) {
  const [search, setSearch] = useState('')
  const visible = projects.filter((project) => project.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <Card className="overflow-hidden">
      {projects.length ? (
        <div className="flex items-center justify-between gap-3 p-3">
          <Input className="w-56" type="search" aria-label="搜索项目名称" placeholder="搜索项目名称"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <span className="text-[13px] text-muted" aria-live="polite">{visible.length} 个项目</span>
        </div>
      ) : null}
      {visible.length ? (
        <Table aria-label="模板项目">
          <TableHeader className="bg-raised">
            <TableRow>
              <TableHead className="w-16">序号</TableHead>
              <TableHead>项目名称</TableHead>
              <TableHead>开发 AppID</TableHead>
              <TableHead className="w-48">租户可见范围</TableHead>
              <TableHead className="w-36">模板版本</TableHead>
              <TableHead className="w-40">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((project, index) => (
              <TableRow key={project.project_id}>
                <TableCell>{index + 1}</TableCell>
                <TableCell className="font-semibold">{project.name}</TableCell>
                <TableCell>
                  {project.source_appids?.length
                    ? project.source_appids.map((appid) => <Mono key={appid} className="block">{appid}</Mono>)
                    : '未关联'}
                </TableCell>
                <TableCell><TemplateProjectScope project={project} /></TableCell>
                <TableCell>
                  <Button size="sm" variant="link" className="p-0" aria-label={`查看 ${project.name} 的版本`}
                    onClick={() => onVersions(project)}>{project.template_count} 个版本</Button>
                </TableCell>
                <TableCell>
                  <Button size="sm" variant="outline" aria-label={`编辑项目，${project.name}`}
                    onClick={(event) => onEdit(project, event.currentTarget)}>编辑项目</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState title={projects.length ? '没有匹配的模板项目' : '暂无模板项目'}
          action={projects.length
            ? <Button size="sm" variant="outline" onClick={() => setSearch('')}>清除搜索</Button>
            : <Button size="sm" onClick={(event) => onCreate(event.currentTarget)}><Plus />新建项目</Button>} />
      )}
    </Card>
  )
}
