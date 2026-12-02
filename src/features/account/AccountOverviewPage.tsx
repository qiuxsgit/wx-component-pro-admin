import { RotateCw } from 'lucide-react'
import { useParams } from 'react-router-dom'

import { CopyButton } from '@/components/CopyButton'
import { DescItem, DescList } from '@/components/DescList'
import { ErrorBanner } from '@/components/ErrorBanner'
import { InlineConfirm } from '@/components/InlineConfirm'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ACCOUNT_TYPE_MP, serviceTypeLabel, verifyTypeLabel } from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { useAuthorizer, useRefreshAuthorizerToken } from '@/lib/queries'

/**
 * 强制刷新该授权方的令牌。
 *
 * 与服务商令牌那颗按钮同一用途：缓存里的 authorizer_access_token 被微信判定失效
 * 时，40001 自愈只在本服务真去调了微信并被拒之后才触发，坏值可以一直待到过期。
 *
 * 它**只动 access_token**，服务端在 SQL 层面就碰不到 refresh_token ——
 * 后者不可再生，误清就要商户重新授权一遍。
 */
function RefreshTokenCard({ appid, authorized }: { appid: string; authorized: boolean }) {
  const refresh = useRefreshAuthorizerToken(appid)

  return (
    <Card>
      <CardHeader>
        <CardTitle>令牌</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-[13px] leading-relaxed text-muted">
          本服务代该账号调微信用的 <Mono>authorizer_access_token</Mono>，约 2 小时轮换一次，
          正常无需干预。只有在确认它已被微信判定失效（代调用持续报 <Mono>40001</Mono>）
          时才需要手动作废重取。<strong>不会</strong>动 <Mono>refresh_token</Mono>。
        </p>
        <InlineConfirm
          icon={<RotateCw className={refresh.isPending ? 'animate-spin' : undefined} />}
          label="强制刷新令牌"
          confirmLabel="确认刷新"
          successText="已重新签发"
          state={refresh}
          onReset={() => refresh.reset()}
          onConfirm={(done) => refresh.mutate(undefined, { onSettled: done })}
          warning={
            authorized
              ? '会先清掉当前令牌再向微信重取。取号要用到服务商令牌，若那一侧也不可用会一起失败。'
              : '该账号授权已失效，重取必定失败 —— 只能由商户重新走一次授权。'
          }
        />
      </CardContent>
    </Card>
  )
}

export function AccountOverviewPage() {
  const { appid = '' } = useParams()
  const { data, isPending, isError, error, refetch } = useAuthorizer(appid)

  if (isPending) return <Skeleton className="h-64 w-full" />
  // 详情失败在 AccountLayout 已经拦过一次（同一个 query），这里只是兜底。
  if (isError) return <ErrorBanner error={error} onRetry={() => void refetch()} />

  const isOfficialAccount = data.account_type === ACCOUNT_TYPE_MP

  return (
    <div className="space-y-4">
      {data.auth_status !== 1 ? (
        <Alert tone="bad">
          <AlertTitle>授权已失效</AlertTitle>
          本服务持有的 <Mono>refresh_token</Mono> 已不可用，代调用会全部失败。
          微信不提供找回接口 —— <strong>只能由商户重新走一次授权</strong>。
          取消授权时间：{formatTime(data.unauthorized_at)}。
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>账号信息</CardTitle>
        </CardHeader>
        <CardContent>
          <DescList>
            <DescItem label="AppID">
              <span className="inline-flex items-center gap-1">
                <Mono>{data.appid}</Mono>
                <CopyButton value={data.appid} label="" />
              </span>
            </DescItem>
            <DescItem label="原始 ID">
              {data.user_name ? <Mono>{data.user_name}</Mono> : '—'}
            </DescItem>
            <DescItem label="微信号">{data.alias || '—'}</DescItem>
            <DescItem label="主体名称">{data.principal_name || '—'}</DescItem>
            <DescItem label="服务类型">
              {isOfficialAccount ? serviceTypeLabel(data.service_type) : '—'}
            </DescItem>
            <DescItem label="认证类型">{verifyTypeLabel(data.verify_type)}</DescItem>
            <DescItem label="授权时间">
              <Mono>{formatTime(data.authorized_at)}</Mono>
            </DescItem>
            <DescItem label="取消授权时间">
              <Mono>{formatTime(data.unauthorized_at)}</Mono>
            </DescItem>
            <DescItem label="记录创建">
              <Mono>{formatTime(data.created_at)}</Mono>
            </DescItem>
            <DescItem label="记录更新">
              <Mono>{formatTime(data.updated_at)}</Mono>
            </DescItem>
          </DescList>
        </CardContent>
      </Card>

      <RefreshTokenCard appid={data.appid} authorized={data.auth_status === 1} />

      <p className="text-[13px] leading-relaxed text-faint">
        本页数据是微信 <Mono>api_get_authorizer_info</Mono> 的本地镜像，
        随授权事件（<Mono>authorized</Mono> / <Mono>updateauthorized</Mono>）更新。
        {isOfficialAccount
          ? ' 公众号在本工作台只有概览与权限集两页——代公众号运营（菜单、素材、模板消息）不在本服务范围内。'
          : ' 代小程序开发（版本与发布、审核记录、域名与隐私）尚未上线。'}
      </p>
    </div>
  )
}
