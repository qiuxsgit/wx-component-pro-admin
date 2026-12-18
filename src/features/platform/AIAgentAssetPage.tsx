import { Plus } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { NavLink } from 'react-router-dom'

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
import { useAIAssets, useSaveAIAsset } from '@/lib/queries'
import type { AIAsset, AIAssetKind } from '@/lib/types'

import { AIConfigDelete } from './AIConfigDelete'

const labels = { persona: '人设', work: '工作内容', rule: '规则', skill: '技能', common: '公共指令', output: '输出约定', tool: '工具说明', scene: '场景补充' } satisfies Record<AIAssetKind, string>

function isShared(kind: AIAssetKind) {
  return ['common', 'output', 'tool', 'scene'].includes(kind)
}

function AssetEditor({ kind, item }: { kind: AIAssetKind; item?: AIAsset }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>{item ? <Button variant="link" size="sm" aria-label={`编辑${item.name}`}>编辑</Button>
      : <Button size="sm"><Plus />新增{labels[kind]}</Button>}</DialogTrigger>
    {open && <AssetForm kind={kind} item={item} onSaved={() => setOpen(false)} />}
  </Dialog>
}

function AssetForm({ kind, item, onSaved }: { kind: AIAssetKind; item?: AIAsset; onSaved: () => void }) {
  const id = useId()
  const [name, setName] = useState(item?.name ?? '')
  const [content, setContent] = useState(item?.content ?? '')
  const save = useSaveAIAsset(kind)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate({ id: item?.id, input: { name, content } }, { onSuccess: onSaved })
  }
  return <DialogContent className="w-[34rem]" closeDisabled={save.isPending}>
    <DialogHeader><DialogTitle>{item ? '编辑' : '新增'}{labels[kind]}</DialogTitle>
      <DialogDescription>{item?.references ? `保存后，引用此配置的 ${item.references} 个 Agent 会在下一次任务中读取新内容。` : isShared(kind) ? '保存后，新任务将按操作读取当前正文。' : 'Agent 可引用此配置。'}</DialogDescription></DialogHeader>
    <form className="flex min-h-0 flex-col" onSubmit={submit}>
      <DialogBody className="space-y-3">
        {save.isError && <ErrorBanner title={`保存${labels[kind]}失败`} error={save.error} />}
        <div className="space-y-1"><Label htmlFor={id + 'name'}>名称</Label>
          <Input id={id + 'name'} value={name} readOnly={isShared(kind)} maxLength={40} required onChange={event => setName(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor={id + 'content'}>正文</Label>
          <textarea id={id + 'content'} className="min-h-36 w-full resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-sm text-fg"
            value={content} maxLength={4000} required onChange={event => setContent(event.target.value)} /></div>
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button type="submit" disabled={save.isPending || !name.trim() || !content.trim()}>保存</Button></DialogFooter>
    </form>
  </DialogContent>
}

function DeleteAsset({ item }: { item: AIAsset }) {
  const remove = useSaveAIAsset(item.kind)
  return <AIConfigDelete name={item.name} pending={remove.isPending} error={remove.error} reset={remove.reset}
    remove={onSuccess => remove.mutate({ id: item.id }, { onSuccess })} />
}

export function AIAgentAssetPage({ kind }: { kind: AIAssetKind }) {
  const query = useAIAssets(kind)
  const items = query.data?.items ?? []
  return <>
    <PageHeader title={<span className="inline-flex h-8 items-center">提示词库</span>} actions={!isShared(kind) && <AssetEditor kind={kind} />} />
    <nav aria-label="提示词分类" className="mb-5 flex gap-1 border-b border-border">
      {Object.entries(labels).map(([key, label]) => (
        <NavLink
          key={key}
          to={`/platform/ai-assets/${key}`}
          className="-mb-px border-b-2 border-transparent px-3 py-2 text-[13px] font-medium text-muted hover:text-fg aria-[current=page]:border-accent aria-[current=page]:text-fg"
        >
          {label}
        </NavLink>
      ))}
    </nav>
    {query.isPending && <Skeleton className="h-36" />}
    {query.isError && <ErrorBanner title={`加载${labels[kind]}失败`} error={query.error} onRetry={() => void query.refetch()} />}
    {query.data && (items.length === 0 ? <EmptyState title={`暂无${labels[kind]}`} /> : <Card className="overflow-hidden">
      <Table><TableHeader><TableRow><TableHead>序号</TableHead><TableHead>名称</TableHead><TableHead>内容摘要</TableHead>
        <TableHead>引用 Agent</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
        <TableBody>{items.map((item, index) => <TableRow key={item.id}>
          <TableCell>{index + 1}</TableCell>
          <TableCell className="font-medium">{item.name}</TableCell><TableCell className="max-w-96 truncate">{item.content}</TableCell>
          <TableCell>{item.references}</TableCell><TableCell><div className="flex justify-end gap-1"><AssetEditor kind={kind} item={item} />
            {!isShared(kind) && item.references === 0 && <DeleteAsset item={item} />}</div></TableCell>
        </TableRow>)}</TableBody>
      </Table></Card>)}
  </>
}
