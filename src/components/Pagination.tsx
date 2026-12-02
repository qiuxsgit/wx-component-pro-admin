import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

/** 偏移分页。总数由服务端 CountByFilter 给，所以能算出页码而不必"下一页试试看"。 */
export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}) {
  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-[13px] text-muted">
      <span>
        共 {total} 条 · 第 {page} / {pages} 页
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={offset <= 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft />
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          下一页
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
