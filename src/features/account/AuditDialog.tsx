import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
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
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { useAuditCategories, type AuditCategory } from '@/lib/categories'
import { useMPSubmitAudit } from '@/lib/queries'
import type { MPVersion } from '@/lib/types'

const categoryKey = (v: AuditCategory) => [v.first_id, v.second_id, v.third_id].join('-')

/** item_list 是透传给微信的类目覆盖，必须是 JSON 数组。 */
function validateItemList(v: string): string | undefined {
  if (v.trim() === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(v)
  } catch {
    return 'item_list 不是合法 JSON'
  }
  if (!Array.isArray(parsed)) return 'item_list 必须是数组'
  if (parsed.length > 5) return '最多选择 5 个提审类目'
  return undefined
}

/**
 * 表单主体。
 *
 * [重要] 它挂在 DialogContent 里，关闭时随之卸载 —— 表单状态与 mutation 因此每次打开
 * 都是干净的，版本说明也会按当时的体验版重新带出。**不要把这些 state 提到 AuditDialog 上**：
 * 那样上次填的内容会留到下一次，重新上传过体验版之后带出的还是上一版的说明。
 */
function AuditForm({
  trial,
  appid,
  onDone,
}: {
  trial: MPVersion
  appid: string
  onDone: () => void
}) {
  const submit = useMPSubmitAudit(appid)
  // 提审的就是这个体验版，它上传时写的说明就是要给审核人员看的那句话 —— 直接带出来当默认值。
  const [versionDesc, setVersionDesc] = useState(trial.user_desc)
  const [feedback, setFeedback] = useState('')
  const categories = useAuditCategories(appid)
  const [selected, setSelected] = useState<AuditCategory[]>([])
  const [advanced, setAdvanced] = useState(false)
  const [itemList, setItemList] = useState('')
  const [autoRelease, setAutoRelease] = useState(false)
  const [touched, setTouched] = useState(false)

  const itemErr = touched ? validateItemList(itemList) : undefined

  const onSubmit = () => {
    setTouched(true)
    if (validateItemList(itemList)) return
    submit.mutate({
      version_desc: versionDesc,
      feedback_info: feedback,
      item_list: advanced ? (itemList.trim() ? JSON.parse(itemList) as unknown[] : undefined)
        : selected.length ? selected : undefined,
      auto_release: autoRelease,
      version_id: trial.id,
    }, { onSuccess: onDone })
  }

  return (
    <>
      <DialogBody className="space-y-4">
        <div>
          <Label htmlFor="vd">版本说明</Label>
          <Input
            id="vd"
            className="mt-1.5"
            placeholder="本次提审的说明，会展示给审核人员"
            value={versionDesc}
            onChange={(e) => setVersionDesc(e.target.value)}
          />
          <p className="mt-1 text-[12px] text-faint">
            默认带出体验版上传时写的说明，可以改。
          </p>
        </div>

        <div>
          <Label htmlFor="fb">反馈内容</Label>
          <Input
            id="fb"
            className="mt-1.5"
            placeholder="给审核人员的补充说明，如测试账号"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label>提审类目（选填）</Label>
            <Button variant="link" size="sm" onClick={() => {
              setItemList(!advanced && selected.length ? JSON.stringify(selected, null, 2) : '')
              setSelected([])
              setAdvanced(!advanced)
            }}>{advanced ? '清空并返回类目选择' : '编辑高级 JSON'}</Button>
          </div>
          {advanced ? <>
            <textarea aria-label="页面类目 JSON 数组" rows={4}
              className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-[12px] text-fg focus-visible:border-accent focus-visible:outline-none"
              value={itemList} onChange={e => setItemList(e.target.value)} aria-invalid={Boolean(itemErr)} />
            <FieldError message={itemErr} />
          </> : categories.error ? <ErrorBanner title="无法读取提审类目" error={categories.error} onRetry={() => void categories.refetch()} /> :
            <div className="max-h-36 space-y-2 overflow-y-auto py-1 text-sm">
              {categories.isPending ? '正在读取类目…' : !categories.data?.length ? '暂无可选类目，请先添加服务类目并等待审核通过。' :
                categories.data.map(item => {
                  const checked = selected.some(v => categoryKey(v) === categoryKey(item))
                  return <label key={categoryKey(item)} className="flex items-center gap-2">
                    <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 5}
                      onChange={() => setSelected(checked ? selected.filter(v => categoryKey(v) !== categoryKey(item)) : [...selected, item])} />
                    {[item.first_class, item.second_class, item.third_class].filter(Boolean).join(' / ')}
                  </label>
                })}
            </div>}
          <p className="mt-1 text-[12px] text-faint">最多选择 5 项。留空沿用微信配置，不会修改主营类目。</p>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={autoRelease}
            disabled={submit.isPending}
            onChange={(event) => setAutoRelease(event.currentTarget.checked)}
          />
          审核通过后自动发布
        </label>
        <Alert tone="warn">微信对提审有频率限制，审核期间可提交新体验版。</Alert>

        {submit.isError ? <ErrorBanner title="提审失败" error={submit.error} /> : null}
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={submit.isPending}>
          取消
        </Button>
        <Button onClick={onSubmit} disabled={submit.isPending}>
          {submit.isPending ? '提交中…' : '提交审核'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function AuditDialog({
  appid,
  trial,
  onClose,
}: {
  appid: string
  trial: MPVersion | null
  onClose: () => void
}) {
  return (
    <Dialog open={trial !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      {trial && (
        <DialogContent className="w-[min(40rem,calc(100vw-2rem))]">
          <DialogHeader>
            <DialogTitle>提交审核</DialogTitle>
            <DialogDescription>
              提审版本为 <Mono>{trial.user_version || '无版本号'}</Mono>。审核结果由微信推送。
            </DialogDescription>
          </DialogHeader>
          <AuditForm trial={trial} appid={appid} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  )
}
