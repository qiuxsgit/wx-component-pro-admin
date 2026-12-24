import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatTime } from '@/lib/format'
import { useConfirmMCPApproval, useMCPApproval } from '@/lib/queries'

const fields: Record<string, string> = {
  id: '目标编号', tenant_id: '工作空间编号', owner_account_id: '所有者账号', reason: '操作原因', status: '状态',
  name: '名称', version: '版本', expected_version: '当前版本', points: '调整点数', release: '释放冻结', usage: '用量',
  key: '设置项', value: '设置值', remark: '备注', config_value: '当前值', current_content: '当前正文',
  requested_content: '恢复后正文', provider: '提供商', model: '模型', updated_at: '更新时间',
  reference_price_per_million_cny: '参考价格（元 / 百万 Token）', max_output_tokens: '输出 Token 上限',
  output_characters: '输出字符数', previous_tenant_id: '原工作空间编号', target_tenant: '目标工作空间',
  browser: '浏览器', internal: '内网', available: '可用点数', frozen: '冻结点数', charged: '实扣点数',
}

function Parameters({ values }: { values: Record<string, unknown> }) {
  return <dl className="grid grid-cols-[12rem_1fr] gap-x-3 gap-y-1 text-sm">
    {Object.entries(values).map(([key, value]) => <div className="contents" key={key}>
      <dt className="text-muted">{fields[key] ?? key}</dt>
      <dd className="break-all whitespace-pre-wrap"><Mono>{value === null ? '无' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value) || '（清空）'}</Mono></dd>
    </div>)}
  </dl>
}

export function MCPApprovalDialog({ initialID, onClose }: { initialID: string; onClose: () => void }) {
  const [id, setID] = useState(initialID)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File>()
  const query = useMCPApproval(id)
  const confirm = useConfirmMCPApproval()
  const approval = query.data?.approval
  const storage = approval?.tool === 'test_file_storage'
  const probe = approval?.tool === 'test_ai_agent'
  const pending = confirm.isPending

  return <Dialog open onOpenChange={(value) => { if (!value && !pending) onClose() }}>
    <DialogContent closeDisabled={pending}>
      <DialogHeader>
        <DialogTitle>{confirm.isSuccess ? '操作已完成' : approval?.label ?? '查看 MCP 确认请求'}</DialogTitle>
        <DialogDescription>{confirm.isSuccess ? '该请求已使用，不能重复执行。' : '仅签发人可以确认。请核对目标、原因和影响，关闭窗口不会执行操作。'}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {!approval && <div className="space-y-2">
          <Label htmlFor="approval-id">确认请求编号</Label>
          <Input id="approval-id" value={id} onChange={(e) => setID(e.target.value.trim())} />
          {id && !/^[a-f0-9]{32}$/.test(id) && <p className="text-sm text-bad">请输入完整的 32 位请求编号。</p>}
          {query.isFetching && <p>正在核验请求…</p>}
          {query.isError && <ErrorBanner error={query.error} />}
        </div>}
        {confirm.isSuccess && confirm.data && <Parameters values={confirm.data} />}
        {!confirm.isSuccess && approval && query.data && <>
          <p className="text-sm text-warn">{approval.impact}</p>
          <p className="text-xs text-muted">令牌 <Mono>{approval.token_id}</Mono> · <Mono>{approval.tool}</Mono> · 有效期至 <Mono>{formatTime(approval.expires_at)}</Mono></p>
          <section className="space-y-2 rounded-md border border-border p-3">
            <h3 className="text-sm font-medium">当前状态</h3>
            <Parameters values={query.data.current} />
          </section>
          <section className="space-y-2 rounded-md border border-border p-3">
            <h3 className="text-sm font-medium">申请执行的操作</h3>
            <Parameters values={approval.params} />
          </section>
          {probe && <div className="space-y-2">
            <Label htmlFor="probe-input">测试文本（最多 512 字）</Label>
            <Input id="probe-input" value={text} maxLength={512} onChange={(e) => setText(e.target.value)} />
            <p className="text-xs text-muted">单价仅供参考，实际费用取决于用量、时段和计费档位。请勿输入敏感数据。</p>
          </div>}
          {storage && <div className="space-y-2">
            <Label htmlFor="storage-test">测试图片（PNG 或 JPEG，最大 512 KB）</Label>
            <Input id="storage-test" type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0])} />
            {file && file.size > 512 * 1024 && <p className="text-sm text-bad">测试图片超过 512 KB。</p>}
          </div>}
          {confirm.isError && <ErrorBanner title="操作未确认成功，请核实后重新发起" error={confirm.error} />}
        </>}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={onClose}>关闭</Button>
        {query.data && approval && !confirm.isSuccess && !confirm.isError && <Button variant="danger"
          disabled={pending || query.isFetching || (probe && !text.trim()) || (storage && (!file || file.size > 512 * 1024))}
          onClick={() => confirm.mutate({ id: approval.id, revision: query.data.revision, text: probe ? text : undefined, file: storage ? file : undefined })}>
          {pending ? '执行中…' : probe ? '确认费用并测试' : '确认执行'}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
