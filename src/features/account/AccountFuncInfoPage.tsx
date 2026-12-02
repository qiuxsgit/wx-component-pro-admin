import { useParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { funcIdName } from '@/lib/funcids'
import { useAuthorizerFuncInfo } from '@/lib/queries'

export function AccountFuncInfoPage() {
  const { appid = '' } = useParams()
  const { data, isPending, isError, error, refetch } = useAuthorizerFuncInfo(appid)

  if (isPending) return <Skeleton className="h-48 w-full" />
  if (isError) return <ErrorBanner title="权限集加载失败" error={error} onRetry={() => void refetch()} />

  if (data.func_ids.length === 0) {
    return (
      <EmptyState
        title="未记录权限集"
        hint={
          <>
            权限集来自授权事件里的 <Mono>func_info</Mono>。授权落库时账号信息那一步失败的账号只有令牌，没有这份数据；
            商户下次在微信侧变更授权（<Mono>updateauthorized</Mono>）时会补齐。
          </>
        }
      />
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>已授权权限集（{data.func_ids.length} 项）</CardTitle>
        <CardDescription>
          以 ID 为准，名称仅为对照。微信会增补权限集，未收录的 ID 显示为 —— 拿 ID 去查
          「第三方平台权限集说明」即可，此处不猜名字。
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">ID</TableHead>
              <TableHead>名称（对照）</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...data.func_ids]
              .sort((a, b) => a - b)
              .map((id) => {
                const name = funcIdName(id)
                return (
                  <TableRow key={id}>
                    <TableCell>
                      <Mono>{id}</Mono>
                    </TableCell>
                    <TableCell className={name ? '' : 'text-faint'}>{name ?? '—'}</TableCell>
                  </TableRow>
                )
              })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
