import { createContext, useContext } from 'react'

export type PhoneView =
  | { position: string; state: 'loading' }
  | { position: string; state: 'shown'; phone: string }
  | { position: string; state: 'failed'; message: string }

export const PhoneContext = createContext<{
  view: PhoneView | null
  toggle: (position: string, accountId: string) => void
  reset: () => void
} | null>(null)

export function usePhoneDisplayContext() {
  const context = useContext(PhoneContext)
  if (!context) throw new Error('PhoneDisplay 须放在 PhoneDisplayScope 内')
  return context
}

export function useResetPhoneDisplay() {
  return usePhoneDisplayContext().reset
}
