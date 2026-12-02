import { Check, Copy } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * 复制到剪贴板。
 *
 * navigator.clipboard 只在安全上下文（HTTPS 或 localhost）里存在，
 * 而管理端本就必须走 HTTPS（会话 Cookie 带 Secure）。仍留一条 execCommand
 * 兜底，免得某些内网自签名环境下按钮变成哑的。
 */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 落到下面的兜底 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function CopyButton({
  value,
  label = '复制',
  className,
}: {
  value: string
  label?: string
  className?: string
}) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const onClick = useCallback(async () => {
    const ok = await copyText(value)
    setState(ok ? 'done' : 'fail')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 1600)
  }, [value])

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => void onClick()}
      className={cn('shrink-0', className)}
      aria-label={label}
      title={label}
    >
      {state === 'done' ? <Check className="text-ok" /> : <Copy />}
      {state === 'fail' ? '复制失败' : state === 'done' ? '已复制' : label}
    </Button>
  )
}
