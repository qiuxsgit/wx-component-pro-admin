import { Navigate, useOutletContext, useParams } from 'react-router-dom'

import { PageHeader } from '@/components/PageHeader'
import { ACCOUNT_TYPE_MINI } from '@/lib/enums'

import { DomainEditor } from './DomainEditor'
import { PrivacyEditor } from './PrivacyEditor'

export function AccountSettingsPage({ section }: { section: 'domain' | 'privacy' }) {
  const { appid = '' } = useParams()
  const accountType = useOutletContext<number>()
  if (accountType !== ACCOUNT_TYPE_MINI) return <Navigate to=".." replace />

  return (
    <div className="space-y-4">
      <PageHeader title={section === 'domain' ? '域名' : '用户隐私保护指引'} />
      {section === 'domain' ? <DomainEditor key={appid} appid={appid} /> : <PrivacyEditor key={appid} appid={appid} />}
    </div>
  )
}
