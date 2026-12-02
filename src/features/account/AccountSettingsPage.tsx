import { useParams } from 'react-router-dom'

import { PageHeader } from '@/components/PageHeader'

import { DomainEditor } from './DomainEditor'
import { PrivacyEditor } from './PrivacyEditor'

/**
 * 「域名与隐私」页。两块都是**代小程序修改微信侧配置**，
 * 放一页是因为它们改动频率相近、且都属于"发版前要检查一遍"的东西。
 */
export function AccountSettingsPage() {
  const { appid = '' } = useParams()

  return (
    <div className="space-y-4">
      <PageHeader
        title="域名与隐私"
        description="直接改微信侧的小程序配置。改完通常要发布一个新版本才对线上生效。"
      />
      <DomainEditor appid={appid} />
      <PrivacyEditor appid={appid} />
    </div>
  )
}
