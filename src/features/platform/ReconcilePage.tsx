import { ScanSearch } from 'lucide-react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useReconcile } from '@/lib/queries'
import type { ReconcileBackfill, ReconcileGroup } from '@/lib/types'

/**
 * 一组对账结果。
 *
 * [重要] 三组的语义**互不相同，其中两组相反**（设计 §10）：
 * need_reauth 必须让商户重新授权且补不回；missing_profile 凭据完好、不用商户做任何事。
 * 所以它们各自独立成块，绝不合并成一个"异常列表"。
 * label 用服务端给的文案原样显示 —— 与 admin-cli sync-authorizers 保持一字不差。
 */
function Group({
  group,
  tone,
  meaning,
  action,
  emptyText,
}: {
  group: ReconcileGroup
  tone: 'ok' | 'warn' | 'bad' | 'idle'
  meaning: string
  action: string
  emptyText: string
}) {
  return (
    <Alert tone={group.items.length === 0 ? 'idle' : tone}>
      <AlertTitle>
        [{group.label}] {group.items.length === 0 ? emptyText : `${group.items.length} 个`}
      </AlertTitle>
      <p>{meaning}</p>
      <p className="mt-0.5 font-medium">{action}</p>
      {group.items.length > 0 ? (
        <ul className="mt-2 space-y-0.5">
          {group.items.map((id) => (
            <li key={id}>
              <Mono>{id}</Mono>
            </li>
          ))}
        </ul>
      ) : null}
    </Alert>
  )
}

/**
 * 补齐结果。
 *
 * [重要] 失败逐条带原因，且用常驻块承载——失败信息不用 toast（设计 §12）。
 * 这也是使用者唯一能看到失败原因的地方：服务端日志里有，但用对账页的人未必登得上机器。
 */
function BackfillPanel({ backfill }: { backfill: ReconcileBackfill }) {
  if (!backfill.performed) return null

  const { refreshed, failed, skipped } = backfill
  const tone = failed.length > 0 ? 'warn' : refreshed.length > 0 ? 'ok' : 'idle'

  return (
    <Alert tone={tone}>
      <AlertTitle>
        [账号信息补齐] 已刷新 {refreshed.length} 个
        {failed.length > 0 ? ` · 失败 ${failed.length} 个` : ''}
        {skipped.length > 0 ? ` · 跳过 ${skipped.length} 个` : ''}
      </AlertTitle>
      <p>
        两侧都有的账号已从微信拉成最新：昵称、头像、主体、认证类型、
        <strong>权限集</strong>与原文快照。
      </p>

      {failed.length > 0 ? (
        <div className="mt-2">
          <div className="font-medium">以下账号这次没刷成，可稍后重试：</div>
          <ul className="mt-1 space-y-1">
            {failed.map((f) => (
              <li key={f.appid}>
                <Mono>{f.appid}</Mono>
                <span className="ml-2 text-muted">{f.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {skipped.length > 0 ? (
        <p className="mt-2 text-muted">
          跳过的是微信侧查不到的账号（与「建议核实」同一批）—— 拉必失败，不浪费调用。
        </p>
      ) : null}
    </Alert>
  )
}

export function ReconcilePage() {
  const run = useReconcile()

  return (
    <div>
      <PageHeader
        title="对账"
        description={
          <>
            拉微信侧的授权方全量列表与本地库比对，<strong>并把两侧都有的账号拉成最新</strong>。
            <strong>「本地有没有」以 refresh_token 是否存在为判据</strong>，
            不是以账号信息行为判据 —— 账号信息可再生、凭据不可再生，
            用账号信息当判据会把有凭据只是缺信息的商户误报成需要重新授权。
          </>
        }
        actions={
          <Button size="sm" onClick={() => run.mutate()} disabled={run.isPending}>
            <ScanSearch className={run.isPending ? 'animate-pulse' : undefined} />
            {run.isPending ? '对账中…' : '对账并补齐'}
          </Button>
        }
      />

      {run.isError ? <ErrorBanner title="对账失败" error={run.error} /> : null}

      {!run.isSuccess && !run.isPending && !run.isError ? (
        <Card>
          <CardContent className="pt-4 text-[13px] leading-relaxed text-muted">
            <p>
              这个动作会向微信分页拉取全部已授权 appid，再逐个拉一次账号详情，
              账号多时耗时较长，所以不自动执行。
            </p>
            <p className="mt-2">
              <strong>它会写库</strong>：两侧都有的账号，昵称 / 头像 / 主体 / 认证类型 /
              权限集 / 原文快照都会被覆盖成微信侧的最新值。商户改了名或调了授权范围而
              回调恰好丢了，靠这个能追平。
            </p>
            <p className="mt-2">
              但它<strong>补不回凭据</strong>：<Mono>api_get_authorizer_list</Mono>{' '}
              只返回 appid 不返回 <Mono>refresh_token</Mono>，
              「微信侧有、本地没有凭据」的账号只能让商户重新授权。
            </p>
          </CardContent>
        </Card>
      ) : null}

      {run.isSuccess ? (
        <div className="space-y-3">
          <Card>
            <CardContent className="grid gap-3 pt-4 sm:grid-cols-4">
              {[
                { label: '微信侧账号', value: run.data.wx_total },
                { label: '本地持有凭据', value: run.data.local_credential_total },
                { label: '本地有账号信息', value: run.data.local_profile_total },
                { label: '两侧都有', value: run.data.both },
              ].map((s) => (
                <div key={s.label}>
                  <div className="text-xs text-faint">{s.label}</div>
                  <Mono className="text-[18px] text-fg">{s.value}</Mono>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* 微信侧 0 个几乎一定是拉取出了问题，而不是真的没有账号。
              不点破的话，下面那组"建议核实"会把全部本地账号列出来吓人一跳。 */}
          {run.data.wx_total === 0 ? (
            <Alert tone="warn">
              <AlertTitle>微信侧返回 0 个授权方</AlertTitle>
              这通常不是"真的没有"，而是服务商 appid 配错了或接口异常。
              下面的结论在这种情况下不可信。
            </Alert>
          ) : null}

          <Group
            group={run.data.need_reauth}
            tone="bad"
            meaning="微信侧有这些账号，但本地没有它们的 refresh_token。"
            action="必须让商户重新授权 —— 微信不提供查 refresh_token 的接口，本页补不回。"
            emptyText="无缺失"
          />
          <Group
            group={run.data.verify}
            tone="warn"
            meaning="本地有 refresh_token，但微信侧查不到这个账号。"
            action="可能已取消授权而取消事件丢失，建议核实。"
            emptyText="无异常"
          />
          <Group
            group={run.data.missing_profile}
            tone="idle"
            meaning="本次对账开始前，这些账号本地有 refresh_token 但还没有账号信息。"
            action="凭据完好，无需商户做任何事；下面的补齐结果里若已刷新，它们现在已经有了。"
            emptyText="无缺失"
          />

          <BackfillPanel backfill={run.data.backfill} />
        </div>
      ) : null}
    </div>
  )
}
