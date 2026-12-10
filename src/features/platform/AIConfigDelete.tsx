import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

export function AIConfigDelete({ name, pending, error, reset, remove }: {
  name: string; pending: boolean; error: unknown; reset: () => void; remove: (onSuccess: () => void) => void
}) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={next => { if (next) reset(); setOpen(next) }}>
    <DialogTrigger asChild><Button variant="link" size="sm" className="text-bad" aria-label={`删除${name}`}>删除</Button></DialogTrigger>
    <DialogContent className="w-[28rem]" closeDisabled={pending}>
      <DialogHeader><DialogTitle>删除 {name}</DialogTitle><DialogDescription>删除后无法恢复。</DialogDescription></DialogHeader>
      {!!error && <DialogBody><ErrorBanner title="删除失败" error={error} /></DialogBody>}
      <DialogFooter><DialogClose asChild><Button variant="outline" disabled={pending}>取消</Button></DialogClose>
        <Button variant="danger" disabled={pending} onClick={() => remove(() => setOpen(false))}>确认删除</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
