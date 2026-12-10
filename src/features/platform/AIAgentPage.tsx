import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatTime } from '@/lib/format'
import { useAIAgentPrompts, useAIAgentPromptVersions, useAIModels, useBindOfficialAIAgentModel, useSaveAIAgentPrompt } from '@/lib/queries'
import type { AIAgentPrompt, AIAgentPromptKind, AIAgentPromptVersion } from '@/lib/types'

const groups: { kind: AIAgentPromptKind; label: string; description: string }[] = [
  { kind: 'persona', label: '人设', description: '定义 Agent 的角色与表达方式。' },
  { kind: 'work', label: '工作内容', description: '定义 Agent 的编辑职责、交付结果和范围。' },
  { kind: 'rule', label: '规则', description: '适用于公众号编辑 Agent 的所有操作。' },
  { kind: 'skill', label: '技能', description: '各操作读取对应技能。生成草稿依次使用写文案、排版和审稿。' },
]
const skillOrder = ['write', 'continue', 'format', 'review']
const skillScope: Record<string, string> = {
  write: '按主题组织信息并输出正文',
  continue: '承接已有正文或标题，续写一段',
  format: '为正文编排小标题、引用和列表',
  review: '检查错字、表达、一致性和事实',
}

type Saved = (item: AIAgentPrompt) => void

function PromptEditor({ item, onSaved }: { item?: AIAgentPrompt; onSaved: Saved }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {item ? <Button variant="link" size="sm" aria-label={`编辑${item.name}`}>编辑</Button>
          : <Button size="sm"><Plus />新增规则</Button>}
      </DialogTrigger>
      {open ? <PromptForm item={item} onSaved={(saved) => {
        setOpen(false)
        onSaved(saved)
      }} /> : null}
    </Dialog>
  )
}

function PromptForm({ item, onSaved }: { item?: AIAgentPrompt; onSaved: Saved }) {
  const [name, setName] = useState('')
  const [content, setContent] = useState(item?.content ?? '')
  const [baseVersion] = useState(item?.version ?? 0)
  const mutation = useSaveAIAgentPrompt()
  const label = groups.find(({ kind }) => kind === item?.kind)?.label

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate(item
      ? { action: 'edit', id: item.id, content, expected_version: baseVersion }
      : { action: 'create', name, content }, { onSuccess: onSaved })
  }

  const length = [...content.trim()].length

  return (
    <DialogContent className="w-[32rem]" closeDisabled={mutation.isPending}>
      <DialogHeader>
        <DialogTitle>{item ? `编辑${label}` : '新增规则'}</DialogTitle>
        <DialogDescription>{item ? `${item.name} · 当前版本 v${baseVersion}` : '此规则适用于公众号 Agent 的所有操作。'}</DialogDescription>
      </DialogHeader>
      <form className="flex min-h-0 flex-col" onSubmit={submit}>
        <DialogBody className="space-y-3">
          {mutation.isError ? <ErrorBanner title="保存失败" error={mutation.error} /> : null}
          {!item ? <div className="space-y-1.5">
            <Label htmlFor="ai-prompt-name">名称</Label>
            <Input id="ai-prompt-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div> : null}
          <div className="space-y-1.5">
            <Label htmlFor="ai-prompt-content">配置正文</Label>
            <textarea
              id="ai-prompt-content"
              className="min-h-36 w-full resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-sm text-fg focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              required
            />
            <p className="text-xs text-muted">保存后用于新任务。正在运行的任务继续使用启动时的版本。</p>
            {length > 4000 ? <p className="text-xs text-bad">配置正文最多 4000 字符。</p> : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>取消</Button></DialogClose>
          <Button type="submit" disabled={mutation.isPending || length === 0 || length > 4000 || (!item && !name.trim())}>
            保存并生效
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function PromptHistory({ item, onSaved }: { item: AIAgentPrompt; onSaved: Saved }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<AIAgentPromptVersion>()
  const [baseVersion, setBaseVersion] = useState(item.version)
  const versions = useAIAgentPromptVersions(item.id, open)
  const save = useSaveAIAgentPrompt()

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) setBaseVersion(item.version)
    setSelected(undefined)
    save.reset()
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" aria-label={`版本记录${item.name}`}>版本记录</Button>
      </DialogTrigger>
      <DialogContent className="w-[36rem]" closeDisabled={save.isPending}>
        <DialogHeader>
          <DialogTitle>{item.name} · {selected ? `v${selected.version}` : '版本记录'}</DialogTitle>
          <DialogDescription>{selected?.version === item.version ? '当前生效版本' : '恢复历史内容会生成新版本，从下一次任务生效。'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {versions.isPending ? <Skeleton className="h-16" /> : null}
          {versions.isError ? <ErrorBanner error={versions.error} onRetry={() => void versions.refetch()} /> : null}
          {save.isError ? <ErrorBanner title="恢复失败" error={save.error} /> : null}
          {selected ? <p className="whitespace-pre-wrap break-words rounded-md border border-border bg-bg px-3 py-2 text-sm">{selected.content}</p>
            : versions.data ? <Table>
                <TableHeader><TableRow><TableHead>版本</TableHead><TableHead>更新时间</TableHead><TableHead>操作者</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
                <TableBody>{versions.data.items.map((version) => (
                  <TableRow key={version.version_id}>
                    <TableCell>v{version.version}{version.version === item.version ? ' · 生效' : null}</TableCell>
                    <TableCell>{formatTime(version.updated_at)}</TableCell>
                    <TableCell>{version.operator_id ?? '系统预置'}</TableCell>
                    <TableCell className="text-right"><Button variant="link" size="sm" aria-label={`查看版本 v${version.version}`} onClick={() => setSelected(version)}>查看</Button></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table> : null}
        </DialogBody>
        <DialogFooter>
          {selected ? <Button type="button" variant="outline" disabled={save.isPending} onClick={() => { setSelected(undefined); save.reset() }}>返回版本记录</Button>
            : <DialogClose asChild><Button type="button" variant="outline">关闭</Button></DialogClose>}
          {selected && selected.version !== item.version ? (
            <Button disabled={save.isPending} onClick={() => save.mutate({
              action: 'restore', id: item.id, expected_version: baseVersion, version_id: selected.version_id,
            }, { onSuccess: (saved) => { changeOpen(false); onSaved(saved) } })}>恢复此版本</Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PromptActions({ item, onSaved }: { item: AIAgentPrompt; onSaved: Saved }) {
  return <div className="flex justify-end gap-1"><PromptHistory item={item} onSaved={onSaved} /><PromptEditor item={item} onSaved={onSaved} /></div>
}

function AgentModelForm({ currentId, onSaved }: { currentId: string | null; onSaved: () => void }) {
  const [modelId, setModelId] = useState(currentId ?? '')
  const models = useAIModels()
  const save = useBindOfficialAIAgentModel()
  const options = models.data?.items.filter((item) => item.key_configured) ?? []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (modelId && modelId !== currentId) save.mutate(modelId, { onSuccess: onSaved })
  }

  return (
    <DialogContent className="w-[30rem]" closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>选择模型</DialogTitle>
        <DialogDescription>公众号编辑 Agent 从下一次任务开始使用所选模型。</DialogDescription>
      </DialogHeader>
      <form className="flex min-h-0 flex-col" onSubmit={submit}>
        <DialogBody className="space-y-3">
          {models.isPending && <Skeleton className="h-12" />}
          {models.isError && <ErrorBanner title="加载模型失败" error={models.error} onRetry={() => void models.refetch()} />}
          {save.isError && <ErrorBanner title="保存模型绑定失败" error={save.error} />}
          {models.data && options.length === 0 && <EmptyState title="暂无可用模型" />}
          {options.length > 0 && <div className="space-y-1">
            <Label htmlFor="official-agent-model">模型</Label>
            <select id="official-agent-model" className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-sm text-fg"
              value={modelId} onChange={(event) => setModelId(event.currentTarget.value)} required>
              <option value="" disabled>请选择模型</option>
              {options.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.model}</option>)}
            </select>
          </div>}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
          <Button type="submit" disabled={save.isPending || !modelId || modelId === currentId || !options.some((item) => item.id === modelId)}>保存模型绑定</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function AIAgentPage() {
  const prompts = useAIAgentPrompts()
  const [notice, setNotice] = useState('')
  const [modelOpen, setModelOpen] = useState(false)
  const onSaved: Saved = (item) => setNotice(`${item.name} v${item.version} 已生效`)

  return (
    <>
      <PageHeader title="公众号编辑 Agent" description="分别配置人设、工作内容、规则与技能。保存后的版本从下一次任务生效。" />
      {notice ? <div role="status" className="mb-4 rounded-md border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</div> : null}
      {prompts.isError ? <ErrorBanner title="加载 Agent 配置失败" error={prompts.error} onRetry={() => void prompts.refetch()} /> : null}
      {prompts.isPending ? <Skeleton className="h-40" /> : null}
      {prompts.data ? <>
        <Card className="mb-4 flex flex-row items-center gap-3 p-4 text-sm">
          <span className="text-muted">当前模型</span><span className="font-medium">{prompts.data.model || '未配置'}</span>
          <Dialog open={modelOpen} onOpenChange={setModelOpen}>
            <DialogTrigger asChild><Button variant="outline" size="sm">选择模型</Button></DialogTrigger>
            {modelOpen && <AgentModelForm currentId={prompts.data.model_id} onSaved={() => {
              setModelOpen(false)
              setNotice('Agent 模型已保存')
            }} />}
          </Dialog>
          <Button asChild variant="link" size="sm"><Link to="/platform/ai-models">管理模型</Link></Button>
        </Card>
        <Card>
          <Tabs defaultValue="persona" onValueChange={() => setNotice('')}>
            <TabsList aria-label="Agent 配置" className="px-2">
              {groups.map(({ kind, label }) => <TabsTrigger key={kind} value={kind}>{label}</TabsTrigger>)}
            </TabsList>
            {groups.map(({ kind, label, description }) => {
              const items = prompts.data.items.filter((item) => item.kind === kind)
              if (kind === 'skill') items.sort((a, b) => skillOrder.indexOf(a.stage) - skillOrder.indexOf(b.stage))
              return (
                <TabsContent key={kind} value={kind} className="pt-0">
                  <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3">
                    <div><h2 className="text-sm font-semibold">{label}</h2><p className="mt-1 text-xs text-muted">{description}</p></div>
                    {kind === 'rule' ? <PromptEditor onSaved={onSaved} /> : null}
                  </div>
                  {items.length === 0 ? <div className="p-4"><EmptyState title={`暂无${label}`} /></div>
                    : kind === 'persona' || kind === 'work' ? items.map((item) => (
                        <div key={item.id} className="px-4 py-3">
                          <div className="flex items-center justify-between gap-4">
                            <h3 className="text-sm font-medium">{item.name}</h3><PromptActions item={item} onSaved={onSaved} />
                          </div>
                          <p className="max-w-3xl whitespace-pre-wrap break-words py-2 text-sm">{item.content}</p>
                          <p className="text-xs text-muted">生效版本 v{item.version} · {formatTime(item.updated_at)}</p>
                        </div>
                      )) : <Table>
                        <TableHeader><TableRow><TableHead>名称</TableHead><TableHead>适用范围</TableHead><TableHead>生效版本</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
                        <TableBody>{items.map((item) => <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.name}</TableCell>
                          <TableCell>{kind === 'rule' ? '所有编辑操作' : skillScope[item.stage]}</TableCell>
                          <TableCell>v{item.version}</TableCell>
                          <TableCell><PromptActions item={item} onSaved={onSaved} /></TableCell>
                        </TableRow>)}</TableBody>
                      </Table>}
                </TabsContent>
              )
            })}
          </Tabs>
        </Card>
      </> : null}
    </>
  )
}
