import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api'
import { formatMaskedPhone } from '@/lib/format'
import { requestAccountPhone } from '@/lib/queries'

import { PhoneContext, usePhoneDisplayContext, type PhoneView } from './phoneDisplayContext'

export function PhoneDisplayScope({ children }: { children: ReactNode }) {
  const [view, setView] = useState<PhoneView | null>(null)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => () => pending.current?.abort(), [])

  function reset() {
    pending.current?.abort()
    setView(null)
  }

  async function toggle(position: string, accountId: string) {
    pending.current?.abort()
    if (view?.position === position && view.state === 'shown') {
      setView(null)
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setView({ position, state: 'loading' })
    try {
      const { phone } = await requestAccountPhone(accountId, controller.signal)
      if (!controller.signal.aborted) setView({ position, state: 'shown', phone })
    } catch (error) {
      if (!controller.signal.aborted) {
        setView({ position, state: 'failed', message: errorMessage(error) })
      }
    }
  }

  return <PhoneContext.Provider value={{ view, toggle, reset }}>{children}</PhoneContext.Provider>
}

type PhoneDisplayProps = {
  accountId: string
  maskedPhone: string
}

export function PhoneDisplay(props: PhoneDisplayProps) {
  return <PhoneDisplayControl key={props.accountId} {...props} />
}

function PhoneDisplayControl({ accountId, maskedPhone }: PhoneDisplayProps) {
  const position = useId()
  const context = usePhoneDisplayContext()

  const view = context.view?.position === position ? context.view : null
  const shown = view?.state === 'shown'
  const loading = view?.state === 'loading'
  const label = shown ? '隐藏完整手机号' : '查看完整手机号'

  return (
    <div>
      <span className="inline-flex items-center gap-1.5">
        <Mono>{shown ? view.phone : formatMaskedPhone(maskedPhone)}</Mono>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label={label}
          aria-pressed={shown}
          title={loading ? '正在查看手机号' : label}
          disabled={loading}
          onClick={() => context.toggle(position, accountId)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </Button>
      </span>
      {view?.state === 'failed' ? (
        <div role="alert" className="text-xs whitespace-normal text-bad">
          {view.message}，请重试
        </div>
      ) : null}
    </div>
  )
}
