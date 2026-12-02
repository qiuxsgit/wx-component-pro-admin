import { useParams, useSearchParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { useMPVersions } from '@/lib/queries'

import { VersionTable } from './VersionTable'

const PAGE_SIZE = 20

export function AccountAuditsPage() {
  const { appid = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const offset = Number(params.get('offset') ?? '0') || 0

  const audits = useMPVersions(appid, true, PAGE_SIZE, offset)

  return (
    <div>
      <PageHeader
        title="审核记录"
        description={
          <>
            提审过的版本流水。审核结果来自微信推送的 <Mono>weapp_audit_success</Mono> /{' '}
            <Mono>weapp_audit_fail</Mono> 事件 —— 本服务不轮询微信查审核状态。
            回调丢失时用「版本与发布」页的「与微信校准」补救。
          </>
        }
      />

      {audits.isError ? (
        <ErrorBanner title="审核记录加载失败" error={audits.error} onRetry={() => void audits.refetch()} />
      ) : audits.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <VersionTable
          page={audits.data}
          emptyTitle="还没有提审记录"
          emptyHint="在「版本与发布」页把体验版提交审核后，这里会出现记录。"
          onOffsetChange={(next) => {
            const merged = new URLSearchParams(params)
            merged.set('offset', String(next))
            setParams(merged, { replace: true })
          }}
        />
      )}
    </div>
  )
}
