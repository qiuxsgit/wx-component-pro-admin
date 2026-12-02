import { Link, useParams } from 'react-router-dom'

import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { EndpointEditor } from './EndpointEditor'

/**
 * 「事件下推」页。
 *
 * [重要] **无条件渲染，不跟 `account_type === 2` 走**（设计 §10）：现有三个页签是
 * 小程序专属，而下推对公众号与小程序都适用 —— 公众号私信正是主要场景。
 *
 * 「最近投递」刻意**链去回调流水**而不做新接口：那个页面已有过滤、详情、回放三件套，
 * 复制一份只会分叉。
 */
export function AccountDispatchPage() {
  const { appid = '' } = useParams()

  return (
    <div className="space-y-4">
      <PageHeader
        title="事件下推"
        description={
          <>
            微信直推来的授权方消息与事件（私信、关注/取关、菜单点击……）经验签解密落库后，
            <strong>同步转发</strong>给这个账号自己的下游服务，并把下游的回复加密交回微信。
            服务商侧只做通道 —— 消息内容与回复策略全归下游。
          </>
        }
      />

      <EndpointEditor appid={appid} />

      <Card>
        <CardHeader>
          <CardTitle>最近投递</CardTitle>
          <CardDescription>
            每次下推的结果都写在回调流水里：成功、失败（含下游返回的原文前 512 字符）、
            或跳过（未配地址 / 已停用）。补投也在那边 —— 业务消息没有授权码那种 10 分钟时效，
            回放随时可用。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* 用 Link 而不是 <a href>：后者会整页重载，把 SPA 的会话缓存全丢掉。 */}
          <Button variant="outline" size="sm" asChild>
            <Link to={`/platform/callback-events?appid=${encodeURIComponent(appid)}`}>
              查看 <Mono>{appid}</Mono> 的回调流水
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
