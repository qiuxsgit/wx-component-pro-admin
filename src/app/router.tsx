import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useOutletContext } from 'react-router-dom'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import { AccountAuditsPage } from '@/features/account/AccountAuditsPage'
import { AccountDispatchPage } from '@/features/account/AccountDispatchPage'
import { AccountFuncInfoPage } from '@/features/account/AccountFuncInfoPage'
import { WorkspaceAccountLayout } from '@/features/account/AccountLayout'
import { AccountProfilePage } from '@/features/account/AccountProfilePage'
import { AccountOverviewPage } from '@/features/account/AccountOverviewPage'
import { AccountSettingsPage } from '@/features/account/AccountSettingsPage'
import { AccountVersionsPage } from '@/features/account/AccountVersionsPage'
import { NotificationsPage } from '@/features/account/NotificationsPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { CustomerAccountsPage } from '@/features/customers/CustomerAccountsPage'
import { TenantDetailPage } from '@/features/customers/TenantDetailPage'
import { TenantsPage } from '@/features/customers/TenantsPage'
import { CallbackEventsPage } from '@/features/platform/CallbackEventsPage'
import { DashboardPage } from '@/features/platform/DashboardPage'
import { PlatformAdminUsersPage } from '@/features/platform/PlatformAdminUsersPage'
import { ReconcilePage } from '@/features/platform/ReconcilePage'
import { SmsProvidersPage } from '@/features/platform/SmsProvidersPage'
import { TokenAuditPage } from '@/features/platform/TokenAuditPage'
import { SetupWizard } from '@/features/setup/SetupWizard'
import { usePublicSite } from '@/lib/queries'
import { useTheme, type Theme } from '@/lib/theme'
import type { AuthIdentity } from '@/lib/types'

import { AppShell } from './AppShell'
import { RequireAnonymous, RequireSession, RequireUninitialized } from './gates'
import { SessionBridge } from './SessionBridge'

const MiniProgramRegistrationPage = lazy(() => import('@/features/customers/MiniProgramRegistrationPage')
  .then(({ MiniProgramRegistrationPage }) => ({ default: MiniProgramRegistrationPage })))
const AccountFilingPage = lazy(() => import('@/features/account/AccountFilingPage')
  .then(({ AccountFilingPage }) => ({ default: AccountFilingPage })))
const AICreditSettingsPage = lazy(() => import('@/features/platform/AICreditSettingsPage')
  .then(({ AICreditSettingsPage }) => ({ default: AICreditSettingsPage })))
const MCPTokenPage = lazy(() => import('@/features/platform/MCPTokenPage')
  .then(({ MCPTokenPage }) => ({ default: MCPTokenPage })))
const AIModelAccessPage = lazy(() => import('@/features/platform/AIModelAccessPage')
  .then(({ AIModelAccessPage }) => ({ default: AIModelAccessPage })))
const AIUsageRecordsPage = lazy(() => import('@/features/platform/AIUsageRecordsPage')
  .then(({ AIUsageRecordsPage }) => ({ default: AIUsageRecordsPage })))
const AICostAnalysisPage = lazy(() => import('@/features/platform/AICostAnalysisPage')
  .then(({ AICostAnalysisPage }) => ({ default: AICostAnalysisPage })))
const AIModelPricesPage = lazy(() => import('@/features/platform/AIModelPricesPage')
  .then(({ AIModelPricesPage }) => ({ default: AIModelPricesPage })))
const AIProvidersPage = lazy(() => import('@/features/platform/AIProvidersPage')
  .then(({ AIProvidersPage }) => ({ default: AIProvidersPage })))
const AIAgentAssetPage = lazy(() => import('@/features/platform/AIAgentAssetPage')
  .then(({ AIAgentAssetPage }) => ({ default: AIAgentAssetPage })))
const AIAgentPage = lazy(() => import('@/features/platform/AIAgentPage')
  .then(({ AIAgentPage }) => ({ default: AIAgentPage })))
const FileStoragePage = lazy(() => import('@/features/platform/FileStoragePage')
  .then(({ FileStoragePage }) => ({ default: FileStoragePage })))
const SystemSettingsPage = lazy(() => import('@/features/platform/SystemSettingsPage')
  .then(({ SystemSettingsPage }) => ({ default: SystemSettingsPage })))
const PublicSitePage = lazy(() => import('@/features/platform/PublicSitePage')
  .then(({ PublicSitePage }) => ({ default: PublicSitePage })))
const ComponentDomainsPage = lazy(() => import('@/features/platform/ComponentDomainsPage')
  .then(({ ComponentDomainsPage }) => ({ default: ComponentDomainsPage })))
const TemplatesPage = lazy(() => import('@/features/platform/TemplatesPage')
  .then(({ TemplatesPage }) => ({ default: TemplatesPage })))

function ProtectedLayout({ brandName, brandIcon, onBrandIconError, theme, onThemeChange }: {
  brandName: string
  brandIcon?: string
  onBrandIconError: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}) {
  return (
    <RequireSession>
      {(identity) => (
        <AppShell
          username={identity.username}
          role={identity.role}
          brandName={brandName}
          brandIcon={brandIcon}
          onBrandIconError={onBrandIconError}
          theme={theme}
          onThemeChange={onThemeChange}
        >
          <Suspense fallback={<Skeleton className="h-52 w-full" />}>
            <Outlet context={identity} />
          </Suspense>
        </AppShell>
      )}
    </RequireSession>
  )
}

function AdminUsersRoute() {
  const identity = useOutletContext<AuthIdentity>()
  if (identity.role !== 'owner') return <EmptyState title="没有权限管理平台管理员" />
  return <PlatformAdminUsersPage identity={identity} />
}

function NotFound() {
  return <EmptyState title="页面不存在" hint="左栏里的入口才是本轮真的实现了的页面。" />
}

export function AppRoutes() {
  const [theme, changeTheme] = useTheme()
  const { data: site } = usePublicSite()
  const brandName = site?.platform_name || '微信第三方平台'
  const iconURL = site?.icon_url
  const [loadedIcon, setLoadedIcon] = useState<string>()
  const brandIcon = loadedIcon === iconURL ? loadedIcon : undefined
  const onBrandIconError = () => setLoadedIcon(undefined)

  useEffect(() => {
    document.title = brandName
  }, [brandName])

  useEffect(() => {
    if (!iconURL) return
    const image = new Image()
    image.onload = () => setLoadedIcon(iconURL)
    image.onerror = () => setLoadedIcon(undefined)
    image.src = iconURL
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [iconURL])

  useEffect(() => {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!favicon) return
    favicon.href = brandIcon ?? brandMark
    favicon.type = brandIcon ? 'image/png' : 'image/svg+xml'
  }, [brandIcon])

  return (
    <>
      <SessionBridge />
      <Routes>
        <Route
          path="/setup"
          element={
            <RequireUninitialized>
              <SetupWizard />
            </RequireUninitialized>
          }
        />
        <Route
          path="/login"
          element={
            <RequireAnonymous>
              <LoginPage
                brandName={brandName}
                brandIcon={brandIcon}
                onBrandIconError={onBrandIconError}
                theme={theme}
                onThemeChange={changeTheme}
              />
            </RequireAnonymous>
          }
        />

        <Route element={
          <ProtectedLayout
            brandName={brandName}
            brandIcon={brandIcon}
            onBrandIconError={onBrandIconError}
            theme={theme}
            onThemeChange={changeTheme}
          />
        }>
          <Route index element={<DashboardPage />} />
          <Route path="platform/status" element={<Navigate to="/" replace />} />
          <Route path="platform/callback-events" element={<CallbackEventsPage />} />
          <Route path="platform/token-audit" element={<TokenAuditPage />} />
          <Route path="platform/authorize" element={<Navigate to="/" replace />} />
          <Route path="platform/templates" element={<TemplatesPage />} />
          <Route path="platform/domains" element={<ComponentDomainsPage />} />
          <Route path="platform/reconcile" element={<ReconcilePage />} />
          <Route path="platform/sms-providers" element={<SmsProvidersPage />} />
          <Route path="platform/file-storage" element={<FileStoragePage />} />
          <Route path="platform/settings" element={<SystemSettingsPage />} />
          <Route path="platform/ai-agent" element={<AIAgentPage />} />
          <Route path="platform/ai-models" element={<Navigate to="/platform/ai-model-prices" replace />} />
          <Route path="platform/ai-providers" element={<AIProvidersPage />} />
          <Route path="platform/ai-assets/persona" element={<AIAgentAssetPage key="persona" kind="persona" />} />
          <Route path="platform/ai-assets/work" element={<AIAgentAssetPage key="work" kind="work" />} />
          <Route path="platform/ai-assets/rule" element={<AIAgentAssetPage key="rule" kind="rule" />} />
          <Route path="platform/ai-assets/skill" element={<AIAgentAssetPage key="skill" kind="skill" />} />
          <Route path="platform/ai-assets/common" element={<AIAgentAssetPage key="common" kind="common" />} />
          <Route path="platform/ai-assets/output" element={<AIAgentAssetPage key="output" kind="output" />} />
          <Route path="platform/ai-assets/tool" element={<AIAgentAssetPage key="tool" kind="tool" />} />
          <Route path="platform/ai-assets/scene" element={<AIAgentAssetPage key="scene" kind="scene" />} />
          <Route path="platform/ai-model-prices" element={<AIModelPricesPage />} />
          <Route path="platform/ai-credit-settings" element={<AICreditSettingsPage />} />
          <Route path="platform/ai-model-access" element={<AIModelAccessPage />} />
          <Route path="platform/ai-usage" element={<AIUsageRecordsPage />} />
          <Route path="platform/ai-cost-analysis" element={<AICostAnalysisPage />} />
          <Route path="platform/public-site" element={<PublicSitePage />} />
          <Route path="platform/admin-users" element={<AdminUsersRoute />} />
          <Route path="platform/mcp-tokens" element={<MCPTokenPage />} />
          <Route path="customers/accounts" element={<CustomerAccountsPage />} />
          <Route path="customers/tenants" element={<TenantsPage />} />
          <Route path="customers/tenants/:tid" element={<TenantDetailPage />} />
          <Route path="customers/tenants/:tid/mini-program-registration/:attemptId?" element={<MiniProgramRegistrationPage />} />
          <Route path="customers/tenants/:tid/filing-materials" element={<TenantDetailPage materials />} />
          <Route path="accounts/*" element={<Navigate to="/customers/tenants" replace />} />
          <Route path="customers/tenants/:tid/authorizers/:appid" element={<WorkspaceAccountLayout />}>
            <Route index element={<AccountOverviewPage />} />
            <Route path="basic-info" element={<AccountProfilePage />} />
            <Route path="subscribe-messages" element={<NotificationsPage kind="mp_subscribe" />} />
            <Route path="subscription-notices" element={<NotificationsPage kind="oa_subscribe" />} />
            <Route path="template-messages" element={<NotificationsPage kind="oa_template" />} />
            <Route path="filing" element={<AccountFilingPage />} />
            <Route path="versions" element={<AccountVersionsPage />} />
            <Route path="audits" element={<AccountAuditsPage />} />
            <Route path="settings" element={<Navigate to="../domain" replace />} />
            <Route path="domain" element={<AccountSettingsPage section="domain" />} />
            <Route path="categories" element={<AccountSettingsPage section="categories" />} />
            <Route path="privacy" element={<AccountSettingsPage section="privacy" />} />
            <Route path="funcinfo" element={<AccountFuncInfoPage />} />
            {/* 下推对公众号与小程序都适用，所以这条路由不按 account_type 分。 */}
            <Route path="dispatch" element={<AccountDispatchPage />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}
