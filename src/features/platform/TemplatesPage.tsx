import { useQueryClient } from '@tanstack/react-query'
import { Boxes, Folder, Inbox, Plus, RotateCw, Search, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { templateTypeLabel } from '@/lib/enums'
import { formatUnixTime } from '@/lib/format'
import { qk, useCodeTemplates, useDrafts, useTemplateImports, useTemplateProjects } from '@/lib/queries'
import type { CodeTemplate, TemplateDraft, TemplateImport, TemplateProject } from '@/lib/types'

import { DeleteTemplateDialog } from './DeleteTemplateDialog'
import { TemplateDraftDialog } from './TemplateDraftDialog'
import { TemplateImportDialog } from './TemplateImportDialog'
import { TemplateProjectAssignmentDialog } from './TemplateProjectAssignmentDialog'
import { TemplateProjectDialog } from './TemplateProjectDialog'
import { TemplateProjectsPanel, TemplateProjectScope } from './TemplateProjectsPanel'

const filterClass = 'h-9 max-w-full rounded-md border border-border-strong bg-bg px-2.5 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-accent'

function TemplateIdentity({ version, id, label }: { version: string; id: string; label: string }) {
  return (
    <>
      <Mono className="text-sm font-semibold">{version || '—'}</Mono>
      <div className="mt-0.5 text-xs text-muted">{label} <Mono>{id}</Mono></div>
    </>
  )
}

function TemplateTime({ timestamp }: { timestamp: number }) {
  const [date, time] = formatUnixTime(timestamp).split(' ')
  return (
    <Mono className="text-xs text-muted">
      {date}{time ? <> <span className="block">{time}</span></> : null}
    </Mono>
  )
}

export function TemplatesPage() {
  const queryClient = useQueryClient()
  const drafts = useDrafts()
  const projects = useTemplateProjects()
  const imports = useTemplateImports()
  const ordinary = useCodeTemplates(0)
  const standard = useCodeTemplates(1)
  const [addingDraft, setAddingDraft] = useState<TemplateDraft | null>(null)
  const [deleting, setDeleting] = useState<CodeTemplate | null>(null)
  const [tab, setTab] = useState('templates')
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState('all')
  const [projectFilter, setProjectFilter] = useState('all')
  const [projectEditor, setProjectEditor] = useState<TemplateProject | 'new' | null>(null)
  const [pendingImport, setPendingImport] = useState<TemplateImport | null>(null)
  const [showPending, setShowPending] = useState(false)
  const [type, setType] = useState('all')
  const [editing, setEditing] = useState<CodeTemplate | null>(null)
  const [notice, setNotice] = useState('')
  const rowTrigger = useRef<HTMLButtonElement>(null)
  const libraryTab = useRef<HTMLButtonElement>(null)
  const draftsTab = useRef<HTMLButtonElement>(null)
  const projectsTab = useRef<HTMLButtonElement>(null)

  const templates = [...(ordinary.data ?? []), ...(standard.data ?? [])]
    .sort((a, b) => b.create_time - a.create_time)
  const term = search.trim().toLowerCase()
  const visible = templates.filter((template) => {
    const { project } = template
    const matchesScope = scope === 'all' || (scope === 'common' && project?.visibility === 1)
      || (scope === 'private' && project?.visibility === 2)
      || (scope === 'unassigned' && project?.visibility === 2 && project.tenants.length === 0)
    return matchesScope && (projectFilter === 'all' || projectFilter === (project?.project_id ?? 'none')) && (type === 'all' || type === String(template.template_type))
      && (template.template_id.includes(term) || template.user_version.toLowerCase().includes(term))
  })
  const complete = ordinary.isSuccess && standard.isSuccess
  const loadingTemplates = ordinary.isPending || standard.isPending
  const refreshing = tab === 'drafts' ? drafts.isFetching : tab === 'projects' ? projects.isFetching
    : ordinary.isFetching || standard.isFetching || imports.isFetching

  function clearFilters() {
    setSearch('')
    setScope('all')
    setProjectFilter('all')
    setType('all')
  }

  function refresh() {
    if (tab === 'drafts') {
      void drafts.refetch()
    } else if (tab === 'projects') {
      void projects.refetch()
    } else {
      void imports.refetch()
      void ordinary.refetch()
      void standard.refetch()
    }
  }

  function browseDrafts() {
    setTab('drafts')
    setNotice('')
    draftsTab.current?.focus()
  }

  function restoreFocus() {
    const trigger = rowTrigger.current
    if (trigger?.isConnected && !trigger.disabled) trigger.focus()
    else (tab === 'drafts' ? draftsTab : tab === 'projects' ? projectsTab : libraryTab).current?.focus()
  }

  async function refreshTemplate(template: CodeTemplate) {
    const type = template.template_type === 1 ? 1 : 0
    const key = [...qk.templates, type]
    const previousUpdates = queryClient.getQueryState(key)?.dataUpdateCount
    const result = await (type === 1 ? standard : ordinary).refetch()
    // A canceled refetch can resolve with the previous successful data.
    if (!result.isSuccess || result.fetchStatus !== 'idle'
      || queryClient.getQueryState(key)?.dataUpdateCount === previousUpdates) return 'unknown'
    return result.data.some((item) => item.template_id === template.template_id) ? 'present' : 'absent'
  }

  return (
    <div>
      <PageHeader
        title={<span className="text-2xl">代码模板库</span>}
        description="管理小程序代码模板，设置项目的开发 AppID 和租户可见范围。"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
              <RotateCw className={refreshing ? 'animate-spin' : undefined} />
              刷新
            </Button>
            {tab === 'templates' ? <Button size="sm" onClick={browseDrafts}><Plus />从草稿添加</Button> : null}
            {tab === 'projects' ? (
              <Button size="sm" onClick={(event) => { rowTrigger.current = event.currentTarget; setProjectEditor('new') }}>
                <Plus />新建项目
              </Button>
            ) : null}
          </>
        }
      />

      <Tabs value={tab} onValueChange={(value) => { setTab(value); setNotice('') }}>
        <TabsList aria-label="代码模板库视图" className="gap-3">
          <TabsTrigger ref={libraryTab} value="templates" className="inline-flex items-center gap-1.5">
            <Boxes className="size-4" />模板库
            {complete ? <Badge tone="neutral">{templates.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger ref={draftsTab} value="drafts" className="inline-flex items-center gap-1.5">
            <Inbox className="size-4" />草稿箱
            {drafts.isSuccess ? <Badge tone="neutral">{drafts.data.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger ref={projectsTab} value="projects" className="inline-flex items-center gap-1.5">
            <Folder className="size-4" />模板项目
            {projects.isSuccess ? <Badge tone="neutral">{projects.data.length}</Badge> : null}
          </TabsTrigger>
        </TabsList>

        {notice ? (
          <Alert tone="ok" role="status" className="mt-4 flex items-center justify-between gap-2 py-2">
            {notice}
            <Button size="icon" variant="ghost" aria-label="关闭提示" onClick={() => { setNotice(''); restoreFocus() }}><X /></Button>
          </Alert>
        ) : null}

        <TabsContent value="projects">
          {projects.isPending ? <Skeleton className="h-40 w-full" /> : null}
          {projects.isError ? <ErrorBanner title="模板项目加载失败" error={projects.error} onRetry={() => void projects.refetch()} /> : null}
          {projects.isSuccess ? (
            <TemplateProjectsPanel projects={projects.data}
              onCreate={(trigger) => { rowTrigger.current = trigger; setProjectEditor('new') }}
              onEdit={(project, trigger) => { rowTrigger.current = trigger; setProjectEditor(project) }}
              onVersions={(project) => {
                clearFilters()
                setProjectFilter(project.project_id)
                setNotice('')
                setTab('templates')
                libraryTab.current?.focus()
              }} />
          ) : null}
        </TabsContent>
        <TabsContent value="templates">
          {ordinary.isError ? (
            <ErrorBanner title="普通模板加载失败" error={ordinary.error} onRetry={() => void ordinary.refetch()} />
          ) : null}
          {standard.isError ? (
            <ErrorBanner title="标准模板加载失败" error={standard.error} onRetry={() => void standard.refetch()} />
          ) : null}
          {projects.isError ? <ErrorBanner title="模板项目加载失败" error={projects.error} onRetry={() => void projects.refetch()} /> : null}
          {imports.isError ? <ErrorBanner title="待确认归属加载失败" error={imports.error} onRetry={() => void imports.refetch()} /> : null}
          {imports.data?.length ? (
            <Alert tone="warn" className="mb-4">
              <div className="flex items-center justify-between gap-2">
                <span role="status">有 {imports.data.length} 条模板待确认归属</span>
                <Button size="sm" variant="outline" aria-expanded={showPending} onClick={() => setShowPending(!showPending)}>
                  {showPending ? '收起待确认' : '查看待确认'}
                </Button>
              </div>
              {showPending ? (
                <ul className="mt-2 divide-y divide-border" aria-label="待确认归属">
                  {imports.data.map((item) => (
                    <li key={item.import_id} className="flex items-center justify-between gap-2 py-2">
                      <span><Mono>{item.user_version || '—'}</Mono> · {item.project?.name ?? item.project_id} · {item.wechat_confirmed ? '待确认归属' : '微信入库结果待核对'}</span>
                      <Button size="sm" variant="outline" onClick={(event) => { rowTrigger.current = event.currentTarget; setPendingImport(item) }}>
                        查看草稿 {item.draft_id}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          ) : null}
          <Card className="@container overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search aria-hidden className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
                  <Input
                    type="search"
                    aria-label="搜索版本号或模板 ID"
                    placeholder="搜索版本号或模板 ID"
                    className="pl-8 text-[13px]"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <select aria-label="筛选所属项目" className={filterClass} value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
                  <option value="all">全部项目</option>
                  {(projects.data ?? []).map((project) => <option key={project.project_id} value={project.project_id}>{project.name}</option>)}
                  <option value="none">未归项目</option>
                </select>
                <select aria-label="筛选可见范围" className={filterClass} value={scope} onChange={(event) => setScope(event.target.value)}>
                  <option value="all">全部可见范围</option>
                  <option value="common">通用</option>
                  <option value="private">专用（含未分配）</option>
                  <option value="unassigned">未分配</option>
                </select>
                <select aria-label="筛选微信类型" className={filterClass} value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="all">全部微信类型</option>
                  <option value="0">普通模板</option>
                  <option value="1">标准模板</option>
                </select>
              </div>
              <span className="text-[13px] text-muted" aria-live="polite">
                {complete ? `${visible.length} 条模板` : `已读 ${templates.length} 条`}
              </span>
            </div>
            {visible.length ? (
              <Table role="table" aria-label="代码模板" className="table-fixed [&_td]:px-2 [&_th]:px-2">
                <TableHeader role="rowgroup" className="bg-raised">
                  <TableRow role="row">
                    <TableHead role="columnheader" scope="col" className="w-24">版本 / 模板 ID</TableHead>
                    <TableHead role="columnheader" scope="col">版本说明</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-[5.25rem]">微信类型</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-24">所属项目</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-28">租户可见范围</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-24">加入时间</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-40">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody role="rowgroup">
                  {visible.map((template) => (
                    <TableRow role="row" key={template.template_id}>
                      <TableCell role="cell" className="break-all">
                        <TemplateIdentity label="模板 ID" version={template.user_version} id={template.template_id} />
                      </TableCell>
                      <TableCell role="cell" className="break-words text-[13px]">{template.user_desc || '—'}</TableCell>
                      <TableCell role="cell"><Badge tone="neutral">{templateTypeLabel(template.template_type)}</Badge></TableCell>
                      <TableCell role="cell" className="break-words text-[13px]">{template.project?.name ?? '未归项目'}</TableCell>
                      <TableCell role="cell" className="text-[13px]"><TemplateProjectScope project={template.project} /></TableCell>
                      <TableCell role="cell">
                        <TemplateTime timestamp={template.create_time} />
                      </TableCell>
                      <TableCell role="cell">
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!projects.isSuccess || (template.template_type === 1 ? standard.isError : ordinary.isError)}
                            aria-label={`设置所属项目，模板 ${template.template_id}`}
                            onClick={(event) => {
                              rowTrigger.current = event.currentTarget
                              setNotice('')
                              setEditing(template)
                            }}
                          >
                            设置所属项目
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={template.template_type === 1 ? standard.isError : ordinary.isError}
                            onClick={(event) => {
                              rowTrigger.current = event.currentTarget
                              setNotice('')
                              setDeleting(template)
                            }}
                            aria-label={`删除模板 ${template.template_id}`}
                            title="删除模板"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : loadingTemplates ? (
              <div className="p-3 pt-0"><Skeleton className="h-40 w-full" /></div>
            ) : complete ? (
              <div className="p-3 pt-0">
                {templates.length ? (
                  <EmptyState title="没有符合条件的模板" hint="试试更换关键词或筛选范围。"
                    action={<Button variant="outline" size="sm" onClick={clearFilters}>清除筛选</Button>} />
                ) : (
                  <EmptyState title="模板库暂无模板" hint="从草稿箱选择一个版本加入模板库。"
                    action={<Button size="sm" onClick={browseDrafts}>查看草稿箱</Button>} />
                )}
              </div>
            ) : null}
          </Card>
        </TabsContent>

        <TabsContent value="drafts">
          {drafts.isPending ? <Skeleton className="h-40 w-full" /> : null}
          {drafts.isError ? <ErrorBanner title="草稿箱加载失败" error={drafts.error} onRetry={() => void drafts.refetch()} /> : null}
          {drafts.isSuccess && !drafts.data.length ? (
            <EmptyState title="草稿箱是空的" hint="在微信开发者工具中上传小程序代码草稿后，草稿会出现在这里。" />
          ) : null}
          {drafts.data?.length ? (
            <Card className="@container overflow-hidden">
              <div className="flex flex-wrap justify-between gap-2 px-3 py-3 text-[13px] text-muted">
                <p>在微信开发者工具中上传的代码草稿。</p>
                <span>{drafts.data.length} 条草稿</span>
              </div>
              <Table role="table" aria-label="代码草稿">
                <TableHeader role="rowgroup" className="bg-raised">
                  <TableRow role="row">
                    <TableHead role="columnheader" scope="col" className="w-28">版本 / 草稿 ID</TableHead>
                    <TableHead role="columnheader" scope="col">版本说明</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-48">来源小程序</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-32">上传时间</TableHead>
                    <TableHead role="columnheader" scope="col" className="w-44">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody role="rowgroup">
                  {drafts.data.map((draft) => (
                    <TableRow role="row" key={draft.draft_id}>
                      <TableCell role="cell">
                        <TemplateIdentity label="草稿 ID" version={draft.user_version} id={draft.draft_id} />
                      </TableCell>
                      <TableCell role="cell" className="break-words text-[13px]">{draft.user_desc || '—'}</TableCell>
                      <TableCell role="cell" className="text-[13px] text-muted">{draft.source_miniprogram || '—'}
                        {draft.source_miniprogram_appid ? <div className="mt-0.5 text-xs"><Mono>{draft.source_miniprogram_appid}</Mono></div> : null}</TableCell>
                      <TableCell role="cell" ><TemplateTime timestamp={draft.create_time} /></TableCell>
                      <TableCell role="cell">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={drafts.isError}
                          aria-label={`加入模板库，草稿 ${draft.draft_id}`}
                          onClick={(event) => { rowTrigger.current = event.currentTarget; setAddingDraft(draft) }}
                        >
                          <Plus />加入模板库
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>
      {projectEditor ? (
        <TemplateProjectDialog key={projectEditor === 'new' ? 'new' : projectEditor.project_id}
          project={projectEditor === 'new' ? undefined : projectEditor}
          onClose={() => setProjectEditor(null)} onRestoreFocus={restoreFocus}
          onSaved={() => { setNotice(projectEditor === 'new' ? '模板项目已创建。' : '模板项目已保存。'); setProjectEditor(null) }}
        />
      ) : null}
      {editing ? (
        <TemplateProjectAssignmentDialog key={editing.template_id} template={editing} projects={projects.data ?? []}
          onClose={() => setEditing(null)} onRestoreFocus={restoreFocus}
          onSaved={() => { setEditing(null); setNotice('已保存模板所属项目。') }} />
      ) : null}
      {addingDraft ? (
        <TemplateDraftDialog draft={addingDraft} projects={projects.data} projectsError={projects.error}
          retryProjects={() => void projects.refetch()} onClose={() => setAddingDraft(null)} onRestoreFocus={restoreFocus}
          onAdded={(result, project) => {
            rowTrigger.current = libraryTab.current
            setAddingDraft(null)
            clearFilters()
            setTab('templates')
            if (result.status === 'bound') {
              setNotice(`模板已加入「${result.project?.name ?? project.name}」。`)
            } else {
              setNotice('')
              setShowPending(true)
              setPendingImport(result)
            }
          }} />
      ) : null}
      {pendingImport ? (
        <TemplateImportDialog key={pendingImport.import_id} item={pendingImport}
          onClose={() => setPendingImport(null)} onRestoreFocus={restoreFocus}
          onSettled={(result) => {
            setPendingImport(null)
            setNotice(result ? `已确认模板归属${result.project ? `「${result.project.name}」` : ''}。` : '待确认记录已结束，可以从草稿箱重新提交。')
          }} />
      ) : null}
      {deleting ? (
        <DeleteTemplateDialog
          template={deleting}
          refreshTemplate={() => refreshTemplate(deleting)}
          onClose={() => setDeleting(null)}
          onRestoreFocus={restoreFocus}
          onDeleted={() => {
            rowTrigger.current = libraryTab.current
            setDeleting(null)
            setNotice('模板已删除。')
          }}
        />
      ) : null}
    </div>
  )
}
