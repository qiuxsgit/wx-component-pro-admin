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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { FieldError } from '@/features/setup/FieldError'
import { templateTypeLabel } from '@/lib/enums'
import { formatUnixTime } from '@/lib/format'
import { useCodeTemplates, useMPCommit } from '@/lib/queries'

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
    return 'ext_json 不是合法 JSON'
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return 'ext_json 要是一个 JSON 对象'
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
 * [重要] 它挂在 DialogContent 里，关闭时随之卸载 —— 表单状态与 mutation 因此每次打开
 * 都是干净的。**不要把这些 state 提到 CommitDialog 上**：那样上次填的内容会留到下一次，
 * 切到另一个账号时会把上一个账号的版本号与配置带过去。
 */
function CommitForm({ appid, onDone }: { appid: string; onDone: () => void }) {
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

  const submit = () => {
    setTouched(true)
    if (validateVersion(userVersion) || validateExtJSON(extJSON) || templateID === '') return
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
    <>
      <DialogBody className="space-y-4">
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
            <Select value={templateID} onValueChange={pickTemplate}>
              <SelectTrigger id="tpl" className="mt-1.5">
                {/*
                  选项是两行的，而 trigger 只有一行高 —— 这里显式给一行摘要，
                  Radix 就不会把整块选项原样塞进 trigger。
                */}
                <SelectValue className="min-w-0 flex-1 truncate text-left" placeholder="选择一个模板">
                  {selected
                    ? `${selected.user_version || '（无版本号）'} · ${selected.user_desc || '（无说明）'} · #${selected.template_id}`
                    : null}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options.map((t) => (
                  // 光靠 ID + 版本号认不出是哪个模板：说明才是人写给人看的那一行，
                  // 所以它排在第一行，ID / 类型 / 加入时间退到第二行做区分。
                  <SelectItem key={t.template_id} value={t.template_id} className="py-2">
                    <span className="flex flex-col gap-0.5">
                      <span className="flex items-baseline gap-2">
                        <span className="font-mono">{t.user_version || '（无版本号）'}</span>
                        <span className="text-[13px]">{t.user_desc || '（无说明）'}</span>
                      </span>
                      <span className="text-[12px] text-muted">
                        #{t.template_id} · {templateTypeLabel(t.template_type)} ·{' '}
                        {formatUnixTime(t.create_time)}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <FieldError message={templateErr} />
        </div>

        <div>
          <Label htmlFor="uv">版本号</Label>
          <Input
            id="uv"
            className="mt-1.5 font-mono"
            placeholder="1.2.0"
            value={userVersion}
            onChange={(e) => setUserVersion(e.target.value)}
            aria-invalid={Boolean(versionErr)}
          />
          <FieldError message={versionErr} />
          <p className="mt-1 text-[12px] text-faint">
            选定模板后自动带出模板自带的版本号与说明，可以改。
            微信允许用同一版本号反复上传覆盖体验版，本地流水会各记一条。
          </p>
        </div>

        <div>
          <Label htmlFor="ud">版本说明</Label>
          <Input
            id="ud"
            className="mt-1.5"
            placeholder="改了什么"
            value={userDesc}
            onChange={(e) => setUserDesc(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="ext">ext_json（可选）</Label>
          <textarea
            id="ext"
            rows={4}
            className="mt-1.5 w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-[12px] text-fg focus-visible:border-accent focus-visible:outline-none"
            placeholder={'{"ext":{}}'}
            value={extJSON}
            onChange={(e) => setExtJSON(e.target.value)}
            aria-invalid={Boolean(extErr)}
          />
          <FieldError message={extErr} />
          <p className="mt-1 text-[12px] text-faint">
            第三方平台的自定义配置（<Mono>ext</Mono>、<Mono>extPages</Mono> 等），留空即可。
            微信必填的 <Mono>extAppid</Mono> 提交时自动带上本账号的 <Mono>{appid}</Mono>，不用自己填。
          </p>
        </div>

        {commit.isError ? <ErrorBanner title="上传失败" error={commit.error} /> : null}
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={commit.isPending}>
          取消
        </Button>
        <Button onClick={submit} disabled={commit.isPending}>
          {commit.isPending ? '上传中…' : '上传'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function CommitDialog({
  appid,
  open,
  onOpenChange,
}: {
  appid: string
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(40rem,calc(100vw-2rem))]">
        <DialogHeader>
          <DialogTitle>上传代码并生成体验版</DialogTitle>
          <DialogDescription>
            用代码模板库里的模板为 <Mono>{appid}</Mono> 上传代码。
            上传会覆盖当前体验版，不影响线上版与进行中的审核。
          </DialogDescription>
        </DialogHeader>
        <CommitForm appid={appid} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
