import * as React from 'react'

import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api'

/** InlineConfirm 关心的 mutation 状态。只取这四件，调用方的入参类型与它无关。 */
export interface InlineConfirmState {
  isPending: boolean
  isSuccess: boolean
  isError: boolean
  error: unknown
}

/**
 * 就地二次确认 + 常驻结果文案。
 *
 * 两条约束决定了它长这样：
 *   1. **失败信息不用 toast**（设计 §12）—— 结果渲染成按钮下方的常驻文案，
 *      不会自己消失，运维可以照着错误原文去查。
 *   2. 危险操作要二次确认，但一个卡片里的单个动作不值得开弹窗 ——
 *      展开成"说明 + 确认/取消"，与模板库的删除同一手法。
 *
 * `warning` 是展开后才显示的说明：它要回答"点下去会发生什么、失败了会怎样"，
 * 而不是复述按钮文案。
 */
export function InlineConfirm({
  label,
  confirmLabel = '确认',
  warning,
  successText,
  state,
  onConfirm,
  onReset,
  icon,
}: {
  label: React.ReactNode
  confirmLabel?: string
  warning: React.ReactNode
  successText: string
  state: InlineConfirmState
  /** done 用于收起确认态，接在 mutation 的 onSettled 上。 */
  onConfirm: (done: () => void) => void
  /** 展开确认态时调用，用来清掉上一轮的成败文案。 */
  onReset: () => void
  icon?: React.ReactNode
}) {
  const [confirming, setConfirming] = React.useState(false)

  return (
    <div>
      {confirming ? (
        <div>
          <p className="mb-2 text-[12px] leading-relaxed text-warn">{warning}</p>
          <span className="inline-flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={state.isPending}
              onClick={() => onConfirm(() => setConfirming(false))}
            >
              {icon}
              {confirmLabel}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              取消
            </Button>
          </span>
        </div>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            onReset()
            setConfirming(true)
          }}
        >
          {icon}
          {label}
        </Button>
      )}

      {state.isSuccess ? <p className="mt-2 text-[12px] text-ok">{successText}</p> : null}
      {state.isError ? (
        <p className="mt-2 text-[12px] leading-relaxed text-bad">{errorMessage(state.error)}</p>
      ) : null}
    </div>
  )
}
