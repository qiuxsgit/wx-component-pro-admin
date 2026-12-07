import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useMPDomains, useMPSetDomains } from '@/lib/queries'
import type { Domains } from '@/lib/types'

const fields = [
  { key: 'requestdomain', label: '请求域名', api: 'wx.request', scheme: 'https' },
  { key: 'wsrequestdomain', label: 'WebSocket 域名', api: 'wx.connectSocket', scheme: 'wss' },
  { key: 'uploaddomain', label: '上传域名', api: 'wx.uploadFile', scheme: 'https' },
  { key: 'downloaddomain', label: '下载域名', api: 'wx.downloadFile', scheme: 'https' },
] as const

type DomainField = typeof fields[number]

function difference(left: string[], right: string[]) {
  return left.filter((value) => !right.includes(value))
}

function validDomain(value: string, scheme: DomainField['scheme']) {
  const prefix = scheme + '://'
  if (!value.startsWith(prefix) || /[/?#@\s\\]/.test(value.slice(prefix.length))) return false
  return URL.canParse(value)
}

function DomainDialog({
  appid, configured, onSaved,
}: { appid: string; configured: Domains; onSaved: () => void }) {
  const save = useMPSetDomains(appid)
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(fields.map(({ key }) => [key, configured[key].join('\n')])) as Record<keyof Domains, string>,
  )
  const entries = fields.map((field) => {
    const values = [...new Set(draft[field.key].split('\n').map((line) => line.trim()).filter(Boolean))]
    return {
      ...field,
      values,
      invalid: values.some((value) => !validDomain(value, field.scheme)),
      added: difference(values, configured[field.key]),
      removed: difference(configured[field.key], values),
    }
  })
  const changed = entries.some(({ added, removed }) => added.length || removed.length)
  const invalid = entries.some((entry) => entry.invalid)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!changed || invalid || save.isPending) return
    const payload = { ...configured }
    for (const { key, values } of entries) payload[key] = values
    save.mutate({ action: 'set', ...payload }, { onSuccess: onSaved })
  }

  return (
    <DialogContent className="w-[min(680px,calc(100vw-2rem))]" closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>编辑服务器域名</DialogTitle>
        <DialogDescription>已填入微信保存的配置。每行一个域名，可直接增删。</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form id="domain-edit-form" onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {entries.map(({ key, label, api, scheme, invalid }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label} <Mono className="text-muted">{api}</Mono></Label>
                <textarea
                  id={key}
                  rows={3}
                  spellCheck={false}
                  className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg focus-visible:outline-2 focus-visible:outline-accent aria-invalid:border-bad"
                  placeholder={scheme + '://example.com'}
                  value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                  disabled={save.isPending}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? key + '-error' : undefined}
                />
                {invalid && <p className="text-xs text-bad" id={key + '-error'}>请输入以 {scheme}:// 开头且不带路径的域名。</p>}
              </div>
            ))}
          </div>
          <div aria-live="polite" className="space-y-1 rounded-md border border-border bg-raised p-3 text-[13px]">
            <h3 className="font-medium">本次变更</h3>
            {changed ? (
              <ul className="max-h-36 space-y-1 overflow-auto">
                {entries.flatMap(({ key, label, added, removed }) => [
                  ...added.map((value) => <li key={key + '+:' + value}>{label} · 新增 <Mono className="break-all">{value}</Mono></li>),
                  ...removed.map((value) => <li className="text-warn" key={key + '-:' + value}>{label} · 移除 <Mono className="break-all">{value}</Mono></li>),
                ])}
              </ul>
            ) : <p className="text-muted">暂无变更</p>}
          </div>
          {save.isError && <ErrorBanner title="保存域名失败" error={save.error} />}
        </form>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button type="submit" form="domain-edit-form" disabled={!changed || invalid || save.isPending}>
          {save.isPending ? '保存中…' : '保存到微信'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function DomainValues({
  values, compare, differenceLabel, warn,
}: { values: string[]; compare?: string[]; differenceLabel: string; warn?: boolean }) {
  if (!values.length) return <span className="text-muted">无域名</span>
  return (
    <ul className="space-y-1">
      {values.map((value) => (
        <li key={value} className="flex flex-wrap items-baseline gap-2">
          <Mono className="break-all">{value}</Mono>
          {compare && !compare.includes(value) && <Badge tone={warn ? 'warn' : 'neutral'}>{differenceLabel}</Badge>}
        </li>
      ))}
    </ul>
  )
}

export function DomainEditor({ appid }: { appid: string }) {
  const { search } = useLocation()
  const query = useMPDomains(appid)
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const domains = query.data
  const configured = domains?.configured
  const effective = domains?.effective
  const pending = configured && effective && fields.some(({ key }) => difference(configured[key], effective[key]).length)
  const extra = configured && effective && fields.some(({ key }) => difference(effective[key], configured[key]).length)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>服务器域名</CardTitle>
            <CardDescription>在微信开放平台登记域名后，可为此小程序配置。</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>刷新微信状态</Button>
            <DialogTrigger asChild><Button disabled={!configured}>编辑域名</Button></DialogTrigger>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {query.isError && <ErrorBanner title="域名配置加载失败" error={query.error} onRetry={() => void query.refetch()} />}
          {query.isPending && <Skeleton className="h-48 w-full" />}
          {saved && <Alert tone="ok" role="status">域名配置已保存到微信。</Alert>}
          {domains && <>
            {!effective ? <Alert tone="idle">微信暂未返回生效域名。可刷新状态重试。</Alert>
              : pending ? <Alert tone="warn">部分已保存的域名尚未出现在生效列表中。发布新版后可刷新复核。
                <Link className="ml-2 text-accent underline-offset-4 hover:underline" to={{ pathname: '../versions', search }}>查看版本与发布</Link>
              </Alert>
                : extra ? <Alert tone="idle">生效列表包含当前保存列表以外的域名。</Alert>
                  : configured && <Alert tone="ok">微信已保存的配置与生效域名一致。</Alert>}
            <Table>
              <TableHeader><TableRow>
                <TableHead className="w-1/5">域名类型</TableHead>
                <TableHead className="w-2/5">微信已保存</TableHead>
                <TableHead>微信生效域名</TableHead>
              </TableRow></TableHeader>
              <TableBody>{fields.map(({ key, label }) => (
                <TableRow key={key}>
                  <TableCell className="align-top">{label}</TableCell>
                  <TableCell className="align-top whitespace-normal">{configured
                    ? <DomainValues values={configured[key]} compare={effective?.[key]} differenceLabel="仅已保存" warn />
                    : <span className="text-muted">暂未返回</span>}</TableCell>
                  <TableCell className="align-top whitespace-normal">{effective
                    ? <DomainValues values={effective[key]} compare={configured?.[key]} differenceLabel="仅生效" />
                    : <span className="text-muted">暂未返回</span>}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </>}
        </CardContent>
      </Card>
      {open && configured && <DomainDialog appid={appid} configured={configured} onSaved={() => {
        setSaved(true)
        setOpen(false)
      }} />}
    </Dialog>
  )
}
