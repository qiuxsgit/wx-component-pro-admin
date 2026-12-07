import { useRef, useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useDeleteTemplate } from '@/lib/queries'
import type { CodeTemplate } from '@/lib/types'

type TemplatePresence = 'present' | 'absent' | 'unknown'

export function DeleteTemplateDialog({ template, onClose, onDeleted, onRestoreFocus, refreshTemplate }: {
  template: CodeTemplate
  onClose: () => void
  onDeleted: () => void
  onRestoreFocus: () => void
  refreshTemplate: () => Promise<TemplatePresence>
}) {
  const [presence, setPresence] = useState<TemplatePresence>('present')
  const [checking, setChecking] = useState(false)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const remove = useDeleteTemplate()
  const busy = remove.isPending || checking
  const impact = template.project?.visibility === 1
    ? '这是通用模板，所有租户将无法再选择。'
    : template.project?.tenants.length
      ? `已分配的 ${template.project.tenants.length} 个租户将无法再选择此模板。`
      : '此模板当前对租户不可见。'

  async function refresh() {
    setChecking(true)
    setPresence(await refreshTemplate())
    setChecking(false)
  }

  async function confirm() {
    setPresence('unknown')
    try {
      await remove.mutateAsync(template.template_id)
    } catch {
      await refresh()
      return
    }
    await refresh()
    onDeleted()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-w-[470px]" closeDisabled={busy}
        onOpenAutoFocus={(event) => { event.preventDefault(); cancelButton.current?.focus() }}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus() }}>
        <DialogHeader>
          <DialogTitle className="text-lg">删除模板</DialogTitle>
          <DialogDescription>版本 <Mono>{template.user_version || '—'}</Mono> · 模板 ID <Mono>{template.template_id}</Mono></DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-[13px]">
          <p>此操作会从微信代码模板库删除模板。{impact}删除后无法恢复。</p>
          {remove.isError ? (
            <>
              <ErrorBanner title="删除模板失败" error={remove.error} />
              {!checking && presence === 'unknown' ? <p role="status" className="text-muted">模板状态暂未确认</p> : null}
              {!checking && presence === 'absent' ? <p role="status" className="text-muted">模板已从微信列表移除</p> : null}
            </>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button ref={cancelButton} size="sm" variant="outline" onClick={onClose} disabled={busy}>{presence === 'absent' ? '关闭对话框' : '取消'}</Button>
          {remove.isError && presence === 'unknown' ? (
            <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={busy}>刷新模板状态</Button>
          ) : null}
          <Button size="sm" variant="danger" onClick={() => void confirm()} disabled={busy || presence !== 'present'}>
            {remove.isPending ? '删除中…' : checking ? '读取中…' : '确认删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
