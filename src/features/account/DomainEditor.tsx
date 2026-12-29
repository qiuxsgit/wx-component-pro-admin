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
import { domainWriteUnknown, useAuthorizer, useMPDomains, useMPSetDomains } from '@/lib/queries'
import type { Domains } from '@/lib/types'

import { DomainPicker } from './DomainPicker'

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

function matches(configured: Domains, submitted: Domains) {
  return fields.every(({ key }) => !difference(configured[key], submitted[key]).length
    && !difference(submitted[key], configured[key]).length)
}

function validDomain(value: string, scheme: DomainField['scheme']) {
  const prefix = scheme + '://'
  if (!value.startsWith(prefix) || /[/?#@\s\\]/.test(value.slice(prefix.length))) return false
  return URL.canParse(value)
}

function DomainDialog({
  appid, configured, query, onSaved,
}: { appid: string; configured: Domains; query: ReturnType<typeof useMPDomains>; onSaved: (submitted: Domains) => void }) {
  const account = useAuthorizer(appid)
  const [registered, setRegistered] = useState(false)
  const save = useMPSetDomains(appid)
  const uncertain = domainWriteUnknown(save.error)
  const latest = query.isSuccess && !query.isFetching && query.data.configured
  const blocked = uncertain && !latest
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
    if (!changed || invalid || save.isPending || blocked) return
    const payload = { ...configured }
    for (const { key, values } of entries) payload[key] = values
    save.mutate({ action: 'set', ...payload }, { onSuccess: () => onSaved(payload) })
  }

  return (
    <DialogContent className="w-[min(680px,calc(100vw-2rem))]" closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>编辑服务器域名</DialogTitle>
        <DialogDescription>{account.data?.nick_name} · <Mono>{appid}</Mono> · 已填入微信保存的配置。每行一个域名，可直接增删。</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form id="domain-edit-form" onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {entries.map(({ key, label, api, scheme, values, invalid }) => (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <Label htmlFor={key}>{label} <Mono className="text-xs text-muted">{api}</Mono></Label>
                  <DomainPicker kind="server" label={label} scheme={scheme} values={values} configured={configured[key]} disabled={save.isPending}
                    onRegistered={() => setRegistered(true)}
                    onAdd={added => setDraft({ ...draft, [key]: [...values, ...added].join('\n') })} />
                </div>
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
          {registered && !uncertain && <Alert tone="ok">已登记到服务商，尚未保存到小程序。取消编辑不会撤销登记。</Alert>}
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
          {blocked ? <Alert tone="warn">提交结果待核实，未能读取最新配置。
            <Button type="button" variant="link" disabled={query.isFetching} onClick={() => void query.refetch()}>刷新核对</Button>
          </Alert> : uncertain && latest && save.variables && matches(latest, save.variables)
            ? <Alert tone="ok">已核实本次变更，微信配置与提交内容一致。</Alert>
            : save.isError && <ErrorBanner title={uncertain ? '已刷新微信配置，请核对变更后再保存' : '保存域名失败，请检查小程序授权'} error={save.error} />}
        </form>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button type="submit" form="domain-edit-form" disabled={!changed || invalid || save.isPending || blocked}>
          {save.isPending ? '保存中…' : '保存到此小程序'}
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
  const [initial, setInitial] = useState<Domains>()
  const [saved, setSaved] = useState<Domains>()
  const domains = query.data
  const configured = domains?.configured
  const effective = domains?.effective
  const unverified = saved && (!query.isSuccess || !configured || !matches(configured, saved))
  const pending = configured && effective && fields.some(({ key }) => difference(configured[key], effective[key]).length)
  const extra = configured && effective && fields.some(({ key }) => difference(effective[key], configured[key]).length)

  return (
    <Dialog open={!!initial} onOpenChange={open => setInitial(open && configured ? configured : undefined)}>
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>服务器域名</CardTitle>
            <CardDescription>可从服务商选择已登记的域名，也可在编辑时登记新域名。</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>刷新微信状态</Button>
            <DialogTrigger asChild><Button disabled={!query.isSuccess || query.isFetching || !configured}>编辑域名</Button></DialogTrigger>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {query.isError && <ErrorBanner title="域名配置加载失败，请检查小程序授权" error={query.error} onRetry={() => void query.refetch()} />}
          {query.isPending && <Skeleton className="h-48 w-full" />}
          {saved && (unverified ? <Alert tone="warn">微信已接受，配置待核实。请刷新微信状态。</Alert>
            : <Alert tone="ok" role="status">微信已接受服务器域名配置，请核对生效列表。</Alert>)}
          {domains && <>
            {!configured && <Alert tone="warn">微信未返回服务器域名配置，请刷新核对。</Alert>}
            {!effective ? <Alert tone="idle">微信暂未返回生效域名。可刷新状态重试。</Alert>
              : pending ? <Alert tone="warn">部分已保存的域名尚未出现在生效列表中。发布新版后可刷新复核。
                <Link className="ml-2 text-accent underline-offset-4 hover:underline" to={{ pathname: '../versions', search }}>查看版本与发布</Link>
              </Alert>
                : extra ? <Alert tone="idle">生效列表包含当前保存列表以外的域名。</Alert>
                  : configured && !unverified && query.isSuccess && <Alert tone="ok">微信已保存的配置与生效域名一致。</Alert>}
            <Table>
              <TableHeader><TableRow>
                <TableHead className="w-14">序号</TableHead>
                <TableHead className="w-1/5">域名类型</TableHead>
                <TableHead className="w-2/5">微信已保存</TableHead>
                <TableHead>微信生效域名</TableHead>
              </TableRow></TableHeader>
              <TableBody>{fields.map(({ key, label }, index) => (
                <TableRow key={key}>
                  <TableCell className="align-top text-muted">{index + 1}</TableCell>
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
      {initial && <DomainDialog appid={appid} configured={configured ?? initial} query={query} onSaved={submitted => {
        setSaved(submitted)
        setInitial(undefined)
      }} />}
    </Dialog>
  )
}
