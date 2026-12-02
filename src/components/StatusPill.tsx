import { Badge, type Tone } from '@/components/ui/badge'
import { StatusDot } from '@/components/StatusDot'

/** 带圆点的状态徽章。圆点让状态在色觉障碍下也有第二重编码（位置 + 文案）。 */
export function StatusPill({ tone, label }: { tone: Tone; label: string }) {
  return (
    <Badge tone={tone}>
      <StatusDot tone={tone} title={label} />
      {label}
    </Badge>
  )
}
