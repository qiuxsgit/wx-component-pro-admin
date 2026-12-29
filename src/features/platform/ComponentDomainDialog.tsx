import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/api'
import { getDomainConfirmFile, qk, useChangeComponentDomains, useComponentDomains } from '@/lib/queries'
import type { ComponentDomainChange, ComponentDomains, DomainKind } from '@/lib/types'

import { difference, domainLimits, domainNames, parseComponentDomains, validDomain } from './domainValues'

export function DownloadDomainFile() {
  const download = useMutation({
    mutationFn: getDomainConfirmFile,
    gcTime: 0,
    onSuccess: file => {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([file.file_content], { type: 'text/plain' }))
      link.download = file.file_name
      link.click()
      URL.revokeObjectURL(link.href)
    },
  })
  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
        <Download />下载校验文件
      </Button>
      {download.error && <Alert tone="bad">{errorMessage(download.error)}</Alert>}
    </div>
  )
}

type Props = {
  kind: DomainKind
  operation: ComponentDomainChange['action']
  snapshot: ComponentDomains
  initialValues?: string[]
  inline?: boolean
  onClose: () => void
  onSaved: (values: string[], snapshot: ComponentDomains, includePublished: boolean) => void
  onBusyChange?: (busy: boolean) => void
  returnFocus?: () => void
}

const actions = { add: '登记', delete: '移除', set: '覆盖' }

export function ComponentDomainDialog({
  kind, operation, snapshot, initialValues, inline, onClose, onSaved, onBusyChange, returnFocus,
}: Props) {
  const replacing = operation === 'set'
  const deleting = operation === 'delete'
  const [base, setBase] = useState(snapshot)
  const [text, setText] = useState((initialValues ?? (replacing ? snapshot.testing : []) ?? []).join('\n'))
  const [both, setBoth] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const query = useComponentDomains(kind, false)
  const change = useChangeComponentDomains(kind)
  const client = useQueryClient()
  const needsCheck = useRef(false)

  // 取消、Esc 和就地登记返回选择都会卸载表单。清掉未核实的旧快照，仍在使用的列表立即重读。
  useEffect(() => () => {
    if (needsCheck.current) void client.resetQueries({ queryKey: qk.componentDomains(kind) })
  }, [client, kind])

  const values = parseComponentDomains(kind, text)
  const invalid = values.filter(value => !validDomain(kind, value))
  const versions = both ? ['testing', 'published'] as const : ['testing'] as const
  const changes = versions.map(version => {
    const before = base[version] ?? []
    const after = replacing ? values : deleting ? before.filter(x => !values.includes(x)) : [...before, ...values]
    return { version, ...difference(before, after), count: new Set(after).size }
  })
  const missing = !base.testing || (both && !base.published)
  const limit = domainLimits[kind]
  const error = invalid.length ? '域名格式有误，请检查 ' + invalid.join('、')
    : values.length > limit || changes.some(x => x.count > limit) ? `${domainNames[kind]}最多 ${limit} 个。` : ''
  const changed = changes.some(x => x.added.length || x.removed.length)
  const action = actions[operation]

  async function submit(refresh = false) {
    setBusy(true)
    onBusyChange?.(true)
    try {
      if (refresh || (replacing && !confirm)) {
        const latest = await query.refetch({ throwOnError: true })
        const data = latest.data!
        if (refresh) {
          needsCheck.current = false
          setBase(data)
          setProblem('')
          setConfirm(false)
          return
        }
        if (versions.some(key => {
          if (!data[key] || !base[key]) return true
          const diff = difference(base[key], data[key])
          return diff.added.length || diff.removed.length
        })) {
          setProblem('微信列表已变化或版本缺失，请刷新核对后再覆盖。')
          return
        }
        setConfirm(true)
        return
      }
      const expected = replacing ? { testing: base.testing!, published: both ? base.published! : undefined } : undefined
      needsCheck.current = true
      const data = await change.mutateAsync({ action: operation, domains: values, include_published: both, expected })
      if (data.invalid?.length) {
        setProblem('微信返回无效域名：' + data.invalid.join('、'))
        return
      }
      needsCheck.current = false
      onSaved(values, data, both)
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
      onBusyChange?.(false)
    }
  }

  const form = <>
    <DialogHeader>
      <DialogTitle>{confirm ? '确认覆盖列表' : action + '服务商' + domainNames[kind]}</DialogTitle>
      <DialogDescription>{inline ? '仅修改服务商配置，登记后仍需保存到当前小程序。' : '变更将提交到微信第三方平台。'}</DialogDescription>
    </DialogHeader>
    <DialogBody className="space-y-4">
      {!confirm && <fieldset disabled={busy} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="entries">{replacing ? '完整域名列表' : '域名'}</Label>
          <textarea id="entries" className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg focus-visible:outline-2 focus-visible:outline-accent"
            readOnly={deleting} rows={deleting ? 2 : 5} value={text} onChange={e => setText(e.target.value)}
            placeholder={kind === 'server' ? 'api.example.com' : 'shop.example.com'} />
          {!deleting && <p className="text-xs text-muted">每行一个或用分号分隔。可填域名或粘贴 {kind === 'server' ? 'HTTPS、WSS' : 'HTTPS'} 地址，自动去掉协议和末尾的 /。请勿填写具体路径。{kind === 'server' ? '请填写已备案的域名。' : '业务域名不能含端口。'}</p>}
        </div>
        {kind === 'business' && !deleting && <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
          请先将校验文件部署到网站根目录并确保可访问。<DownloadDomainFile />
        </div>}
        <div className="space-y-2">
          <Label>修改范围</Label>
          <div className="flex gap-5 text-[13px]">
            <label className="flex items-center gap-2"><input className="accent-accent" type="radio" name="range" checked={!both} onChange={() => setBoth(false)} />仅测试版</label>
            <label className="flex items-center gap-2"><input className="accent-accent" type="radio" name="range" checked={both} disabled={!base.published} onChange={() => setBoth(true)} />测试版和全网发布版</label>
          </div>
        </div>
      </fieldset>}
      {(!base.testing || !base.published) && <Alert tone="warn">微信未返回{!base.testing ? '测试版' : '全网发布版'}，请刷新核对。</Alert>}
      {error ? <Alert tone="bad">{error}</Alert> : !!values.length && !missing &&
        <div className="space-y-1.5 rounded-md border border-border bg-raised p-3 text-[13px]">
          <h3 className="font-medium">本次变更</h3>
          {changes.map(({ version, added, removed }) => <div key={version} className="flex gap-3">
            <span className="w-20 shrink-0 text-muted">{version === 'testing' ? '测试版' : '全网发布版'}</span>
            <div className="break-all">
              {!added.length && !removed.length && '无变化'}
              {!!added.length && <div>新增 <Mono>{added.join('、')}</Mono></div>}
              {!!removed.length && <div className="text-warn">移除 <Mono>{removed.join('、')}</Mono></div>}
            </div>
          </div>)}
        </div>}
      {(operation !== 'add' || both) && <Alert tone="warn">
        {both && '本次修改会影响全网发布版。'}{replacing && '所选版本将使用同一份完整列表。'}
        {operation !== 'add' && '关联小程序下次发布时，移除的域名可能失效。'}
      </Alert>}
      {problem && <Alert tone="bad" className="break-all">{problem} 请先刷新核对结果。</Alert>}
    </DialogBody>
    <DialogFooter>
      {(problem || !base.testing || !base.published) && <Button variant="outline" disabled={busy} onClick={() => submit(true)}>刷新核对</Button>}
      <Button variant="outline" disabled={busy} onClick={() => confirm ? setConfirm(false) : onClose()}>{confirm ? '上一步' : inline ? '返回选择' : '取消'}</Button>
      <Button variant={operation === 'add' ? 'default' : 'danger'} onClick={() => submit()}
        disabled={busy || !!problem || !!error || missing || !changed || !values.length}>
        {replacing && !confirm ? '核对变更' : '确认' + action}
      </Button>
    </DialogFooter>
  </>
  if (inline) return form
  return <Dialog open onOpenChange={open => !open && !busy && onClose()}>
    <DialogContent className="w-[min(36rem,calc(100vw-2rem))]" closeDisabled={busy}
      onCloseAutoFocus={event => { event.preventDefault(); returnFocus?.() }}>
      {form}
    </DialogContent>
  </Dialog>
}
