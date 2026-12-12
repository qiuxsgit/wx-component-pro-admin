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
import { useMPSubmitAudit } from '@/lib/queries'
import type { MPVersion } from '@/lib/types'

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
      item_list: itemList.trim() ? JSON.parse(itemList) as unknown[] : undefined,
      auto_release: autoRelease,
      version_id: autoRelease ? trial.id : undefined,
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
          <Label htmlFor="il">item_list（高级，可留空）</Label>
          <textarea
            id="il"
            rows={4}
            className="mt-1.5 w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-[12px] text-fg focus-visible:border-accent focus-visible:outline-none"
            placeholder='[{"address":"pages/index","tag":"","first_class":"","first_id":0}]'
            value={itemList}
            onChange={(e) => setItemList(e.target.value)}
            aria-invalid={Boolean(itemErr)}
          />
          <FieldError message={itemErr} />
          <p className="mt-1 text-[12px] leading-relaxed text-faint">
            留空是<strong>正常用法</strong>：微信会按小程序自己配置的服务类目处理。
            只有需要覆盖类目时才填，结构以微信「提交审核」文档为准。
          </p>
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
