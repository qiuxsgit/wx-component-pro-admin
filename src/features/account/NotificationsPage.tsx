import { GripVertical, RefreshCw, X } from 'lucide-react'
import { useContext, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useParams } from 'react-router-dom'

import { CopyButton } from '@/components/CopyButton'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Pagination } from '@/components/Pagination'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ACCOUNT_TYPE_MINI } from '@/lib/enums'
import {
  NotificationAccount,
  isServiceAccount,
  exampleRows,
  rejected,
  templateFields,
  type NotificationScope,
} from '@/lib/notifications'
import { useNotificationList, useNotificationWrite } from '@/lib/queries'
import type { NotificationKind, NotificationTemplate, NotificationLists } from '@/lib/types'

import { SubscriptionPreview } from './SubscriptionPreview'
import './subscriptionPreview.css'

const subscriptionColumns =
  'grid grid-cols-[minmax(0,1fr)_338px] grid-rows-[minmax(0,1fr)] gap-7 h-[clamp(390px,calc(100dvh-235px),580px)] text-sm p-1 [&>*:first-child]:overflow-auto [&>*:first-child]:p-1'
const selectStyle = 'h-9 w-full rounded-md border border-border-strong bg-bg px-3 text-sm text-fg'
const columns = 'grid grid-cols-2 gap-6 text-sm'
const panel = 'min-w-0 space-y-3 rounded-lg border bg-raised p-4 break-all'
const typeLabel = (type?: number) => (type === 2 ? '一次性' : type === 3 ? '长期' : '其他')
const industry = (item: NotificationTemplate) =>
  [item.primary_industry, item.deputy_industry].filter(Boolean).join(' / ') || '—'

type Modal =
  | { title: '按编号添加' }
  | { title: '选用'; item: NotificationLists['public-templates'] }
  | { title: '详情' | '测试发送' | '删除'; item: NotificationTemplate }

export function NotificationsPage({ kind }: { kind: NotificationKind }) {
  const { tid = '', appid = '' } = useParams()
  const account = useContext(NotificationAccount)
  if (
    !account ||
    !tid ||
    account.appid !== appid ||
    (kind === 'mp_subscribe' ? account.account_type !== ACCOUNT_TYPE_MINI : !isServiceAccount(account))
  ) {
    return <EmptyState title={kind === 'mp_subscribe' ? '仅支持小程序' : '仅支持认证服务号'} />
  }
  if (account.auth_status !== 1) return <EmptyState title="当前账号授权已失效，请重新授权" />
  return (
    <Templates key={[tid, appid, kind].join('/')} scope={{ tid, appid, kind }} name={account.nick_name} />
  )
}

type ReadStatus = { isPending: boolean; isError: boolean; error: unknown; refetch: () => Promise<unknown> }
function ReadState({ query, title }: { query: ReadStatus; title?: string }) {
  if (query.isError)
    return <ErrorBanner title={title} error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending)
    return (
      <p role="status" className="p-4 text-sm text-muted">
        正在加载…
      </p>
    )
  return null
}

function Templates({ scope, name }: { scope: NotificationScope; name: string }) {
  const traditional = scope.kind === 'oa_template'
  const [library, setLibrary] = useState(false)
  const [category, setCategory] = useState<number>()
  const [start, setStart] = useState(0)
  const [modal, setModal] = useState<Modal>()
  const source = useRef<HTMLElement | null>(null)
  const refresh = useRef<HTMLButtonElement>(null)
  const mine = useNotificationList(scope, 'templates')
  const categories = useNotificationList(scope, 'categories', {}, library)
  const current = categories.data?.items.find((c) => c.id === category) ?? categories.data?.items[0]
  const titles = useNotificationList(
    scope,
    'public-templates',
    { category_id: current?.id, start, limit: 20 },
    library && !!current,
  )
  const query = library ? (categories.isSuccess && current ? titles : categories) : mine
  function open(button: HTMLElement, next: Modal) {
    source.current = button
    setModal(next)
  }
  const hint = traditional
    ? '接收人须关注当前服务号，仅限重要服务通知，禁止营销。'
    : '接收人须主动订阅当前账号的消息。'
  const rows = library ? titles.data?.items : mine.data?.items
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={library ? 'ghost' : 'outline'}
          aria-pressed={!library}
          onClick={() => setLibrary(false)}
        >
          我的模板
        </Button>
        {!traditional && (
          <Button
            size="sm"
            variant={library ? 'outline' : 'ghost'}
            aria-pressed={library}
            onClick={() => setLibrary(true)}
          >
            公共模板库
          </Button>
        )}
        <div className="flex-1" />
        {library && current && (
          <select
            aria-label="服务类目"
            className={selectStyle + ' max-w-52'}
            value={current.id}
            onChange={(e) => {
              setCategory(Number(e.target.value))
              setStart(0)
            }}
          >
            {categories.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {traditional && (
          <Button size="sm" onClick={(e) => open(e.currentTarget, { title: '按编号添加' })}>
            按编号添加
          </Button>
        )}
        <Button
          ref={refresh}
          size="sm"
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw />
          刷新
        </Button>
      </div>
      <p className="text-[13px] text-muted">
        {hint}
        {scope.kind !== 'mp_subscribe' && '请在微信公众平台核对该能力的开通状态。'}
      </p>
      <ReadState query={query} />
      {query.isSuccess &&
        (library && current && start > 0 && !rows?.length ? (
          <EmptyState
            title="本页暂无公共模板"
            action={
              <Button size="sm" variant="outline" onClick={() => setStart(0)}>
                返回首页
              </Button>
            }
          />
        ) : !rows?.length ? (
          <EmptyState title={library ? (!current ? '暂无订阅类目' : '此类目暂无公共模板') : '暂无已选模板'} />
        ) : (
          <div className="overflow-hidden rounded-lg border bg-surface">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">序号</TableHead>
                  <TableHead>标题</TableHead>
                  <TableHead className={traditional ? 'w-[17%]' : 'w-20'}>
                    {traditional ? '所属行业' : '类型'}
                  </TableHead>
                  <TableHead>{library ? '公共标题 ID' : '模板 ID'}</TableHead>
                  {library && <TableHead className="w-[15%]">所属类目</TableHead>}
                  <TableHead className={library ? 'w-48' : 'w-60'}>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {library
                  ? titles.data?.items.map((item, i) => (
                      <TableRow key={item.tid}>
                        <TableCell>{start + i + 1}</TableCell>
                        <TableCell className="break-all">{item.title}</TableCell>
                        <TableCell>{typeLabel(item.type)}</TableCell>
                        <TableCell>
                          <Mono className="break-all">{item.tid}</Mono>
                        </TableCell>
                        <TableCell className="break-all">{current?.name}</TableCell>
                        <TableCell>
                          <Button
                            variant="link"
                            size="sm"
                            onClick={(e) => open(e.currentTarget, { title: '选用', item })}
                          >
                            选用
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  : mine.data?.items.map((item, i) => (
                      <TableRow key={item.template_id}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell>
                          <p className="break-all">{item.title}</p>
                          <p className="truncate text-xs text-muted">
                            {templateFields(item.content)
                              .map((f) => f.label)
                              .join(' · ')}
                          </p>
                        </TableCell>
                        <TableCell className="break-all">
                          {traditional ? industry(item) : typeLabel(item.type)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center">
                            <Mono className="truncate" title={item.template_id}>
                              {item.template_id}
                            </Mono>
                            <CopyButton value={item.template_id} />
                          </div>
                        </TableCell>
                        <TableCell>
                          {(['详情', '测试发送', '删除'] as const).map((title) => (
                            <Button
                              key={title}
                              size="sm"
                              variant="link"
                              className={title === '删除' ? 'text-bad' : ''}
                              onClick={(e) => open(e.currentTarget, { title, item })}
                            >
                              {title}
                            </Button>
                          ))}
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
            {library && (
              <Pagination total={titles.data?.total ?? 0} limit={20} offset={start} onChange={setStart} />
            )}
          </div>
        ))}
      {modal && (
        <MessageDialog
          key={modal.title}
          modal={modal}
          scope={scope}
          name={name}
          mine={mine}
          close={() => setModal(undefined)}
          test={(item) => setModal({ title: '测试发送', item })}
          restore={() => {
            ;(source.current?.isConnected ? source.current : refresh.current)?.focus()
          }}
        />
      )}
    </section>
  )
}

type Write = ReturnType<typeof useNotificationWrite>
type DialogProps = {
  modal: Modal
  scope: NotificationScope
  name: string
  mine: ReturnType<typeof useNotificationList<'templates'>>
  close: () => void
  test: (item: NotificationTemplate) => void
  restore: () => void
}

function MessageDialog({ modal, scope, name, mine, close, test, restore }: DialogProps) {
  const send = modal.title === '测试发送'
  const remove = modal.title === '删除'
  const write = useNotificationWrite(scope, send ? 'test-send' : remove ? 'templates/delete' : 'templates')
  const unknown = write.isError && !rejected(write.error)
  const item = 'item' in modal ? modal.item : undefined
  const added = mine.data?.items.find((t) => t.template_id === write.data)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.isPending) close()
      }}
    >
      <DialogContent
        closeDisabled={write.isPending}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          restore()
        }}
        className={
          remove || write.isSuccess || unknown
            ? 'max-w-xl'
            : scope.kind !== 'oa_template' && (send || modal.title === '选用')
              ? 'max-h-[96vh] max-w-[852px]'
              : ''
        }
      >
        <DialogHeader>
          <DialogTitle className="break-all">
            {modal.title}
            {item && ' · ' + item.title}
          </DialogTitle>
          <DialogDescription className="break-all">
            {name} · <Mono>{scope.appid}</Mono>
            {item && 'template_id' in item && (
              <>
                {' '}
                · <Mono>{item.template_id}</Mono>
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        {write.isSuccess || unknown ? (
          <>
            <DialogBody className="space-y-3 text-sm">
              {unknown ? (
                <Alert tone="warn">
                  {send
                    ? '发送结果未知，请先核实收信情况，避免重复发送。'
                    : '操作结果未知，请先刷新我的模板核实，避免重复提交。'}
                </Alert>
              ) : send ? (
                <Alert tone="ok">
                  微信已受理，请在手机上核实收信。{write.data && <Mono>{write.data}</Mono>}
                </Alert>
              ) : remove ? (
                <Alert tone="ok">模板已删除，原 ID 已失效。</Alert>
              ) : (
                <>
                  <Alert tone="ok">模板已添加</Alert>
                  <Mono className="break-all">{write.data}</Mono>
                  <CopyButton value={write.data!} />
                </>
              )}
              {!send && <ReadState query={mine} title="我的模板刷新失败" />}
              {!send && !remove && !unknown && mine.isSuccess && !added && !mine.isFetching && (
                <p>暂未查到新模板，请稍后刷新。</p>
              )}
            </DialogBody>
            <DialogFooter>
              {!send && !mine.isError && (
                <Button variant="outline" disabled={mine.isFetching} onClick={() => void mine.refetch()}>
                  刷新我的模板
                </Button>
              )}
              {!send && !remove && !unknown && mine.isSuccess && added && (
                <Button onClick={() => test(added)}>测试发送</Button>
              )}
              <Button variant="outline" onClick={close}>
                完成
              </Button>
            </DialogFooter>
          </>
        ) : modal.title === '删除' ? (
          <>
            <DialogBody>
              <Alert tone="warn">删除后原模板 ID 将失效，使用该 ID 的业务将无法继续发送。</Alert>
            </DialogBody>
            <Actions write={write}>
              <Button
                variant="danger"
                disabled={write.isPending}
                onClick={() => write.mutate({ template_id: modal.item.template_id })}
              >
                确认删除
              </Button>
            </Actions>
          </>
        ) : modal.title === '详情' ? (
          <DialogBody className="space-y-4 whitespace-pre-wrap break-all text-sm">
            <p>{scope.kind === 'oa_template' ? industry(modal.item) : typeLabel(modal.item.type)}</p>
            <p>{modal.item.content}</p>
            <p>
              示例
              <br />
              {modal.item.example || '暂无示例'}
            </p>
            {Object.entries(modal.item.enums ?? {}).map(([key, options]) =>
              options?.length ? (
                <p key={key}>
                  <Mono>{key}</Mono> 可选值 {options.join('、')}
                </p>
              ) : null,
            )}
          </DialogBody>
        ) : modal.title === '测试发送' ? (
          <Send scope={scope} item={modal.item} write={write} />
        ) : (
          <Add
            scope={scope}
            write={write}
            title={item?.title || modal.title}
            tid={item && 'tid' in item ? item.tid : undefined}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Actions({ write, children }: { write: Write; children: React.ReactNode }) {
  // 明确拒绝可能早于双击的第二次 click 返回，此时按钮已经重新启用。
  return (
    <DialogFooter
      onClickCapture={(e) => {
        if (e.detail > 1) e.stopPropagation()
      }}
      onKeyDownCapture={(e) => {
        if (e.repeat && e.key === 'Enter') e.preventDefault()
      }}
    >
      {write.isError && (
        <Alert className="w-full" tone="bad">
          {write.error.message}
        </Alert>
      )}
      {children}
    </DialogFooter>
  )
}

type Choice = { kid: number; name: string; example?: string; rule?: string }
function Add({
  scope,
  write,
  title,
  tid,
}: {
  scope: NotificationScope
  write: Write
  title: string
  tid?: string
}) {
  const keywords = useNotificationList(scope, 'keywords', { tid }, !!tid)
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [scene, setScene] = useState('')
  const account = useContext(NotificationAccount)!
  const [selection, setChosen] = useState<Choice[]>()
  const items = keywords.data?.items ?? []
  const chosen = !tid
    ? selection ?? []
    : selection?.flatMap(({ kid }) => items.find((field) => field.kid === kid) ?? []) ?? items.slice(0, 5)
  const ordered = [...chosen, ...items.filter((field) => !chosen.some((c) => c.kid === field.kid))]
  const drag = useRef<number | null>(null)
  const count = Array.from(scene.trim()).length
  const valid = tid ? chosen.length >= 2 && count >= 1 && count <= 15 : number.trim() && !name.trim()
  const duplicate = chosen.some((c) => c.name === name.trim())
  function addName() {
    if (duplicate || !name.trim()) return
    setChosen([...chosen, { kid: Math.max(0, ...chosen.map((c) => c.kid)) + 1, name: name.trim() }])
    setName('')
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= chosen.length || from === to) return
    const next = [...chosen]
    next.splice(to, 0, ...next.splice(from, 1))
    setChosen(next)
  }
  function grip(field: Choice, i: number) {
    return (
      <button
        type="button"
        draggable={!write.isPending}
        aria-label={'排序 ' + field.name}
        className={tid ? 'cursor-grab p-2' : 'flex min-w-0 flex-1 cursor-grab items-center gap-2 text-left'}
        title="拖动排序 · Alt / Option + ↑ ↓"
        onDragStart={() => {
          drag.current = i
        }}
        onDragEnd={() => {
          drag.current = null
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (drag.current !== null) move(drag.current, i)
          drag.current = null
        }}
        onKeyDown={(e) => {
          if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
          }
        }}
      >
        <GripVertical className="size-4 shrink-0 text-muted" />
        {!tid && (
          <span>
            {i + 1}. {field.name} <span className="text-muted">{field.example}</span>
          </span>
        )}
      </button>
    )
  }
  return (
    <>
      <DialogBody>
        <fieldset disabled={write.isPending} className={tid ? subscriptionColumns : columns}>
          <div className={tid ? 'flex min-w-0 flex-col gap-3 break-all' : 'min-w-0 space-y-3 break-all'}>
            {tid ? (
              <>
                <ReadState query={keywords} />
                {keywords.isSuccess && !items.length && <EmptyState title="暂无关键词" />}
                {!!items.length && (
                  <>
                    <div className="flex justify-between font-medium">
                      关键词
                      <span className="text-xs font-normal text-muted">
                        已选 {chosen.length} / 5 · 至少 2 项
                      </span>
                    </div>
                    <div className="min-h-24 overflow-auto border-t">
                      {ordered.map((field, i) => {
                        const selected = i < chosen.length
                        return (
                          <div
                            key={field.kid}
                            className="flex items-center border-b px-1 py-2.5 hover:bg-raised"
                          >
                            <label className="flex flex-1 items-center gap-3">
                              <input
                                type="checkbox"
                                className="size-4 accent-accent"
                                aria-label={field.name}
                                checked={selected}
                                disabled={!selected && chosen.length >= 5}
                                onChange={() =>
                                  setChosen(
                                    selected ? chosen.filter((c) => c.kid !== field.kid) : [...chosen, field],
                                  )
                                }
                              />
                              <span>
                                {field.name}{' '}
                                <code className="rounded bg-raised px-1 text-xs text-muted">
                                  {field.rule}
                                </code>
                                <span className="mt-1 block text-xs text-muted">
                                  {field.example || '暂无示例'}
                                </span>
                              </span>
                            </label>
                            {selected && grip(field, i)}
                          </div>
                        )
                      })}
                    </div>
                    <label className="block">
                      服务场景 <span className={count > 15 ? 'text-bad' : 'text-muted'}>{count} / 15</span>
                      <Input aria-label="服务场景" value={scene} onChange={(e) => setScene(e.target.value)} />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label>
                  模板编号
                  <Input value={number} onChange={(e) => setNumber(e.target.value)} />
                </label>
                <p className="text-xs text-muted">
                  在微信公众平台查询编号。类目模板请按原名添加关键词，行业模板按微信要求填写。
                </p>
                <label>
                  关键词原名
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        addName()
                      }
                    }}
                  />
                </label>
                {duplicate && <p className="text-bad">该关键词已添加</p>}
                <Button variant="outline" disabled={duplicate || !name.trim()} onClick={addName}>
                  加入关键词
                </Button>
              </>
            )}
          </div>
          {tid ? (
            !!items.length && (
              <SubscriptionPreview
                mini={scope.kind === 'mp_subscribe'}
                title={title}
                sender={account.nick_name || scope.appid}
                avatar={account.head_img}
                action={scope.kind === 'mp_subscribe' ? '进入小程序查看' : '查看详情'}
                rows={chosen.map((c) => ({ label: c.name, value: c.example || '' }))}
              />
            )
          ) : (
            <div className={panel}>
              <p className="font-medium">字段预览</p>
              <p className="text-xs text-muted">拖拽或聚焦后按 Alt / Option + ↑ ↓ 排序</p>
              {chosen.map((field, i) => (
                <div key={field.kid} className="flex items-center rounded-md border bg-surface p-2">
                  {grip(field, i)}
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'移除 ' + field.name}
                    onClick={() => setChosen(chosen.filter((c) => c.kid !== field.kid))}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </fieldset>
      </DialogBody>
      <Actions write={write}>
        <Button
          disabled={write.isPending || !valid}
          onClick={() =>
            write.mutate(
              tid
                ? { tid, kid_list: chosen.map((c) => c.kid), scene_desc: scene.trim() }
                : { template_id_short: number.trim(), keyword_name_list: chosen.map((c) => c.name) },
            )
          }
        >
          确认添加
        </Button>
      </Actions>
    </>
  )
}

const versions = { formal: '正式版', trial: '体验版', developer: '开发版' }
function Send({
  scope,
  item,
  write,
}: {
  scope: NotificationScope
  item: NotificationTemplate
  write: Write
}) {
  const mp = scope.kind === 'mp_subscribe'
  const [confirm, setConfirm] = useState(false)
  const fields = templateFields(item.content)
  const { register, control, setValue } = useForm({
    defaultValues: {
      touser: '',
      values: fields.map(() => ''),
      version: 'formal',
      jump: '不跳转',
      page: '',
      url: '',
      target: '',
    },
  })
  const [touser, values, version, jump, page, url, target] = useWatch({
    control,
    name: ['touser', 'values', 'version', 'jump', 'page', 'url', 'target'],
  })
  const account = useContext(NotificationAccount)!
  const traditional = scope.kind === 'oa_template'
  const examples = exampleRows(
    item.example || '',
    fields.map((f) => f.label),
  )
  const sample = !confirm && !values.some(Boolean) && examples.some((text) => text !== '—')
  const targets = useNotificationList(scope, 'targets', {}, jump === '小程序')
  const selected = targets.isSuccess
    ? targets.data.items.find((t) => t.appid + '/' + t.ownership === target)
    : undefined
  const destination = mp
    ? versions[version as keyof typeof versions] + ' · ' + (page || '默认页面')
    : jump === '网页'
      ? url
      : selected
        ? selected.name + ' · ' + selected.appid + ' · ' + page
        : '不跳转'
  const single = /^[a-zA-Z0-9_-]+$/.test(touser)
  const valid =
    single &&
    values.every((v) => v.trim()) &&
    (jump === '网页' ? /^https?:\/\/[^\s/]+/i.test(url) : jump === '小程序' ? selected && page.trim() : true)
  function send() {
    if (!valid || write.isPending) return
    const body = {
      template_id: item.template_id,
      touser,
      data: Object.fromEntries(fields.map((field, i) => [field.key, { value: values[i] }])),
    }
    write.mutate(
      {
        ...body,
        ...(mp
          ? { miniprogram_state: version, lang: 'zh_CN', page: page || undefined }
          : selected
            ? {
                miniprogram: { appid: selected.appid, pagepath: page },
                target_ownership: selected.ownership,
              }
            : jump === '网页'
              ? { url }
              : {}),
      },
      { onError: () => setConfirm(false) },
    )
  }
  if (!fields.length)
    return (
      <DialogBody>
        <Alert tone="warn">无法完整识别模板字段，请查看模板详情，暂不能发送。</Alert>
      </DialogBody>
    )
  return (
    <>
      <DialogBody className="space-y-4">
        {confirm && (
          <Alert tone="warn">
            将真实发送微信消息。
            {scope.kind === 'oa_template'
              ? '接收人须关注当前服务号，禁止营销。'
              : '接收人须已主动订阅。' + (item.type === 2 ? '成功发送会消耗一次订阅机会。' : '')}
          </Alert>
        )}
        <div className={traditional ? columns : subscriptionColumns}>
          {confirm ? (
            <div className="space-y-3 break-all">
              <p>
                收件人 OpenID
                <br />
                <Mono>{touser}</Mono>
              </p>
              <p>
                跳转目标
                <br />
                <Mono>{destination}</Mono>
              </p>
            </div>
          ) : (
            <div className="min-w-0 space-y-3 break-all">
              <label className="block">
                当前{mp ? '小程序' : '服务号'}的单个 OpenID
                <Input autoComplete="off" aria-label="OpenID" {...register('touser')} />
              </label>
              {touser && !single && <p className="text-bad">请填写单个有效 OpenID</p>}
              {!traditional && (
                <div className="flex justify-between font-medium">
                  通知内容
                  <span className="text-xs font-normal text-muted">{sample ? '微信示例' : '实时预览'}</span>
                </div>
              )}
              {fields.map((field, i) => {
                const options = item.enums?.[field.key]
                const input = register(`values.${i}`)
                return (
                  <label key={field.key} className="block">
                    {field.label} <Mono className="text-muted">{field.key}</Mono>
                    {options?.length ? (
                      <select className={selectStyle} {...input}>
                        <option value="">请选择</option>
                        {options.map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        placeholder={traditional || examples[i] === '—' ? undefined : examples[i]}
                        autoComplete="off"
                        {...input}
                      />
                    )}
                  </label>
                )
              })}
              {mp ? (
                <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
                  <label className="block">
                    页面路径
                    <Input placeholder="可选，可带查询参数" {...register('page')} />
                  </label>
                  <label className="block">
                    小程序版本
                    <select className={selectStyle} {...register('version')}>
                      {Object.entries(versions).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : (
                <label className="block">
                  跳转方式
                  <select
                    className={selectStyle}
                    {...register('jump', {
                      onChange: () => {
                        setValue('url', '')
                        setValue('page', '')
                        setValue('target', '')
                      },
                    })}
                  >
                    <option>不跳转</option>
                    <option>网页</option>
                    <option>小程序</option>
                  </select>
                </label>
              )}
              {jump === '网页' && (
                <label className="block">
                  网页链接
                  <Input placeholder="https://" {...register('url')} />
                </label>
              )}
              {jump === '小程序' && (
                <>
                  <ReadState query={targets} />
                  {targets.isSuccess &&
                    (targets.data.items.length ? (
                      <>
                        <label className="block">
                          目标小程序
                          <select className={selectStyle} {...register('target')}>
                            <option value="">请选择</option>
                            {targets.data.items.map((t) => (
                              <option key={t.appid} value={t.appid + '/' + t.ownership}>
                                {t.name} · {t.appid}
                              </option>
                            ))}
                          </select>
                        </label>
                        <p className="text-xs text-muted">请核对服务号与目标小程序是否已在微信关联。</p>
                      </>
                    ) : (
                      <Alert>暂无可选小程序，请核对授权与分配，或改用网页、不跳转。</Alert>
                    ))}
                </>
              )}
              {jump === '小程序' && (
                <label className="block">
                  页面路径
                  <Input placeholder="请填写小程序内路径" {...register('page')} />
                </label>
              )}
            </div>
          )}
          {traditional ? (
            <div className={panel}>
              <h3 className="font-medium">{item.title}</h3>
              {fields.map((field, i) => (
                <div className="flex gap-3" key={field.key}>
                  <span className="w-1/3 shrink-0 text-muted">{field.label}</span>
                  <span className="whitespace-pre-wrap">{values[i] || '—'}</span>
                </div>
              ))}
              {!confirm && <p className="border-t pt-3 text-muted">{destination}</p>}
              {!confirm && item.example && (
                <p className="whitespace-pre-wrap border-t pt-3 text-xs text-muted">
                  示例
                  <br />
                  {item.example}
                </p>
              )}
            </div>
          ) : (
            <SubscriptionPreview
              mini={mp}
              title={item.title}
              sender={account.nick_name || scope.appid}
              avatar={account.head_img}
              action={mp || jump === '小程序' ? '进入小程序查看' : jump === '网页' ? '查看详情' : ''}
              rows={fields.map((f, i) => ({ label: f.label, value: sample ? examples[i] : values[i] }))}
            />
          )}
        </div>
      </DialogBody>
      <Actions write={write}>
        {confirm ? (
          <>
            <Button variant="outline" disabled={write.isPending} onClick={() => setConfirm(false)}>
              返回修改
            </Button>
            <Button disabled={write.isPending || !valid} onClick={send}>
              确认发送
            </Button>
          </>
        ) : (
          <Button
            disabled={!valid}
            onClick={() => {
              write.reset()
              setConfirm(true)
            }}
          >
            预览确认
          </Button>
        )}
      </Actions>
    </>
  )
}
