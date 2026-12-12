import { useParams, useSearchParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { useMPSetAutoRelease, useMPVersions } from '@/lib/queries'

import { VersionTable } from './VersionTable'

const PAGE_SIZE = 20

export function AccountAuditsPage() {
  const { appid = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const offset = Number(params.get('offset') ?? '0') || 0

  const audits = useMPVersions(appid, true, PAGE_SIZE, offset)
  const saveAutoRelease = useMPSetAutoRelease(appid)

  return (
    <div>
      <PageHeader title="审核记录" />

      {saveAutoRelease.isError && (
        <ErrorBanner title="自动发布设置保存失败" error={saveAutoRelease.error} />
      )}
      {audits.isError ? (
        <ErrorBanner title="审核记录加载失败" error={audits.error} onRetry={() => void audits.refetch()} />
      ) : audits.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <VersionTable
          page={audits.data}
          saveAutoRelease={saveAutoRelease}
          onlyAudited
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
