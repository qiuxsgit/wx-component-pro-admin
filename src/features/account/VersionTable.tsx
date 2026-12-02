import { EmptyState } from '@/components/EmptyState'
import { Mono } from '@/components/Mono'
import { StatusPill } from '@/components/StatusPill'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Pagination } from '@/components/Pagination'
import { screenshotIDs, stageView } from '@/lib/mpslots'
import { formatTime } from '@/lib/format'
import type { MPVersionPage } from '@/lib/types'

/**
 * 版本流水表。「版本与发布」与「审核记录」共用 —— 后者只是把
 * onlyAudited 打开，列完全一样，拆成两套只会让两处慢慢长歪。
 *
 * [重要] 驳回原因直接显示在这一行里，不必点进别的页面才看得到（设计 §8）。
 */
export function VersionTable({
  page,
  emptyTitle,
  emptyHint,
  onOffsetChange,
}: {
  page: MPVersionPage
  emptyTitle: string
  emptyHint: string
  onOffsetChange: (offset: number) => void
}) {
  if (page.items.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />
  }

  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>版本号</TableHead>
            <TableHead>阶段</TableHead>
            <TableHead>模板</TableHead>
            <TableHead>审核单号</TableHead>
            <TableHead>时间</TableHead>
            <TableHead>说明 / 驳回原因</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.items.map((v) => {
            const stage = stageView(v)
            const shots = screenshotIDs(v.audit_screenshot)
            return (
              <TableRow key={v.id}>
                <TableCell className="whitespace-nowrap">
                  <Mono>{v.user_version || '—'}</Mono>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <StatusPill tone={stage.tone} label={stage.label} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Mono className="text-muted">{v.template_id === '0' ? '—' : v.template_id}</Mono>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Mono className="text-muted">{v.audit_id === '0' ? '—' : v.audit_id}</Mono>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Mono className="text-muted">
                    {formatTime(v.released_at ?? v.audited_at ?? v.committed_at ?? v.created_at)}
                  </Mono>
                </TableCell>
                <TableCell className="max-w-96">
                  {v.user_desc ? <div className="text-[13px]">{v.user_desc}</div> : null}
                  {v.audit_reason ? (
                    <div className="mt-0.5 text-[12px] break-words text-bad">{v.audit_reason}</div>
                  ) : null}
                  {shots.length > 0 ? (
                    // 截图只有 media_id，本服务没有代下载素材的能力，
                    // 给出 id 至少能让人拿去微信后台查。
                    <div className="mt-0.5 text-[12px] text-faint">
                      驳回截图 media_id：<Mono>{shots.join(' ')}</Mono>
                    </div>
                  ) : null}
                  {v.note ? <div className="mt-0.5 text-[12px] text-faint">{v.note}</div> : null}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <Pagination
        total={page.total}
        limit={page.limit}
        offset={page.offset}
        onChange={onOffsetChange}
      />
    </Card>
  )
}
