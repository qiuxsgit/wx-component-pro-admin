import { ArrowLeft } from 'lucide-react'
import { lazy, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { DescItem, DescList } from '@/components/DescList'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ACCOUNT_TYPE_MINI, accountTypeLabel, authStatusView } from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { usePlatformTenant, useSetDeveloperMode } from '@/lib/queries'
import type { PlatformTenantDetail } from '@/lib/types'

import { PhoneDisplay, PhoneDisplayScope } from './PhoneDisplay'
import { useResetPhoneDisplay } from './phoneDisplayContext'
import { TenantAICredits } from './TenantAICredits'
import { TenantStatusDialog } from './TenantStatusDialog'

const TenantMaterials = lazy(() => import('./TenantMaterials').then(({ TenantMaterials }) => ({ default: TenantMaterials })))

const roleNames: Record<string, string> = {
  owner: '所有者',
  admin: '管理员',
  user: '普通成员',
}

const permissionNames: Record<string, string> = {
  'tenant.update': '修改租户资料',
  'member.manage': '邀请或移除普通成员、撤回邀请',
  'member.assign': '为成员分配微信账号',
  'authorizer.authorize': '添加或重新授权微信账号',
  'mp.registration.manage': '注册小程序',
  'authorizer.unbind': '移除微信账号',
  'access_key.manage': '管理工作空间访问密钥',
  'oplog.view': '查看操作日志',
  'mp.filing.manage': '办理小程序认证与备案',
  'mp.material.view': '查看和复用认证与备案资料',
  'mp.material.delete': '删除认证与备案资料',
  'oa.profile.manage': '管理公众号基本信息',
  'mp.profile.manage': '管理小程序基本信息',
  'mp.code.commit': '提交模板代码',
  'mp.category.manage': '管理服务类目和资质',
  'mp.audit': '管理版本审核',
  'mp.release': '发布与回退版本',
  'mp.domain': '修改服务器域名',
  'mp.privacy': '修改隐私设置',
  'dispatch.manage': '设置事件转发',
  'token.refresh': '刷新微信账号令牌',
}

function DeveloperModeDialog({ tenant }: { tenant: PlatformTenantDetail }) {
  const [open, setOpen] = useState(false)
  const update = useSetDeveloperMode(tenant.tenant_id)
  const action = tenant.developer_mode ? '关闭' : '开启'
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (update.isPending) return
      update.reset()
      setOpen(next)
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">{action}开发者模式</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md" closeDisabled={update.isPending}>
        <DialogHeader>
          <DialogTitle>{action}开发者模式</DialogTitle>
          <DialogDescription>
            {tenant.developer_mode
              ? '关闭后，成员只能使用已有模板提交体验版。'
              : '仅建议为自用工作空间开启。有提交权限的成员可查看可用项目关联的开发草稿，将其加入模板库并提交体验版。'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm">{tenant.name}</p>
          {update.isError ? <ErrorBanner title={action + '开发者模式失败'} error={update.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => setOpen(false)}>取消</Button>
          <Button size="sm" disabled={update.isPending}
            onClick={() => update.mutate(!tenant.developer_mode, { onSuccess: () => setOpen(false) })}>
            {update.isPending ? '保存中…' : '确认' + action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TenantDetails({ tenant, search, materials }: { tenant: PlatformTenantDetail; search: string; materials: boolean }) {
  const [tab, setTab] = useState('authorizers')
  const navigate = useNavigate()
  const base = '/customers/tenants/' + encodeURIComponent(tenant.tenant_id)
  const resetPhones = useResetPhoneDisplay()

  function changeTab(next: string) {
    resetPhones()
    if (next === 'filing-materials') navigate({ pathname: base + '/filing-materials', search })
    else {
      setTab(next)
      if (materials) navigate({ pathname: base, search })
    }
  }

  return (
    <>
      <PageHeader
        title={tenant.name}
        description={<StatusPill tone={tenant.status === 1 ? 'ok' : 'idle'} label={tenant.status === 1 ? '正常' : '已停用'} />}
        actions={
          <>
            {tenant.status === 1 && (
              <Button asChild size="sm">
                <Link to={{ pathname: base + '/mini-program-registration', search }}>注册小程序</Link>
              </Button>
            )}
            <DeveloperModeDialog tenant={tenant} />
            <TenantStatusDialog id={tenant.tenant_id} name={tenant.name} status={tenant.status} />
          </>
        }
      />
      <Card className="mb-4 p-4">
        <DescList className="lg:grid-cols-3">
          <DescItem label="所有者手机号">
            <PhoneDisplay accountId={tenant.owner_account_id} maskedPhone={tenant.owner_phone} />
          </DescItem>
          <DescItem label="创建方式">{tenant.creator_account_id === null ? '平台代建' : '自助创建'}</DescItem>
          <DescItem label="创建时间"><Mono>{formatTime(tenant.created_at)}</Mono></DescItem>
        </DescList>
      </Card>
      <Card>
        <Tabs value={materials ? 'filing-materials' : tab} onValueChange={changeTab}>
          <TabsList aria-label="工作空间详情" className="px-2">
            <TabsTrigger value="authorizers">微信账号</TabsTrigger>
            <TabsTrigger value="filing-materials">认证与备案资料库</TabsTrigger>
            <TabsTrigger value="members">成员</TabsTrigger>
            <TabsTrigger value="permissions">角色权限</TabsTrigger>
            <TabsTrigger value="ai-credits">AI 额度</TabsTrigger>
          </TabsList>
          <TabsContent value="filing-materials" className="p-4">
            <TenantMaterials tid={tenant.tenant_id} accounts={tenant.authorizers} />
          </TabsContent>
          <TabsContent value="authorizers" className="pt-0">
            {tenant.authorizers.length === 0 ? (
              <div className="p-3"><EmptyState title="暂无微信账号" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>序号</TableHead>
                    <TableHead>微信账号</TableHead>
                    <TableHead>AppID</TableHead>
                    <TableHead>类型</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenant.authorizers.map((authorizer, index) => {
                    const status = authStatusView(authorizer.auth_status)
                    const link = {
                      pathname: `/customers/tenants/${encodeURIComponent(tenant.tenant_id)}/authorizers/${encodeURIComponent(authorizer.appid)}`,
                      search,
                    }
                    return (
                      <TableRow key={authorizer.appid}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell><Link className="font-medium hover:underline" to={link}>{authorizer.nick_name || '未命名账号'}</Link></TableCell>
                        <TableCell><Mono>{authorizer.appid}</Mono></TableCell>
                        <TableCell className="whitespace-nowrap">{accountTypeLabel(authorizer.account_type)}</TableCell>
                        <TableCell className="whitespace-nowrap"><StatusPill {...status} /></TableCell>
                        <TableCell className="space-x-3">
                          <Link className="text-accent hover:underline" to={link}>查看账号</Link>
                          {authorizer.account_type === ACCOUNT_TYPE_MINI &&
                            <Link className="text-accent hover:underline" to={{ pathname: link.pathname + '/filing', search }}>认证与备案</Link>}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </TabsContent>
          <TabsContent value="members" className="pt-0">
            {tenant.members.length === 0 ? (
              <div className="p-3"><EmptyState title="暂无成员" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>手机号</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>加入时间</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenant.members.map((member) => (
                    <TableRow key={member.account_id}>
                      <TableCell><PhoneDisplay accountId={member.account_id} maskedPhone={member.phone} /></TableCell>
                      <TableCell className="whitespace-nowrap">{roleNames[member.role] ?? member.role}</TableCell>
                      <TableCell className="whitespace-nowrap"><Mono>{formatTime(member.created_at)}</Mono></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
          <TabsContent value="ai-credits" className="pt-0"><TenantAICredits tenantId={tenant.tenant_id} /></TabsContent>
          <TabsContent value="permissions" className="grid gap-4 p-4 sm:grid-cols-2">
            {(['admin', 'user'] as const).map((role) => {
              const permissions = tenant.role_permissions[role]
              return (
                <section key={role} className="rounded-md border border-border p-3">
                  <h2 className="mb-2 text-sm font-semibold text-fg">{roleNames[role]}</h2>
                  {permissions.length > 0 ? (
                    <ul className="space-y-1 text-[13px] text-muted">
                      {permissions.map((permission) => (
                        <li key={permission}>{permissionNames[permission] ?? permission}</li>
                      ))}
                    </ul>
                  ) : <p className="text-[13px] text-muted">暂无权限</p>}
                </section>
              )
            })}
          </TabsContent>
        </Tabs>
      </Card>
    </>
  )
}

export function TenantDetailPage({ materials = false }: { materials?: boolean }) {
  const { tid = '' } = useParams()
  const { search } = useLocation()
  const query = usePlatformTenant(tid)

  return (
    <div>
      <Button asChild variant="link" size="sm" className="mb-2 px-0">
        <Link to={{ pathname: '/customers/tenants', search }}>
          <ArrowLeft />返回工作空间
        </Link>
      </Button>
      {query.isPending ? <Skeleton className="h-24" /> : null}
      {query.isError ? (
        <ErrorBanner title="加载工作空间详情失败" error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
      {query.data ? (
        <PhoneDisplayScope key={tid + search}>
          <TenantDetails tenant={query.data} search={search} materials={materials} />
        </PhoneDisplayScope>
      ) : null}
    </div>
  )
}
