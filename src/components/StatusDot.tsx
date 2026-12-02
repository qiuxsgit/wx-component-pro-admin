import type { Tone } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const TONE_BG: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
  idle: 'bg-idle',
  neutral: 'bg-idle',
}

/**
 * 左栏每个账号带的状态圆点，构成免费的全局健康视图 ——
 * 不必进入账号就知道哪个出了问题（设计 §6）。
 */
export function StatusDot({ tone, title }: { tone: Tone; title: string }) {
  return (
    <span
      role="img"
      aria-label={title}
      title={title}
      className={cn('inline-block size-2 shrink-0 rounded-full', TONE_BG[tone])}
    />
  )
}
