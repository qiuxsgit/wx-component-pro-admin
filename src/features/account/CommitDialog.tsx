import { TriangleAlert } from 'lucide-react'
import { useState, type FormEvent, type ReactElement } from 'react'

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
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { FieldError } from '@/features/setup/FieldError'
import { templateTypeLabel } from '@/lib/enums'
import { formatUnixTime } from '@/lib/format'
import { useCodeTemplates, useMPCommit } from '@/lib/queries'

const textareaClass = 'mt-1.5 block w-full resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-sm text-fg placeholder:text-faint aria-invalid:border-bad-bd'

/** 版本号：微信只要求非空，这里额外挡掉空白与超长，避免拿一个空格当版本号。 */
function validateVersion(v: string): string | undefined {
  const s = v.trim()
  if (s === '') return '版本号必填'
  if (s.length > 64) return '版本号最长 64 字符'
  return undefined
}

/**
 * ext_json 填的是 extAppid **以外**的自定义配置，可以留空；要填就得是一个 JSON 对象。
 *
 * 微信要求 ext_json 是一段被再次编码成字符串的 JSON（不是笔误）。
 */
function validateExtJSON(v: string): string | undefined {
  const s = v.trim()
  if (s === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(s)
  } catch {
    return 'JSON 格式有误，请检查后重试'
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return '请输入 JSON 对象'
  }
  return undefined
}

/**
 * 拼出发给微信的 ext_json：用户填的那些配置 + extAppid。
 *
 * [重要] extAppid 由这里按当前账号注入，**不让人手填**：它是微信的必填项（缺了整段
 * ext_json 非法，85013），而代小程序上传的目标只可能是本账号 —— 手填除了填错没有别的可能。
 * 因此用户就算自己写了一个，也以当前 appid 为准。
 *
 * 入参必须已通过 validateExtJSON，否则 JSON.parse 会抛。
 */
function buildExtJSON(appid: string, v: string): string {
  const s = v.trim()
  const extra = s === '' ? {} : (JSON.parse(s) as Record<string, unknown>)
  return JSON.stringify({ ...extra, extAppid: appid })
}

/**
 * 表单主体。
 *
 * 弹窗关闭时卸载表单，重新打开从空白草稿和新的 mutation 状态开始。
 */
function CommitForm({
  appid,
  trialVersion,
  onDone,
}: {
  appid: string
  trialVersion: string | null
  onDone: () => void
}) {
  const templates = useCodeTemplates()
  const commit = useMPCommit(appid)

  const [templateID, setTemplateID] = useState('')
  const [userVersion, setUserVersion] = useState('')
  const [userDesc, setUserDesc] = useState('')
  const [extJSON, setExtJSON] = useState('')
  const [touched, setTouched] = useState(false)

  const selected = templates.data?.find((t) => t.template_id === templateID)
  // 微信回的模板顺序是乱的（#225、#217、#222 这样混排），按加入时间倒序才找得到刚加的那个。
  const options = templates.data ? [...templates.data].sort((a, b) => b.create_time - a.create_time) : []

  /**
   * 选模板时把模板自带的版本号与说明带出来。
   *
   * 模板本身就是"某个版本的代码"，绝大多数上传就是原样沿用它那两项；要改的人在下面
   * 两个输入框里改即可（换模板会重新带出，以模板为准）。
   */
  const pickTemplate = (id: string) => {
    setTemplateID(id)
    const t = templates.data?.find((x) => x.template_id === id)
    if (!t) return
    setUserVersion(t.user_version)
    setUserDesc(t.user_desc)
  }

  const versionErr = touched ? validateVersion(userVersion) : undefined
  const extErr = touched ? validateExtJSON(extJSON) : undefined
  const templateErr = touched && templateID === '' ? '请选择代码模板' : undefined

  const canSubmit = templates.isSuccess && options.length > 0 && !commit.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    setTouched(true)
    const invalidField = templateID === '' ? '#tpl'
      : validateVersion(userVersion) ? '#uv'
        : validateExtJSON(extJSON) ? '#ext'
          : null
    if (invalidField) {
      event.currentTarget.querySelector<HTMLElement>(invalidField)?.focus()
      return
    }
    commit.mutate(
      {
        template_id: templateID,
        user_version: userVersion.trim(),
        user_desc: userDesc,
        ext_json: buildExtJSON(appid, extJSON),
      },
      { onSuccess: onDone },
    )
  }

  return (
    <DialogContent
      className="max-h-[calc(100dvh-1.5rem)] w-[min(680px,calc(100vw-1.5rem))] rounded-xl sm:max-h-[min(760px,calc(100dvh-2.5rem))]"
      closeDisabled={commit.isPending}
    >
      <DialogHeader className="shrink-0 px-4 pt-5 pb-4 pr-12 sm:pl-6">
        <DialogTitle className="text-xl">上传代码</DialogTitle>
        <DialogDescription>目标小程序 <Mono>{appid}</Mono></DialogDescription>
      </DialogHeader>

      <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4 px-4 py-5 sm:px-6">
          <div>
            <Label htmlFor="tpl">代码模板</Label>
            {templates.isPending ? (
              <Skeleton className="mt-1.5 h-9 w-full" />
            ) : templates.isError ? (
              <ErrorBanner
                title="模板库加载失败"
                error={templates.error}
                onRetry={() => void templates.refetch()}
              />
            ) : templates.data.length === 0 ? (
              <Alert tone="warn" className="mt-1.5">
                代码模板库是空的。先去「平台 → 代码模板库」把草稿加入模板库。
              </Alert>
            ) : (
              <Select value={templateID} onValueChange={pickTemplate} disabled={commit.isPending}>
                <SelectTrigger
                  id="tpl"
                  className="mt-1.5 aria-invalid:border-bad-bd"
                  aria-invalid={Boolean(templateErr)}
                  aria-describedby="tpl-help tpl-error"
                >
                  <span className="min-w-0 flex-1 text-left">
                    <SelectValue placeholder="选择一个模板">
                      {selected ? (
                        <span className="flex items-baseline gap-1.5">
                          <Mono className="min-w-0 truncate">{selected.user_version || '（无版本号）'}</Mono>
                          <span className="shrink-0 text-muted">
                            · <Mono>#{selected.template_id}</Mono> · {templateTypeLabel(selected.template_type)}
                          </span>
                        </span>
                      ) : null}
                    </SelectValue>
                  </span>
                </SelectTrigger>
                <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[var(--radix-select-content-available-width)]">
                  {options.map((t) => (
                    <SelectItem key={t.template_id} value={t.template_id} className="py-2">
                      <span className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                        <Mono>{t.user_version || '（无版本号）'}</Mono>
                        <span className="text-[13px]">{t.user_desc || '（无说明）'}</span>
                        <span className="text-[12px] text-muted">
                          <Mono>#{t.template_id}</Mono> · {templateTypeLabel(t.template_type)} ·{' '}
                          <Mono>{formatUnixTime(t.create_time)}</Mono>
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {templates.isSuccess && options.length > 0 && (
              <p id="tpl-help" className="mt-1 text-xs text-muted">
                选择后自动填入版本号和版本说明，可继续编辑。
              </p>
            )}
            <div id="tpl-error"><FieldError message={templateErr} /></div>
          </div>

          <div>
            <Label htmlFor="uv">版本号</Label>
            <Input
              id="uv"
              className="mt-1.5 max-w-54 font-mono"
              placeholder="例如 1.4.6"
              value={userVersion}
              onChange={(e) => setUserVersion(e.target.value)}
              disabled={commit.isPending}
              aria-invalid={Boolean(versionErr)}
              aria-describedby="version-error"
            />
            <div id="version-error"><FieldError message={versionErr} /></div>
          </div>

          <div>
            <Label htmlFor="ud">版本说明</Label>
            <textarea
              id="ud"
              rows={3}
              className={textareaClass}
              placeholder="填写本次更新内容"
              value={userDesc}
              onChange={(e) => setUserDesc(e.target.value)}
              disabled={commit.isPending}
            />
          </div>

          <div>
            <Label htmlFor="ext">
              扩展配置 <span className="text-xs font-normal text-muted">可选</span>
            </Label>
            <textarea
              id="ext"
              rows={3}
              className={`${textareaClass} font-mono`}
              placeholder={'{"ext":{}}'}
              value={extJSON}
              onChange={(e) => setExtJSON(e.target.value)}
              disabled={commit.isPending}
              spellCheck={false}
              aria-invalid={Boolean(extErr)}
              aria-describedby="ext-help ext-error"
            />
            <p id="ext-help" className="mt-1 text-xs text-muted">
              填写 JSON 对象即可。提交时会自动填入目标小程序的 <Mono>extAppid</Mono>。
            </p>
            <div id="ext-error"><FieldError message={extErr} /></div>
          </div>
        </DialogBody>

        <DialogFooter className="shrink-0 flex-col items-stretch gap-3 px-4 py-4 sm:px-6">
          {commit.isError && (
            <div className="max-h-24 overflow-y-auto [&>div]:mb-0">
              <ErrorBanner title="上传失败" error={commit.error} />
            </div>
          )}
          {trialVersion !== null && (
            <Alert tone="warn" className="flex items-start gap-2 px-3 py-2">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">
                上传将覆盖当前体验版 <Mono className="font-semibold">{trialVersion || '（无版本号）'}</Mono>。
              </span>
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onDone} disabled={commit.isPending}>
              取消
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {commit.isPending ? '上传中…' : '上传为体验版'}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function CommitDialog({
  appid,
  trialVersion,
  trigger,
}: {
  appid: string
  trialVersion: string | null
  trigger: ReactElement
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      {open && <CommitForm appid={appid} trialVersion={trialVersion} onDone={() => setOpen(false)} />}
    </Dialog>
  )
}
