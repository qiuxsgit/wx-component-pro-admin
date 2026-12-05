import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { templateTypeLabel } from '@/lib/enums'
import { useAddTemplate } from '@/lib/queries'
import type { TemplateDraft } from '@/lib/types'

export function TemplateDraftDialog({ draft, onClose, onAdded, onRestoreFocus }: {
  draft: TemplateDraft
  onClose: () => void
  onAdded: (type: 0 | 1) => void
  onRestoreFocus: () => void
}) {
  const [type, setType] = useState<0 | 1 | null>(null)
  const add = useAddTemplate()

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !add.isPending) onClose() }}>
      <DialogContent className="max-w-[470px]" closeDisabled={add.isPending}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}>
        <DialogHeader>
          <DialogTitle className="text-lg">加入模板库</DialogTitle>
          <DialogDescription>版本 <Mono>{draft.user_version || '—'}</Mono> · 草稿 ID <Mono>{draft.draft_id}</Mono></DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <fieldset className="space-y-2" disabled={add.isPending}>
            <legend className="mb-2 text-[13px] font-semibold">微信类型</legend>
            {([0, 1] as const).map((option) => (
              <label key={option} className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border-strong p-3 has-[:checked]:border-accent has-[:checked]:bg-raised">
                <input type="radio" name="template-type" className="mt-1 accent-accent" checked={type === option} onChange={() => setType(option)} />
                <span className="text-[13px]">
                  <strong>{templateTypeLabel(option)}</strong>
                  <span className="mt-0.5 block text-xs text-muted">
                    {option === 0 ? '加入后即可用于小程序代码上传。' : '通过微信审核后，才可用于小程序代码上传。'}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-[13px] text-muted">加入后无法直接修改微信类型。新模板默认专用、未分配。</p>
          {add.isError ? <ErrorBanner title="加入模板库失败" error={add.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose} disabled={add.isPending}>取消</Button>
          <Button size="sm" disabled={type === null || add.isPending} onClick={() => {
            if (type !== null) add.mutate({ draft_id: draft.draft_id, template_type: type }, { onSuccess: () => onAdded(type) })
          }}>
            {add.isPending ? '加入中…' : '确认加入'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
