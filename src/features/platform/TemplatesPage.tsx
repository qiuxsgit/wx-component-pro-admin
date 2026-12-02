import { Plus, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { templateTypeLabel } from '@/lib/enums'
import { formatUnixTime } from '@/lib/format'
import { useAddTemplate, useCodeTemplates, useDeleteTemplate, useDrafts } from '@/lib/queries'

export function TemplatesPage() {
  const drafts = useDrafts()
  const templates = useCodeTemplates()
  const add = useAddTemplate()
  const del = useDeleteTemplate()
  const [confirming, setConfirming] = useState<string | null>(null)
  // 加入模板库要选类型，且选完不可改（微信没有改类型的接口，只能删了重加），
  // 所以按删除那样就地展开两个选项，而不是给个默认值一键提交。
  const [choosing, setChoosing] = useState<string | null>(null)

  return (
    <div className="space-y-5">
      <PageHeader
        title="代码模板库"
        description={
          <>
            代码模板库是<strong>服务商级</strong>能力（用 <Mono>component_access_token</Mono>），
            不属于任何单个账号，所以它在平台区。账号的「版本与发布」页只是去引用这里的模板。
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void drafts.refetch()
              void templates.refetch()
            }}
            disabled={drafts.isFetching || templates.isFetching}
          >
            <RotateCw className={drafts.isFetching || templates.isFetching ? 'animate-spin' : undefined} />
            刷新
          </Button>
        }
      />

      {add.isError ? <ErrorBanner title="加入模板库失败" error={add.error} /> : null}
      {del.isError ? <ErrorBanner title="删除模板失败" error={del.error} /> : null}

      <section>
        <Card>
          <CardHeader>
            <CardTitle>草稿箱</CardTitle>
            <CardDescription>
              开发者在微信开发者工具里上传的草稿。加入模板库后才能用于代小程序上传代码。
              加入时要选类型：<strong>普通模板</strong>加入即可用；<strong>标准模板</strong>
              库容量更大，但要等微信审核通过后才能用。类型选定后改不了，只能删掉重加。
            </CardDescription>
          </CardHeader>
        </Card>
        <div className="mt-3">
          {drafts.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : drafts.isError ? (
            <ErrorBanner title="草稿箱加载失败" error={drafts.error} onRetry={() => void drafts.refetch()} />
          ) : drafts.data.length === 0 ? (
            <EmptyState
              title="草稿箱是空的"
              hint="开发者用微信开发者工具把小程序代码上传为草稿后，会出现在这里。"
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>草稿 ID</TableHead>
                    <TableHead>版本号</TableHead>
                    <TableHead>说明</TableHead>
                    <TableHead>开发者</TableHead>
                    <TableHead>上传时间</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {drafts.data.map((d) => (
                    <TableRow key={d.draft_id}>
                      <TableCell>
                        <Mono>{d.draft_id}</Mono>
                      </TableCell>
                      <TableCell>
                        <Mono>{d.user_version || '—'}</Mono>
                      </TableCell>
                      <TableCell className="text-[13px]">{d.user_desc || '—'}</TableCell>
                      <TableCell className="text-[13px] text-muted">{d.developer || '—'}</TableCell>
                      <TableCell>
                        <Mono className="text-muted">{formatUnixTime(d.create_time)}</Mono>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {choosing === d.draft_id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[12px] text-muted">加入为</span>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={add.isPending}
                              onClick={() =>
                                add.mutate(
                                  { draft_id: d.draft_id, template_type: 0 },
                                  { onSettled: () => setChoosing(null) },
                                )
                              }
                            >
                              普通模板
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={add.isPending}
                              onClick={() =>
                                add.mutate(
                                  { draft_id: d.draft_id, template_type: 1 },
                                  { onSettled: () => setChoosing(null) },
                                )
                              }
                            >
                              标准模板
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setChoosing(null)}>
                              取消
                            </Button>
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={add.isPending}
                            onClick={() => setChoosing(d.draft_id)}
                          >
                            <Plus />
                            加入模板库
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle>模板库</CardTitle>
            <CardDescription>
              微信对模板库容量有上限（普通模板约 50 个），满了要先删旧的。
            </CardDescription>
          </CardHeader>
        </Card>
        <div className="mt-3">
          {templates.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : templates.isError ? (
            <ErrorBanner
              title="模板库加载失败"
              error={templates.error}
              onRetry={() => void templates.refetch()}
            />
          ) : templates.data.length === 0 ? (
            <EmptyState title="模板库是空的" hint="从上面的草稿箱选一条加入。" />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>模板 ID</TableHead>
                    <TableHead>版本号</TableHead>
                    <TableHead>说明</TableHead>
                    <TableHead>类型</TableHead>
                    <TableHead>加入时间</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.data.map((t) => (
                    <TableRow key={t.template_id}>
                      <TableCell>
                        <Mono>{t.template_id}</Mono>
                      </TableCell>
                      <TableCell>
                        <Mono>{t.user_version || '—'}</Mono>
                      </TableCell>
                      <TableCell className="text-[13px]">{t.user_desc || '—'}</TableCell>
                      <TableCell>
                        <Badge tone="neutral">{templateTypeLabel(t.template_type)}</Badge>
                      </TableCell>
                      <TableCell>
                        <Mono className="text-muted">{formatUnixTime(t.create_time)}</Mono>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {confirming === t.template_id ? (
                          // 删除不可撤销，就地二次确认而不是弹窗——一次点击的代价太低。
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[12px] text-bad">确认删除？</span>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={del.isPending}
                              onClick={() =>
                                del.mutate(t.template_id, { onSettled: () => setConfirming(null) })
                              }
                            >
                              删除
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                              取消
                            </Button>
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirming(t.template_id)}
                          >
                            <Trash2 />
                            删除
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      </section>

      {/* 类型是这次操作里唯一不可逆的选择，回执带上它，选错了当场就能看出来。 */}
      {add.isSuccess ? (
        <Alert tone="ok">草稿已加入模板库（{templateTypeLabel(add.variables.template_type)}）。</Alert>
      ) : null}
      {del.isSuccess ? <Alert tone="ok">模板已删除。</Alert> : null}
    </div>
  )
}
