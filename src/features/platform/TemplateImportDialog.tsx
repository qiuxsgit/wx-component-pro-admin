import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { templateTypeLabel } from '@/lib/enums'
import { useResolveTemplateImport } from '@/lib/queries'
import type { TemplateImport } from '@/lib/types'

import { TemplateProjectScopeSummary } from './TemplateProjectsPanel'

export function TemplateImportDialog({ item, onClose, onSettled, onRestoreFocus }: {
  item: TemplateImport
  onClose: () => void
  onSettled: (result: TemplateImport | null) => void
  onRestoreFocus: () => void
}) {
  const [result, setResult] = useState(item)
  const [templateID, setTemplateID] = useState('')
  const [ending, setEnding] = useState(false)
  const [checked, setChecked] = useState(false)
  const action = useResolveTemplateImport()

  function submit(mode: 'lookup' | 'bind' | 'close') {
    action.mutate({
      id: result.import_id,
      templateID: mode === 'bind' ? templateID : undefined,
      close: mode === 'close',
    }, {
      onSuccess: (next) => {
        if (!next || next.status === 'bound') {
          onSettled(next)
          return
        }
        setResult(next)
        setTemplateID('')
        setChecked(true)
        setEnding(false)
      },
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !action.isPending) onClose() }}>
      <DialogContent className="max-w-[520px]" closeDisabled={action.isPending}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}>
        <DialogHeader>
          <DialogTitle>{ending ? '确认微信未入库' : result.wechat_confirmed ? '待确认归属' : '微信入库结果待核对'}</DialogTitle>
          <DialogDescription>
            版本 <Mono>{result.user_version || '—'}</Mono> · 草稿 ID <Mono>{result.draft_id}</Mono>
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-[13px]">
          {ending ? (
            <p>请核实微信模板库里没有这个版本。结束记录后，可以从草稿箱重新提交。</p>
          ) : (
            <>
              <Alert tone="idle">
                <strong>{templateTypeLabel(result.template_type)} · {result.project?.name ?? result.project_id}</strong>
                <p>{result.wechat_confirmed ? '微信已入库。确认模板 ID 后按项目范围对租户开放。' : '微信未返回明确结果，可重新查询模板库。'}</p>
              </Alert>
              {checked ? <Alert tone="warn" role="status">暂未查到唯一对应的模板，可稍后重试。</Alert> : null}
              {result.candidates?.length ? (
                <div className="space-y-1.5">
                  <label htmlFor="matching-template" className="font-semibold">核对候选版本</label>
                  <select id="matching-template" className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-fg"
                    value={templateID} onChange={(event) => setTemplateID(event.target.value)} disabled={action.isPending}>
                    <option value="">请选择已核对的模板</option>
                    {result.candidates.map((candidate) => (
                      <option key={candidate.template_id} value={candidate.template_id}>
                        {candidate.user_version} · 模板 ID {candidate.template_id} · {candidate.user_desc}
                      </option>
                    ))}
                  </select>
                  <p className="text-muted">确认后的可见范围：<TemplateProjectScopeSummary project={result.project ?? null} /></p>
                </div>
              ) : null}
              {result.can_close ? (
                <Button size="sm" variant="link" className="p-0" onClick={() => { action.reset(); setEnding(true) }}
                  disabled={action.isPending}>确认微信未入库</Button>
              ) : null}
            </>
          )}
          {action.isError ? <ErrorBanner title="处理待确认记录失败" error={action.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={ending ? () => { action.reset(); setEnding(false) } : onClose}
            disabled={action.isPending}>{ending ? '返回' : '关闭'}</Button>
          <Button size="sm" variant={!ending && result.candidates?.length ? 'outline' : 'default'}
            disabled={action.isPending} onClick={() => submit(ending ? 'close' : 'lookup')}>
            {action.isPending ? '处理中…' : ending ? '结束待确认' : '重试查询'}
          </Button>
          {!ending && result.candidates?.length ? (
            <Button size="sm" disabled={action.isPending || !templateID} onClick={() => submit('bind')}>确认归属</Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
