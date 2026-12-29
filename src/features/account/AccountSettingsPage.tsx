import { Navigate, useOutletContext, useParams } from 'react-router-dom'

import { PageHeader } from '@/components/PageHeader'
import { ACCOUNT_TYPE_MINI } from '@/lib/enums'

import { BusinessDomainEditor } from './BusinessDomainEditor'
import { CategoryEditor } from './CategoryEditor'
import { DomainEditor } from './DomainEditor'
import { PrivacyEditor } from './PrivacyEditor'

export function AccountSettingsPage({ section }: { section: 'domain' | 'privacy' | 'categories' }) {
  const { appid = '' } = useParams()
  const accountType = useOutletContext<number>()
  if (accountType !== ACCOUNT_TYPE_MINI) return <Navigate to=".." replace />

  return (
    <div className="space-y-4">
      <PageHeader title={{ domain: '域名', privacy: '用户隐私保护指引', categories: '服务类目' }[section]} />
      {section === 'categories' ? <CategoryEditor key={appid} appid={appid} /> :
        section === 'domain' ? <>
          <DomainEditor key={'server-' + appid} appid={appid} />
          <BusinessDomainEditor key={'business-' + appid} appid={appid} />
        </> : <PrivacyEditor key={appid} appid={appid} />}
    </div>
  )
}
