import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiDelete, apiGet, apiGetImage, apiGetPublicSite, apiPatch, apiPost, apiPut, downloadImage, errorMessage, toQuery, uploadFile } from './api'
import { notificationPath, readList, type NotificationScope } from './notifications'
import type { CombinedData, Dictionaries, Draft, Material, Overview, Progress, Refs } from './mpFiling'
import type {
  NotificationLists,
  AIAgent,
  AIAgentInput,
  AIAgentList,
  AIAsset,
  AIAssetKind,
  AIProvider,
  AIProviderInput,
  AIProviderModel,
  AICreditPage,
  AICreditSettings,
  AICreditStageUsage,
  AIModel,
  AIModelAccess,
  AIModelAccessDetail,
  AIModelAccessFilter,
  AIModelBillingInput,
  AIPriceInput,
  AIPriceVersion,
  AIUsageAnalysis,
  AIUsageFilter,
  AIUsageGroup,
  AIUsageOptions,
  AIUsagePage,
  AIUsageRange,
  AIUsageRecord,
  AuthIdentity,
  AuthorizerDetail,
  AuthorizerEndpoint,
  AuthorizerFuncInfo,
  CallbackEventDetail,
  CallbackEventFilter,
  CallbackEventPage,
  CodeTemplate,
  ComponentDomainChange,
  ComponentDomains,
  DomainKind,
  DomainPublishInput,
  DomainPublishResult,
  CustomerAccount,
  CustomerPage,
  DashboardData,
  DashboardDays,
  BusinessDomains,
  DomainSettings,
  Domains,
  EndpointSaveResult,
  EndpointSecretResult,
  FileStorage,
  UploadForm,
  HistoryVersion,
  MCPApprovalView,
  MCPPermission,
  MCPToken,
  MCPTokenCreateInput,
  MCPTokenCreateResult,
  MPAuditScreenshot,
  MPSlots,
  MPSyncResult,
  MPVersion,
  MPVersionPage,
  PlatformAdminUser,
  PlatformSettings,
  PlatformStatus,
  PlatformTenantDetail,
  PlatformTenantSummary,
  RegistrationAction,
  RegistrationAttempt,
  RegistrationInput,
  RegistrationSource,
  RegistrationStart,
  MPProfile,
  PrivacyOwnerSetting,
  PrivacySetting,
  PrivacyVersion,
  PublicSiteSettings,
  PublicSiteUpdate,
  SiteCase,
  SiteCaseSave,
  ReconcileReport,
  SetupCompleteInput,
  SetupStatus,
  SmsProvidersSettings,
  SmsProvidersUpdate,
  SystemSetting,
  SystemSettings,
  TemplateDraft,
  TemplateImport,
  TemplateProject,
  TemplateProjectScopeInput,
  TokenAuditFilter,
  TokenAuditPage,
  TokenRefreshResult,
} from './types'

/**
 * queryKey 集中在这里。散在各组件里手写字符串，早晚会出现
 * invalidate 的 key 与 useQuery 的 key 差一个字符、界面死活不刷新的问题。
 */
export const qk = {
  notifications: ({ tid, appid, kind }: NotificationScope, path: string, filters: object = {}) =>
    ['notifications', tid, appid, kind, path, filters] as const,
  componentDomains: (kind: DomainKind) => ['platform', 'domains', kind] as const,
  filing: (tid: string, appid: string) => ['filing', tid, appid] as const,
  materials: (tid: string) => ['filing-materials', tid] as const,
  setupStatus: ['setup', 'status'] as const,
  me: ['auth', 'me'] as const,
  platformAdminUsers: ['admin-users'] as const,
  mcpApproval: (id: string) => ['platform', 'mcp-approval', id] as const,
  mcpTokens: ['platform', 'mcp-tokens'] as const,
  authorizers: ['authorizers'] as const,
  authorizer: (appid: string) => ['authorizers', appid] as const,
  funcInfo: (appid: string) => ['authorizers', appid, 'funcinfo'] as const,
  authorizerEndpoint: (appid: string) => ['authorizers', appid, 'endpoint'] as const,
  platformStatus: ['platform', 'status'] as const,
  platformDashboard: ['platform', 'dashboard'] as const,
  platformSettings: ['platform', 'settings'] as const,
  systemSettings: ['platform', 'system-settings'] as const,
  fileStorage: ['platform', 'file-storage'] as const,
  aiBilling: ['platform', 'ai-model-prices', 'billing'] as const,
  aiImageModel: ['platform', 'ai-model-prices', 'image-model'] as const,
  aiAgents: ['platform', 'ai-agents'] as const,
  aiAssets: ['platform', 'ai-assets'] as const,
  aiProviders: ['platform', 'ai-providers'] as const,
  aiProviderModels: (id: string) => ['platform', 'ai-providers', id, 'models'] as const,
  aiPrices: ['platform', 'ai-model-prices'] as const,
  aiCreditSettings: ['platform', 'ai-credit-settings'] as const,
  aiUsage: ['platform', 'ai-usage'] as const,
  aiCredits: (id: string) => ['platform', 'tenants', id, 'ai-credits'] as const,
  customerAccounts: ['customers', 'accounts'] as const,
  platformTenants: ['customers', 'tenants'] as const,
  registrations: (tid: string) => ['registrations', tid, 'list'] as const,
  registration: (tid: string, id: string) => ['registrations', tid, 'detail', id] as const,
  registrationSources: (tid: string) => ['registrations', tid, 'sources'] as const,
  platformTenant: (id: string) => ['customers', 'tenant', id] as const,
  publicSite: ['platform', 'public-site'] as const,
  publicSiteBrand: ['public', 'site'] as const,
  siteCases: ['platform', 'public-site-cases'] as const,
  smsProviders: ['platform', 'sms-providers'] as const,
  callbackEvents: (f: CallbackEventFilter) => ['platform', 'callback-events', f] as const,
  callbackEvent: (id: string) => ['platform', 'callback-events', id] as const,
  mpSlots: (appid: string) => ['authorizers', appid, 'mp-slots'] as const,
  mpVersionLists: (appid: string) => ['authorizers', appid, 'mp-versions'] as const,
  mpScreenshots: (appid: string, versionId: string, auditId: string) =>
    ['authorizers', appid, 'mp-screenshots', versionId, auditId] as const,
  mpQRCode: (appid: string) => ['authorizers', appid, 'mp-qrcode'] as const,
  mpHistory: (appid: string) => ['authorizers', appid, 'mp-history'] as const,
  businessDomains: (appid: string) => ['authorizers', appid, 'business-domains'] as const,
  mpDomains: (appid: string) => ['authorizers', appid, 'mp-domains'] as const,
  mpProfile: (appid: string, official: boolean) => ['authorizers', appid, official ? 'oa-basic-info' : 'basic-info'] as const,
  mpSearch: (appid: string) => ['authorizers', appid, 'basic-info-search'] as const,
  mpPrivacy: (appid: string, version: PrivacyVersion) => ['authorizers', appid, 'mp-privacy', version] as const,
  tokenAudit: (f: TokenAuditFilter) => ['platform', 'token-audit', f] as const,
  drafts: ['platform', 'drafts'] as const,
  templates: ['platform', 'templates'] as const,
  templateProjects: ['platform', 'template-projects'] as const,
  templateImports: ['platform', 'template-imports'] as const,
}

// ---------------------------------------------------------------- 引导与会话

/**
 * 引导探测。两个都带 silentSession：它们**预期**会 401/403，
 * 交给全局跳转会变成"跳登录页 → 登录页再探测 → 又 401"的自循环，
 * 所以由 gates.tsx 自己按错误码决定去哪。
 */
export function useSetupStatusQuery() {
  return useQuery({
    queryKey: qk.setupStatus,
    queryFn: () => apiGet<SetupStatus>('/setup/status', { silentSession: true }),
    // 初始化是单向的、一次性的：这一轮会话里问一次就够。
    staleTime: Infinity,
  })
}

export function useSessionQuery(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => apiGet<AuthIdentity>('/auth/me', { silentSession: true }),
    enabled,
  })
}

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      // 登录失败要在页面上分流 401 / 429，不能被全局跳转抢走。
      apiPost<AuthIdentity>('/auth/login', body, { silentSession: true }),
    onSuccess: (data) => {
      qc.removeQueries({ queryKey: qk.platformAdminUsers })
      qc.setQueryData(qk.me, data)
    },
  })
}

const mcpTokensPath = '/platform/mcp-tokens'

export function useMCPTokens() {
  return useQuery({
    queryKey: qk.mcpTokens,
    queryFn: ({ signal }) => apiGet<{ items: MCPToken[]; permission_options: MCPPermission[] }>(mcpTokensPath, { signal }),
  })
}

const approvalPath = (id: string) => `${mcpTokensPath}/confirmations/${encodeURIComponent(id)}`

export function useMCPApproval(id: string) {
  return useQuery({
    queryKey: qk.mcpApproval(id),
    enabled: /^[a-f0-9]{32}$/.test(id),
    gcTime: 0,
    staleTime: 0,
    queryFn: ({ signal }) => apiGet<MCPApprovalView>(approvalPath(id), { signal }),
  })
}

export function useConfirmMCPApproval() {
  const qc = useQueryClient()
  return useMutation({
    gcTime: 0,
    mutationFn: async ({ id, revision, text, file }: { id: string; revision: string; text?: string; file?: File }) => {
      if (!file) return apiPost<Record<string, unknown> | null>(approvalPath(id), { revision, text })
      const config = await apiGet<FileStorage>(FILE_STORAGE_PATH)
      const token = await apiPost<UploadForm>(approvalPath(id), { revision, file: uploadRequest(file) })
      const { url, internal } = await confirmStorageTest(config, file, token)
      const image = new Image()
      image.src = url
      try {
        await image.decode()
      } catch {
        throw new Error('图片已直传并完成回执校验，浏览器无法读取预览图。')
      }
      if (internal === false) throw new Error('浏览器直传和预览已成功，服务端内网读取失败。')
      return { browser: '直传、回执校验和预览成功', internal: internal === null ? '未启用' : '读取成功' }
    },
    onSettled: () => { void qc.invalidateQueries({ predicate: (q) => q.queryKey[1] !== 'mcp-approval' }) },
  })
}

export function useCreateMCPToken(onIssued: (secret: string) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: MCPTokenCreateInput) => {
      const { secret } = await apiPost<MCPTokenCreateResult>(mcpTokensPath, input)
      // Do not return the secret to the mutation cache.
      onIssued(secret)
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: qk.mcpTokens }) },
  })
}

export function useUpdateMCPToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ver, permissions }: Pick<MCPToken, 'id' | 'ver' | 'permissions'>) =>
      apiPut<MCPToken>(`${mcpTokensPath}/${encodeURIComponent(id)}`, { ver, permissions }),
    onSettled: () => { void qc.invalidateQueries({ queryKey: qk.mcpTokens }) },
  })
}

export function useRevokeMCPToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ver }: Pick<MCPToken, 'id' | 'ver'>) =>
      apiPost<MCPToken>(`${mcpTokensPath}/${encodeURIComponent(id)}/revoke`, { ver }),
    onSettled: () => { void qc.invalidateQueries({ queryKey: qk.mcpTokens }) },
  })
}

export function usePlatformAdminUsers() {
  return useQuery({
    queryKey: qk.platformAdminUsers,
    queryFn: () => apiGet<{ items: PlatformAdminUser[] }>('/admin-users'),
    refetchOnWindowFocus: 'always',
  })
}

export function useCreatePlatformAdminUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      apiPost<PlatformAdminUser>('/admin-users', body),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.platformAdminUsers }) },
  })
}

export function useUpdatePlatformAdminUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { status: 0 | 1 } | { password: string } }) =>
      apiPatch<null>(`/admin-users/${encodeURIComponent(id)}`, patch),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.platformAdminUsers }) },
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiPost<null>('/auth/logout'),
    onSettled: () => {
      // 无论服务端销毁成不成功，本地缓存都不能留着上一位管理员的数据。
      qc.clear()
    },
  })
}

// ---------------------------------------------------------------- 初始化向导

export function useSetupUnlock() {
  return useMutation({
    mutationFn: (token: string) =>
      apiPost<{ unlocked: boolean }>('/setup/unlock', { token }, { silentSession: true }),
  })
}

export function useSetupComplete() {
  return useMutation({
    mutationFn: (body: SetupCompleteInput) =>
      apiPost<{ initialized: boolean }>('/setup/complete', body, { silentSession: true }),
  })
}

// ---------------------------------------------------------------- 授权方

export function useAuthorizer(appid: string) {
  return useQuery({
    queryKey: qk.authorizer(appid),
    queryFn: () => apiGet<AuthorizerDetail>(`/authorizers/${encodeURIComponent(appid)}`),
    enabled: appid !== '',
  })
}

export function useAuthorizerFuncInfo(appid: string) {
  return useQuery({
    queryKey: qk.funcInfo(appid),
    queryFn: () =>
      apiGet<AuthorizerFuncInfo>(`/authorizers/${encodeURIComponent(appid)}/funcinfo`),
    enabled: appid !== '',
  })
}

// ---------------------------------------------------------------- 事件下推

/**
 * 某授权方的事件下推配置。
 *
 * **未配置时服务端回 `data: null`（不是 404）**，所以 `data === null` 是一种正常
 * 页面状态（空表单等人填），不是错误 —— 页面不要把它当加载失败处理。
 */
export function useAuthorizerEndpoint(appid: string) {
  return useQuery({
    queryKey: qk.authorizerEndpoint(appid),
    queryFn: () =>
      apiGet<AuthorizerEndpoint | null>(`/authorizers/${encodeURIComponent(appid)}/endpoint`),
    enabled: appid !== '',
  })
}

/**
 * 保存接收地址与启用状态。
 *
 * 响应在**首次创建**时带明文 `secret`（后续更新没有这个键）——
 * 调用方据此决定要不要展开那块「关闭后无法再次查看」的卡片。
 */
export function useSaveEndpoint(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { url: string; enabled: boolean }) =>
      apiPut<EndpointSaveResult>(`/authorizers/${encodeURIComponent(appid)}/endpoint`, body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.authorizerEndpoint(appid) })
    },
  })
}

/**
 * 重置签名密钥。
 *
 * [重要] 是 mutation 而非 query：每次调用都换一把新钥匙。做成 query 会被自动重取，
 * 等于随机换密钥 —— 下游会在某个说不清的时刻开始验签失败。
 */
export function useRotateEndpointSecret(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiPost<EndpointSecretResult>(`/authorizers/${encodeURIComponent(appid)}/endpoint/secret`),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.authorizerEndpoint(appid) })
    },
  })
}

/** 删除下推配置。这是**删**不是停用（停用改 enabled）—— 删会连带删掉密钥。 */
export function useDeleteEndpoint(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiDelete<null>(`/authorizers/${encodeURIComponent(appid)}/endpoint`),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.authorizerEndpoint(appid) })
    },
  })
}

// ---------------------------------------------------------------- 平台

const SYSTEM_SETTINGS_PATH = '/platform/system-settings'

export function useSystemSettings() {
  return useQuery({
    queryKey: qk.systemSettings,
    queryFn: ({ signal }) => apiGet<SystemSettings>(SYSTEM_SETTINGS_PATH, { signal }),
  })
}

export function useSaveSystemSetting() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ key, ...body }: { key: string; value?: string; remark: string }) =>
      apiPatch<SystemSetting>(`${SYSTEM_SETTINGS_PATH}/${encodeURIComponent(key)}`, body),
    onSuccess: (data) => {
      qc.setQueryData<SystemSettings>(qk.systemSettings, (current) =>
        current && { items: current.items.map((item) => item.key === data.key ? data : item) },
      )
    },
    onSettled: (_, __, { key }) => {
      void qc.invalidateQueries({ queryKey: qk.systemSettings })
      if (key === 'tenant_quota_default' || key === 'sms_daily_limit') {
        void qc.invalidateQueries({ queryKey: qk.platformSettings })
      }
      if (key === 'platform_name' || key === 'user_auth_public_origins' || key === 'console_origin' || key === 'project_mcp_origin') {
        void qc.invalidateQueries({ queryKey: qk.publicSite })
        void qc.invalidateQueries({ queryKey: qk.publicSiteBrand })
      }
    },
  })
}

const FILE_STORAGE_PATH = '/platform/file-storage'

export function useFileStorage() {
  return useQuery({
    queryKey: qk.fileStorage,
    queryFn: ({ signal }) => apiGet<FileStorage>(FILE_STORAGE_PATH, { signal }),
  })
}

export function useSaveFileStorage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: FileStorage) => apiPut<FileStorage>(FILE_STORAGE_PATH, body),
    gcTime: 0,
    onSuccess: (data) => {
      qc.setQueryData(qk.fileStorage, data)
      for (const queryKey of [qk.publicSite, qk.publicSiteBrand, qk.siteCases]) {
        void qc.invalidateQueries({ queryKey })
      }
    },
  })
}

function uploadRequest(file: File) {
  return { name: file.name, size: file.size, content_type: file.type }
}

export async function testStorage(config: FileStorage, file: File) {
  const path = FILE_STORAGE_PATH + '/test'
  const token = await apiPost<UploadForm>(path, { config, request: uploadRequest(file) })
  return confirmStorageTest(config, file, token)
}

async function confirmStorageTest(config: FileStorage, file: File, token: UploadForm) {
  const path = FILE_STORAGE_PATH + '/test'
  const key = await uploadFile(token, file)
  try {
    return await apiPost<{ url: string; internal: boolean | null }>(path, { config, receipt: { ticket: token.ticket, key } })
  } catch (error) {
    const hint = config.provider === 'oss' && config.internal ? '请检查服务商能否访问该地域的 OSS 内网端点。' : ''
    throw new Error(`客户端直传成功，服务端未完成文件核验。${errorMessage(error)}。${hint}`, { cause: error })
  }
}

const PUBLIC_SITE_PATH = '/platform/public-site'

export function usePublicSite() {
  return useQuery({
    queryKey: qk.publicSiteBrand,
    refetchInterval: 240_000,
    queryFn: ({ signal }) => apiGetPublicSite(signal),
  })
}

export function usePublicSiteSettings() {
  return useQuery({
    queryKey: qk.publicSite,
    refetchInterval: 240_000,
    queryFn: ({ signal }) => apiGet<PublicSiteSettings>(PUBLIC_SITE_PATH, { signal }),
  })
}

export function useSavePublicSiteSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PublicSiteUpdate) => apiPut<PublicSiteSettings>(PUBLIC_SITE_PATH, body),
    onSuccess: (data) => {
      qc.setQueryData(qk.publicSite, data)
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.publicSite })
      void qc.invalidateQueries({ queryKey: qk.systemSettings })
      void qc.invalidateQueries({ queryKey: qk.publicSiteBrand })
    },
  })
}

const CASES_PATH = PUBLIC_SITE_PATH + '/cases'

export function useSiteCases() {
  return useQuery({
    queryKey: qk.siteCases,
    refetchInterval: 240_000,
    queryFn: ({ signal }) => apiGet<{ items: SiteCase[] }>(CASES_PATH, { signal }),
  })
}

function useRefreshCases() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: qk.publicSiteBrand })
    return qc.invalidateQueries({ queryKey: qk.siteCases })
  }
}

export function useSaveSiteCase() {
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: SiteCaseSave }) => id
      ? apiPut<SiteCase>(`${CASES_PATH}/${id}`, body)
      : apiPost<SiteCase>(CASES_PATH, body),
    onSettled: useRefreshCases(),
  })
}

export function usePublishSiteCase() {
  return useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) =>
      apiPut(`${CASES_PATH}/${id}/published`, { published }),
    onSettled: useRefreshCases(),
  })
}

export function useOrderSiteCases() {
  return useMutation({
    mutationFn: (ids: string[]) => apiPut(`${CASES_PATH}/order`, { ids }),
    onSettled: useRefreshCases(),
  })
}

export function useUploadPublicSiteImage(purpose: 'icon' | 'wechat_qrcode' | 'police_icon' | 'case_screenshot' | 'case_qrcode') {
  return useMutation({
    mutationFn: async (file: File) => {
      const query = `?purpose=${purpose}`
      const token = await apiPost<UploadForm>(`${PUBLIC_SITE_PATH}/upload-token${query}`, uploadRequest(file))
      const key = await uploadFile(token, file)
      const { file_id } = await apiPost<{ file_id: string }>(`${PUBLIC_SITE_PATH}/upload-confirm${query}`, { key, ticket: token.ticket })
      return { fileID: file_id, ticket: token.ticket }
    },
  })
}

const SMS_PROVIDERS_PATH = '/platform/sms-providers'

export function useSmsProviders() {
  return useQuery({
    queryKey: qk.smsProviders,
    queryFn: () => apiGet<SmsProvidersSettings>(SMS_PROVIDERS_PATH),
  })
}

export function useSaveSmsProviders() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SmsProvidersUpdate) => apiPut<null>(SMS_PROVIDERS_PATH, body),
    // 页面清理 mutation 时立即回收包含 AccessKey 的变量。
    gcTime: 0,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.smsProviders })
    },
  })
}

export function usePlatformStatus() {
  return useQuery({
    queryKey: qk.platformStatus,
    queryFn: ({ signal }) => apiGet<PlatformStatus>('/platform/status', { signal, silentSession: true }),
    // ticket 最长 10 分钟才到。半分钟一探，等待态能自己变绿，
    // 免得使用者盯着一个不动的页面以为配错了。
    refetchInterval: 30_000,
  })
}

export function usePlatformDashboard(days: DashboardDays) {
  return useQuery({
    queryKey: [...qk.platformDashboard, days],
    queryFn: ({ signal }) => apiGet<DashboardData>(`/platform/dashboard?days=${days}`, { signal }),
  })
}

export function useCallbackEvents(filter: CallbackEventFilter) {
  return useQuery({
    queryKey: qk.callbackEvents(filter),
    queryFn: () =>
      apiGet<CallbackEventPage>(
        `/platform/callback-events${toQuery({
          info_type: filter.info_type,
          authorizer_appid: filter.authorizer_appid,
          status: filter.status,
          limit: filter.limit,
          offset: filter.offset,
        })}`,
      ),
    placeholderData: (prev) => prev,
  })
}

/**
 * 令牌申请审计流水。
 *
 * [重要] 不传 start/end 时**服务端会补一个最近 24 小时的窗口**，不传不等于查全表 ——
 * 这张表是全库增长最快的一张，无时间下界的深翻页就是全表扫。
 * 返回体里的 start/end 是实际生效的那一段，界面必须显示出来。
 */
export function useTokenAudit(filter: TokenAuditFilter) {
  return useQuery({
    queryKey: qk.tokenAudit(filter),
    queryFn: () =>
      apiGet<TokenAuditPage>(
        `/token-audit${toQuery({
          caller: filter.caller,
          target_appid: filter.target_appid,
          token_kind: filter.token_kind,
          action: filter.action,
          result: filter.result,
          start: filter.start,
          end: filter.end,
          limit: filter.limit,
          offset: filter.offset,
        })}`,
      ),
    placeholderData: (prev) => prev,
  })
}

export function useCallbackEvent(id: string | null) {
  return useQuery({
    queryKey: qk.callbackEvent(id ?? ''),
    queryFn: () => apiGet<CallbackEventDetail>(`/platform/callback-events/${id}`),
    enabled: id !== null,
  })
}

export function useReplayCallbackEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiPost<{ replayed: boolean }>(`/platform/callback-events/${id}/replay`),
    onSettled: (_data, _err, id) => {
      // 重放无论成败都会写回该行的 process_status / process_error，
      // 所以失败也要刷新，否则界面上看不出这次重放做了什么。
      void qc.invalidateQueries({ queryKey: qk.callbackEvent(id) })
      void qc.invalidateQueries({ queryKey: ['platform', 'callback-events'] })
    },
  })
}

/**
 * 作废服务商令牌缓存并立即重新取号。
 *
 * mutation 而非 query：它会清库、还会真的打一次微信，绝不能被自动重取触发。
 * 成败都要 invalidate 状态页 —— 失败时旧令牌已经被清掉了，那一格必须跟着变。
 */
export function useRefreshComponentToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiPost<TokenRefreshResult>('/platform/component-token/refresh'),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.platformStatus })
    },
  })
}

/** 作废某授权方的令牌缓存并立即重新取号。语义与上面那条一致。 */
export function useRefreshAuthorizerToken(appid: string) {
  return useMutation({
    mutationFn: () =>
      apiPost<TokenRefreshResult>(`/authorizers/${encodeURIComponent(appid)}/token/refresh`),
  })
}

// ---------------------------------------------------------------- 代小程序开发

/** 三槽位。写操作后一律 invalidate 它 —— 界面上其余按钮的可用性全看它。 */
export function useMPSlots(appid: string) {
  return useQuery({
    queryKey: qk.mpSlots(appid),
    queryFn: () => apiGet<MPSlots>(`/authorizers/${encodeURIComponent(appid)}/slots`),
    enabled: appid !== '',
  })
}

export function useMPVersions(appid: string, onlyAudited: boolean, limit: number, offset: number) {
  return useQuery({
    queryKey: [...qk.mpVersionLists(appid), onlyAudited, offset],
    queryFn: () =>
      apiGet<MPVersionPage>(
        `/authorizers/${encodeURIComponent(appid)}/${onlyAudited ? 'audits' : 'versions'}` +
          toQuery({ limit, offset }),
      ),
    enabled: appid !== '',
    placeholderData: (prev, query) => query?.queryKey[1] === appid ? prev : undefined,
  })
}

function screenshotDenied(error: unknown) {
  return error instanceof ApiError && ([401, 403, 404].includes(error.code)
    || [40101, 40301, 40401].includes(error.subCode ?? 0))
}

export function useMPAuditScreenshots(appid: string, versionId: string, auditId: string, expired: boolean) {
  const client = useQueryClient()
  const queryKey = qk.mpScreenshots(appid, versionId, auditId)
  const path = `/authorizers/${encodeURIComponent(appid)}/versions/${encodeURIComponent(versionId)}/audits/${encodeURIComponent(auditId)}/screenshots`
  type Photos = { items: MPAuditScreenshot[] }
  const read = (signal: AbortSignal) => apiGet<Photos>(path, { signal, cache: 'no-store' })
  // 卡片和表格共享同一审核单。null 表示已撤权，迟到的写请求不能再填回签名地址。
  function revoke() {
    void client.cancelQueries({ queryKey })
    client.setQueryData(queryKey, null)
  }
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try { return await read(signal) } catch (error) {
        if (screenshotDenied(error)) return null
        throw error
      }
    },
    // 只读本地截图状态；卡片和表格的定时器随同一查询更新，不重复轮询。
    enabled: ({ state }) => !expired && state.status === 'success' && !!state.data?.items.some(item => item.status === 'pending'),
    refetchInterval: 2000,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const write = useMutation({
    mutationFn: ({ signal, position }: { signal: AbortSignal; position?: number }) =>
      apiPost<Photos>(path + (position ? `/${position}/retry` : '/ensure'), {}, { signal, cache: 'no-store' }),
    // 另一入口可能已经重试或轮询；旧的补建快照不能倒退共享状态。
    onMutate: () => client.getQueryState(queryKey)?.dataUpdateCount,
    onSuccess: (data, { signal, position }, revision) => {
      if (signal.aborted || client.getQueryData(queryKey) === null) return
      if (revision !== client.getQueryState(queryKey)?.dataUpdateCount) {
        if (position) void query.refetch()
        return
      }
      void client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, data)
    },
    onError: (error, { signal, position }) => {
      if (signal.aborted || client.getQueryData(queryKey) === null) return
      if (screenshotDenied(error)) revoke()
      else if (position && (!(error instanceof ApiError) || error.isTransport || error.code >= 500)) {
        // 响应丢失不代表重试未生效，先只读核对，不重放写请求。
        void query.refetch()
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey, refetchType: 'none' }),
    gcTime: 0,
  })

  async function download(item: MPAuditScreenshot, signal: AbortSignal) {
    function checkAccess() {
      signal.throwIfAborted()
      if (client.getQueryData(queryKey) === null) throw new ApiError(403, '无权查看截图')
    }
    let blob: Blob
    try {
      if (!item.fetch_url) throw new ApiError(0, '下载地址不可用')
      blob = await downloadImage(item.fetch_url, signal)
    } catch {
      checkAccess()
      // 下载跟随预览的生命周期，关闭时只中止该次续签，不影响其他图片的轮询。
      const fresh = await read(signal).catch(error => {
        if (!signal.aborted && screenshotDenied(error)) revoke()
        throw error
      })
      checkAccess()
      const next = fresh.items.find(candidate => candidate.position === item.position && candidate.status === 'ready')
      if (!next?.fetch_url) throw new ApiError(0, '下载地址不可用')
      blob = await downloadImage(next.fetch_url, signal)
    }
    checkAccess()
    return blob
  }
  return { query, write, download }
}

/**
 * 体验版二维码。
 *
 * 服务端返回图片二进制，apiGetImage 转成 data URL；失败时服务端仍回信封，
 * 所以这里能拿到正常的错误对象而不是一张破图。
 */
export function useMPQRCode(appid: string, versionID: string) {
  return useQuery({
    queryKey: [...qk.mpQRCode(appid), versionID],
    queryFn: ({ signal }) => apiGetImage(`/authorizers/${encodeURIComponent(appid)}/qrcode`, { signal }),
    // 二维码内容随体验版变化，别长期缓存。
    staleTime: 0,
    gcTime: 0,
  })
}

/** 所有小程序写操作共用的失效范围：槽位 + 版本流水 + 审核记录。 */
function invalidateMP(qc: ReturnType<typeof useQueryClient>, appid: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.mpSlots(appid) }),
    qc.invalidateQueries({ queryKey: qk.mpVersionLists(appid) }),
  ])
}

export function useMPCommit(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      template_id: string
      user_version: string
      user_desc: string
      ext_json: string
    }) => apiPost<MPVersion>(`/authorizers/${encodeURIComponent(appid)}/commit`, body),
    onSettled: (_data, error) => {
      if (!error) qc.removeQueries({ queryKey: qk.mpQRCode(appid) })
      return invalidateMP(qc, appid)
    },
  })
}

export function useMPSubmitAudit(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      version_desc: string
      feedback_info: string
      item_list?: unknown[]
      auto_release: boolean
      version_id: string
    }) => apiPost<MPVersion>(`/authorizers/${encodeURIComponent(appid)}/audit`, body),
    onSettled: () => invalidateMP(qc, appid),
  })
}

export function useMPSetAutoRelease(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ version_id, ...body }: { version_id: string; audit_id: string; auto_release: boolean }) =>
      apiPut<MPVersion>(`/authorizers/${encodeURIComponent(appid)}/versions/${encodeURIComponent(version_id)}/auto-release`, body),
    onSettled: () => invalidateMP(qc, appid),
  })
}

export function useMPWithdrawAudit(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiDelete<MPVersion>(`/authorizers/${encodeURIComponent(appid)}/audit`),
    onSettled: () => invalidateMP(qc, appid),
  })
}

export function useMPRelease(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { version_id: string; audit_id: string }) =>
      apiPost<MPVersion>(`/authorizers/${encodeURIComponent(appid)}/release`, body),
    onSettled: () => invalidateMP(qc, appid),
  })
}

export function useMPHistoryVersions(appid: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.mpHistory(appid),
    queryFn: () =>
      apiGet<{ items: HistoryVersion[] }>(
        `/authorizers/${encodeURIComponent(appid)}/history-versions`,
      ),
    select: (d) => d.items,
    enabled: enabled && appid !== '',
  })
}

export function useMPRevert(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (appVersion: string) =>
      apiPost<null>(`/authorizers/${encodeURIComponent(appid)}/revert`, {
        app_version: appVersion,
      }),
    onSuccess: () => {
      void invalidateMP(qc, appid)
      void qc.invalidateQueries({ queryKey: qk.mpHistory(appid) })
    },
  })
}

/** 与微信校准。回调丢失时的手工补救入口（设计 §8）。 */
export function useMPSync(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiPost<MPSyncResult>(`/authorizers/${encodeURIComponent(appid)}/sync`),
    onSettled: () => invalidateMP(qc, appid),
  })
}

// MPFail 对未收到微信确认的请求可能返回 500。40005 表示微信明确拒绝。
export function domainWriteUnknown(error: unknown) {
  if (!(error instanceof ApiError)) return error != null
  return error.isTransport || (error.code >= 500 && error.subCode !== 40005)
}

export function useBusinessDomains(appid: string) {
  return useQuery({
    queryKey: qk.businessDomains(appid),
    queryFn: () => apiGet<BusinessDomains>(`/authorizers/${encodeURIComponent(appid)}/business-domain`),
    enabled: appid !== '',
  })
}

export function useChangeBusinessDomains(appid: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { action: 'add' | 'delete'; domains: string[] }) =>
      apiPost<null>(`/authorizers/${encodeURIComponent(appid)}/business-domain`, body),
    onSettled: (_, error) => {
      if (!error || domainWriteUnknown(error)) return client.invalidateQueries({ queryKey: qk.businessDomains(appid) })
    },
  })
}

export function useMPDomains(appid: string) {
  return useQuery({
    queryKey: qk.mpDomains(appid),
    queryFn: () => apiGet<DomainSettings>(`/authorizers/${encodeURIComponent(appid)}/domain`),
    enabled: appid !== '',
  })
}

export function useMPSetDomains(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { action: string } & Domains) =>
      apiPost<Domains>(`/authorizers/${encodeURIComponent(appid)}/domain`, body),
    onSettled: (_, error) => {
      if (!error || domainWriteUnknown(error)) return qc.invalidateQueries({ queryKey: qk.mpDomains(appid) })
    },
  })
}

export function useMPPrivacy(appid: string, version: PrivacyVersion) {
  return useQuery({
    queryKey: qk.mpPrivacy(appid, version),
    queryFn: () => apiGet<PrivacySetting>(`/authorizers/${encodeURIComponent(appid)}/privacy?privacy_ver=${version}`),
    enabled: appid !== '',
  })
}

export function useMPSetPrivacy(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      owner_setting: PrivacyOwnerSetting
      setting_list: { privacy_key: string; privacy_text: string }[] | null
    }) => apiPost<PrivacySetting>(`/authorizers/${encodeURIComponent(appid)}/privacy`, body),
    onSuccess: (data) => {
      qc.setQueryData(qk.mpPrivacy(appid, 2), data)
    },
  })
}

export function useMPUploadPrivacyFile(appid: string) {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.set('file', file)
      return apiPost<{ ext_file_media_id: string }>(`/authorizers/${encodeURIComponent(appid)}/privacy/file`, form)
    },
  })
}

// ---------------------------------------------------------------- 平台（写）

export function useDrafts() {
  return useQuery({
    queryKey: qk.drafts,
    queryFn: () => apiGet<{ items: TemplateDraft[] }>('/platform/drafts'),
    select: (d) => d.items,
  })
}

export function useCodeTemplates(templateType?: 0 | 1) {
  return useQuery({
    queryKey: templateType === undefined ? qk.templates : [...qk.templates, templateType],
    queryFn: ({ signal }) => apiGet<{ items: CodeTemplate[] }>(
      '/platform/templates' + toQuery({ template_type: templateType }), { signal },
    ),
    select: (d) => d.items,
  })
}

export function useTemplateProjects() {
  return useQuery({
    queryKey: qk.templateProjects,
    queryFn: () => apiGet<{ items: TemplateProject[] }>('/platform/template-projects'),
    select: (data) => data.items,
  })
}

export function useTemplateImports() {
  return useQuery({
    queryKey: qk.templateImports,
    queryFn: () => apiGet<{ items: TemplateImport[] }>('/platform/template-imports'),
    select: (data) => data.items,
  })
}

function useRefreshTemplateProjects() {
  const qc = useQueryClient()
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: qk.templates }),
    qc.invalidateQueries({ queryKey: qk.templateProjects }),
  ])
}

export function useSaveTemplateProject() {
  const refresh = useRefreshTemplateProjects()
  return useMutation({
    mutationFn: ({ project, scope, name }: { project?: TemplateProject; scope: TemplateProjectScopeInput; name: string }) =>
      project
        ? apiPut<TemplateProject>(`/platform/template-projects/${encodeURIComponent(project.project_id)}/visibility`, scope)
        : apiPost<TemplateProject>('/platform/template-projects', { ...scope, name }),
    onSuccess: refresh,
  })
}

export function useAssignTemplateProject() {
  const qc = useQueryClient()
  const refresh = useRefreshTemplateProjects()
  return useMutation({
    mutationFn: ({ template, projectID }: { template: CodeTemplate; projectID: string }) =>
      apiPut<null>(`/platform/templates/${encodeURIComponent(template.template_id)}/project`, {
        project_id: projectID, template_type: template.template_type,
      }),
    onSettled: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: qk.templateImports })]),
  })
}

export function useAddTemplate() {
  const qc = useQueryClient()
  const refresh = useRefreshTemplateProjects()
  return useMutation({
    mutationFn: (body: { draft_id: string; draft_created_at: number; template_type: 0 | 1; project_id: string }) =>
      apiPost<TemplateImport>('/platform/templates', body),
    onSettled: () => Promise.all([
      refresh(),
      qc.invalidateQueries({ queryKey: qk.drafts }),
      qc.invalidateQueries({ queryKey: qk.templateImports }),
    ]),
  })
}

export function useResolveTemplateImport() {
  const qc = useQueryClient()
  const refresh = useRefreshTemplateProjects()
  return useMutation({
    mutationFn: ({ id, templateID, close }: { id: string; templateID?: string; close?: boolean }) => {
      const path = `/platform/template-imports/${encodeURIComponent(id)}`
      return close
        ? apiDelete<TemplateImport | null>(path)
        : apiPost<TemplateImport>(path + '/resolve', templateID ? { template_id: templateID } : {})
    },
    onSuccess: () => Promise.all([
      refresh(),
      qc.invalidateQueries({ queryKey: qk.templateImports }),
      qc.invalidateQueries({ queryKey: qk.drafts }),
    ]),
  })
}

export function useDeleteTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (templateID: string) => apiDelete<null>(`/platform/templates/${encodeURIComponent(templateID)}`),
    onSuccess: (_, templateID) => {
      qc.setQueriesData<{ items: CodeTemplate[] }>({ queryKey: qk.templates }, (data) => data && ({
        items: data.items.filter((template) => template.template_id !== templateID),
      }))
    },
    // The delete dialog explicitly refetches the affected type before offering a retry.
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: qk.templates, refetchType: 'none' }),
      qc.invalidateQueries({ queryKey: qk.templateProjects }),
      qc.invalidateQueries({ queryKey: qk.templateImports }),
    ]),
  })
}

/**
 * 对账并补齐账号信息。同样是 mutation：它要打微信翻页拉全量，不该被自动重取。
 *
 * [重要] 这个端点**会写库**——对完账顺手把两侧都有的账号从微信拉成最新，
 * 所以账号列表与详情都要作废重取（`qk.authorizers` 是它们共同的前缀）。
 * 失败也要作废：部分账号可能已经刷成功了，结果里的 failed 只说明哪几个没成。
 */
export function useReconcile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiPost<ReconcileReport>('/platform/reconcile'),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.authorizers })
      void qc.invalidateQueries({ queryKey: ['customers', 'tenant'] })
      void qc.invalidateQueries({ queryKey: qk.platformDashboard })
    },
  })
}

// ---------------------------------------------------------------- 客户管理

export function useCustomerAccounts(filter: { phone?: string; limit: number; offset: number }) {
  return useQuery({
    queryKey: [...qk.customerAccounts, filter],
    queryFn: ({ signal }) => apiGet<CustomerPage<CustomerAccount>>('/accounts' + toQuery(filter), { signal }),
  })
}

export function usePlatformTenants(filter: { q?: string; status?: 0 | 1; limit: number; offset: number }, enabled = true) {
  return useQuery({
    queryKey: [...qk.platformTenants, filter],
    queryFn: ({ signal }) => apiGet<CustomerPage<PlatformTenantSummary>>('/tenants' + toQuery(filter), { signal }),
    enabled,
  })
}

export function usePlatformTenant(id: string) {
  return useQuery({
    queryKey: qk.platformTenant(id),
    queryFn: ({ signal }) => apiGet<PlatformTenantDetail>(`/tenants/${encodeURIComponent(id)}`, { signal }),
    refetchOnMount: 'always',
    enabled: id !== '',
  })
}

const registrationsPath = (tid: string) => '/tenants/' + encodeURIComponent(tid) + '/mini-program-registrations'

export function useRegistrationSources(tid: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.registrationSources(tid),
    queryFn: ({ signal }) => apiGet<{ items: RegistrationSource[] }>(
      '/tenants/' + encodeURIComponent(tid) + '/mini-program-registration-sources', { signal }),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })
}

export function useRegistrations(tid: string, filter: {
  limit: number; offset: number; keyword: string; kind: string; status: string
}) {
  return useQuery({
    queryKey: [...qk.registrations(tid), filter],
    queryFn: ({ signal }) => apiGet<{ items: RegistrationAttempt[]; total: number }>(
      registrationsPath(tid) + toQuery(filter), { signal }),
    staleTime: 0,
    gcTime: 0,
  })
}

export function useStartRegistration(tid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: RegistrationInput) => apiPost<RegistrationStart>(registrationsPath(tid), body),
    onSettled: () => { void qc.invalidateQueries({ queryKey: qk.registrations(tid) }) },
    gcTime: 0,
  })
}

export function useRegistration(tid: string, id: string) {
  return useQuery({
    queryKey: qk.registration(tid, id),
    enabled: !!id,
    queryFn: ({ signal }) => apiGet<RegistrationAttempt>(registrationsPath(tid) + '/' + encodeURIComponent(id), { signal }),
    // 只轮询本地进度，微信查询由办理人手动触发。离开详情后不保留个人核验链接。
    refetchInterval: ({ state }) => {
      if (state.error || state.data?.can_resume) return false
      return state.data?.status === 'awaiting_confirmation' || state.data?.status === 'processing' ? 4000 : false
    },
    staleTime: 0,
    gcTime: 0,
  })
}

export function useRegistrationAction(tid: string, id: string) {
  const qc = useQueryClient()
  const queryKey = qk.registration(tid, id)
  return useMutation({
    mutationFn: (input: RegistrationAction) => apiPost<RegistrationAttempt>(
      registrationsPath(tid) + '/' + encodeURIComponent(id) + '/' + input.action,
      input.action === 'resolve' ? input.body : undefined),
    onSuccess: async attempt => {
      await qc.cancelQueries({ queryKey })
      // 切换申请后不重新创建带核验链接的详情缓存。
      if (qc.getQueryState(queryKey)) qc.setQueryData(queryKey, attempt)
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey })
      void qc.invalidateQueries({ queryKey: qk.registrations(tid) })
    },
    gcTime: 0,
  })
}

export function usePlatformSettings() {
  return useQuery({
    queryKey: qk.platformSettings,
    queryFn: ({ signal }) => apiGet<PlatformSettings>('/platform/settings', { signal }),
  })
}

export function useUpdateCustomerAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...change }: { id: string } & ({ status: 0 | 1 } | { tenant_quota: number | null })) =>
      apiPatch<null>(`/accounts/${encodeURIComponent(id)}`, change),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.customerAccounts }),
  })
}

export function useCreatePlatformTenant() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; owner_phone: string }) => apiPost<PlatformTenantSummary>('/tenants', body),
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.platformTenants }),
        qc.invalidateQueries({ queryKey: qk.customerAccounts }),
        qc.invalidateQueries({ queryKey: qk.platformDashboard }),
      ])
    },
  })
}

export function useSetDeveloperMode(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (developer_mode: boolean) =>
      apiPut<null>(`/tenants/${encodeURIComponent(id)}/developer-mode`, { developer_mode }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.platformTenant(id) }),
  })
}

export function useUpdatePlatformTenant() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 0 | 1 }) =>
      apiPatch<null>(`/tenants/${encodeURIComponent(id)}`, { status }),
    onSettled: async (_data, _error, { id }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.platformTenants }),
        qc.invalidateQueries({ queryKey: qk.platformTenant(id) }),
      ])
    },
  })
}

// 每次展开都须在服务端写审计，明文只保留在当前显示组件中。
export function requestAccountPhone(accountId: string, signal: AbortSignal) {
  return apiPost<{ phone: string }>(`/accounts/${encodeURIComponent(accountId)}/phone`, undefined, { signal })
}

const AI_AGENTS_PATH = '/platform/ai-agents'
const AI_ASSETS_PATH = '/platform/ai-assets'
const AI_PROVIDERS_PATH = '/platform/ai-providers'
const AI_PRICES_PATH = '/platform/ai-model-prices'
const aiRecordPath = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`

export function useAIAgents() {
  return useQuery({ queryKey: qk.aiAgents, queryFn: ({ signal }) => apiGet<AIAgentList>(AI_AGENTS_PATH, { signal }) })
}

export function useSaveAIAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: AIAgentInput }) => id
      ? apiPut<AIAgent>(aiRecordPath(AI_AGENTS_PATH, id), input)
      : apiPost<AIAgent>(AI_AGENTS_PATH, input),
    onSuccess: () => Promise.all([qk.aiAgents, qk.aiAssets, qk.aiProviders].map(queryKey => qc.invalidateQueries({ queryKey }))),
  })
}

export function useChangeAIAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status?: { enabled: boolean; expected_active_id: string | null } }) => status
      ? apiPut<null>(`${aiRecordPath(AI_AGENTS_PATH, id)}/status`, status)
      : apiDelete<null>(aiRecordPath(AI_AGENTS_PATH, id)),
    onSuccess: () => Promise.all([qk.aiAgents, qk.aiAssets, qk.aiProviders].map(queryKey => qc.invalidateQueries({ queryKey }))),
    onError: (error) => {
      if (error instanceof ApiError && error.code === 409) return qc.invalidateQueries({ queryKey: qk.aiAgents })
    },
  })
}

export function useAIAssets(kind: AIAssetKind, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...qk.aiAssets, kind],
    queryFn: ({ signal }) => apiGet<{ items: AIAsset[] }>(`${AI_ASSETS_PATH}/${kind}`, { signal }),
  })
}

export function useSaveAIAsset(kind: AIAssetKind) {
  const qc = useQueryClient()
  const path = `${AI_ASSETS_PATH}/${kind}`
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input?: { name: string; content: string } }) => {
      if (!input) return apiDelete<null>(aiRecordPath(path, id!))
      return id ? apiPut<AIAsset>(aiRecordPath(path, id), input) : apiPost<AIAsset>(path, input)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [...qk.aiAssets, kind] }),
  })
}

export function useAIProviders(enabled = true) {
  return useQuery({
    enabled,
    queryKey: qk.aiProviders,
    queryFn: ({ signal }) => apiGet<{ items: AIProvider[] }>(AI_PROVIDERS_PATH, { signal }),
  })
}

export function useAIProviderModels(providerId: string) {
  return useQuery({
    enabled: !!providerId,
    queryKey: qk.aiProviderModels(providerId),
    queryFn: ({ signal }) => apiGet<{ items: AIProviderModel[] }>(`${aiRecordPath(AI_PROVIDERS_PATH, providerId)}/models`, { signal }),
  })
}

export function useSaveAIProvider() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input?: AIProviderInput }) => {
      if (!input) return apiDelete<null>(aiRecordPath(AI_PROVIDERS_PATH, id!))
      return id ? apiPut<AIProvider>(aiRecordPath(AI_PROVIDERS_PATH, id), input) : apiPost<AIProvider>(AI_PROVIDERS_PATH, input)
    },
    onSuccess: () => Promise.all([qk.aiProviders, qk.aiAgents, qk.aiBilling].map(queryKey => qc.invalidateQueries({ queryKey }))),
  })
}

export function useAIModelBilling() {
  return useQuery({
    queryKey: qk.aiBilling,
    queryFn: ({ signal }) => apiGet<{ items: AIModel[] }>(`${AI_PRICES_PATH}/billing`, { signal }),
  })
}

export function useAIImageModel() {
  return useQuery({
    queryKey: qk.aiImageModel,
    queryFn: ({ signal }) => apiGet<{ model_id: string | null }>(`${AI_PRICES_PATH}/image-model`, { signal }),
  })
}

export function useSaveAIImageModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (model_id: string | null) => apiPut<{ model_id: string | null }>(`${AI_PRICES_PATH}/image-model`, { model_id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiImageModel }),
  })
}

export function useSaveAIModelBilling() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AIModelBillingInput) => apiPut<AIModel>(`${AI_PRICES_PATH}/billing`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiBilling }),
  })
}

export function useAIModelPrices() {
  return useQuery({
    queryKey: qk.aiPrices,
    queryFn: ({ signal }) => apiGet<{ items: AIPriceVersion[] }>(AI_PRICES_PATH, { signal }),
    refetchInterval: 60_000,
  })
}

export function useSaveAIModelPrice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: AIPriceInput }) => id
      ? apiPut<AIPriceVersion>(`${AI_PRICES_PATH}/${encodeURIComponent(id)}`, input)
      : apiPost<AIPriceVersion>(AI_PRICES_PATH, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiPrices }),
  })
}

export function useDeleteAIModelPrice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiDelete<null>(`${AI_PRICES_PATH}/${encodeURIComponent(id)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiPrices }),
  })
}

const AI_CREDIT_SETTINGS = '/platform/ai-credit-settings'
const aiCreditsPath = (id: string) => '/tenants/' + encodeURIComponent(id) + '/ai-credits'

export function useAICreditSettings() {
  return useQuery({
    queryKey: qk.aiCreditSettings,
    queryFn: ({ signal }) => apiGet<AICreditSettings>(AI_CREDIT_SETTINGS, { signal }),
  })
}

export function useSaveAICreditSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (settings: AICreditSettings) => apiPut<null>(AI_CREDIT_SETTINGS, settings),
    onSuccess: (_, settings) => qc.setQueryData(qk.aiCreditSettings, settings),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.aiCreditSettings }),
  })
}

const accessPath = '/platform/ai-model-access'

export function useAIModelAccess(filter: AIModelAccessFilter, limit: number, offset: number) {
  return useQuery({
    queryKey: [accessPath, filter, limit, offset],
    queryFn: ({ signal }) => apiGet<{ items: AIModelAccess[]; total: number }>(
      accessPath + toQuery({ ...filter, limit, offset }), { signal }),
  })
}

export function useAIModelAccessDetail(id: string) {
  return useQuery({
    queryKey: [accessPath, id],
    queryFn: ({ signal }) => apiGet<AIModelAccessDetail>(accessPath + '/' + encodeURIComponent(id), { signal }),
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}

const AI_USAGE_PATH = '/platform/ai-usage'

export function useAIUsageOptions(range: AIUsageRange) {
  return useQuery({
    queryKey: [...qk.aiUsage, 'options', range],
    queryFn: ({ signal }) => apiGet<AIUsageOptions>(AI_USAGE_PATH + '/options' + toQuery({ ...range }), { signal }),
  })
}

export function useAIUsageRecords(filter: AIUsageFilter, limit: number, offset: number) {
  return useQuery({
    queryKey: [...qk.aiUsage, 'records', filter, limit, offset],
    queryFn: ({ signal }) => apiGet<AIUsagePage>(AI_USAGE_PATH + toQuery({ ...filter, limit, offset }), { signal }),
  })
}

export function useAIUsageRecord(id: string | null) {
  return useQuery({
    queryKey: [...qk.aiUsage, 'record', id],
    queryFn: ({ signal }) => apiGet<AIUsageRecord>(`${AI_USAGE_PATH}/${encodeURIComponent(id ?? '')}`, { signal }),
    enabled: id !== null,
  })
}

export function useAIUsageAnalysis(filter: AIUsageFilter, group: AIUsageGroup) {
  return useQuery({
    queryKey: [...qk.aiUsage, 'analysis', filter, group],
    queryFn: ({ signal }) => apiGet<AIUsageAnalysis>(AI_USAGE_PATH + '/analysis' + toQuery({ ...filter, group }), { signal }),
  })
}

export function useAICredits(id: string, kind: string, offset: number, limit: number) {
  return useQuery({
    queryKey: [...qk.aiCredits(id), kind, offset, limit],
    queryFn: ({ signal }) => apiGet<AICreditPage>(aiCreditsPath(id) + toQuery({ kind, offset, limit }), { signal }),
  })
}

export function useAdjustAICredits(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { points: string; reason: string; request_key: string }) =>
      apiPost(aiCreditsPath(id) + '/adjustments', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiCredits(id) }),
  })
}

export function useReconcileAICredits(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ entry, ...body }: { entry: string; reason: string } & ({ usage: AICreditStageUsage[] } | { release: true })) =>
      apiPost<null>(aiCreditsPath(id) + '/' + encodeURIComponent(entry) + '/reconcile', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.aiCredits(id) }),
  })
}

function profilePath(appid: string, official = false) {
  return `/authorizers/${encodeURIComponent(appid)}${official ? '/oa' : ''}/basic-info`
}

export function useMPProfile(appid: string, official: boolean, tid: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: qk.mpProfile(appid, official),
    queryFn: async () => {
      const data = await apiGet<MPProfile>(profilePath(appid, official))
      const identity = {
        ...(data.nickname && { nick_name: data.nickname }),
        ...(data.head_image_info?.head_image_url && { head_img: data.head_image_info.head_image_url }),
      }
      qc.setQueryData<AuthorizerDetail>(qk.authorizer(appid), account => account && ({ ...account, ...identity }))
      qc.setQueryData<PlatformTenantDetail>(qk.platformTenant(tid), tenant => tenant && ({
        ...tenant, authorizers: tenant.authorizers.map(row => row.appid === appid ? { ...row, ...identity } : row),
      }))
      return data
    },
    refetchOnMount: 'always',
  })
}

export function useMPSearch(appid: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: qk.mpSearch(appid),
    queryFn: () => apiGet<{ searchable: boolean }>(profilePath(appid) + '/search'),
  })
}

export function useMPSetSearch(appid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (searchable: boolean) => apiPost<null>(profilePath(appid) + '/search', { searchable }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.mpSearch(appid) }),
  })
}

export function useMPCheckName(appid: string) {
  return useMutation({
    mutationFn: (nick_name: string) =>
      apiPost<{ hit_condition: boolean; wording: string }>(profilePath(appid) + '/check-name', { nick_name }),
  })
}

export function useMPSaveProfile(appid: string, official: boolean) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { signature: string } | { avatar: HTMLCanvasElement } | { name: FormData }) => {
      const path = profilePath(appid, official)
      if ('signature' in input) return apiPost<null>(path + '/signature', input)
      if ('name' in input) return apiPost<{ pending: boolean; wording?: string }>(path + '/name', input.name)
      const blob = await new Promise<Blob | null>(resolve => input.avatar.toBlob(resolve, 'image/png'))
      if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('头像导出失败，请更换图片。')
      const form = new FormData()
      form.append('file', blob, 'avatar.png')
      return apiPost<null>(path + '/avatar', form)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.mpProfile(appid, official) }),
  })
}

// 账号归属来自页面，查进度、字典、上传与写操作都须传入。资料库则始终属于整个空间。
function filingPath(tid: string, appid: string, suffix = '', params: Record<string, string | number> = {}) {
  return '/authorizers/' + encodeURIComponent(appid) + '/filing' + suffix + toQuery({ tenant_id: tid, ...params })
}
const materialPath = (tid: string) => '/tenants/' + encodeURIComponent(tid) + '/filing-materials'

export function useFilingOverview(tid: string, appid: string, review?: Draft) {
  return useQuery({
    queryKey: [...qk.filing(tid, appid), 'overview', review?.id, review?.revision],
    queryFn: ({ signal }) => apiGet<Overview>(filingPath(tid, appid), { signal }),
    gcTime: 0, staleTime: 0, refetchOnReconnect: false,
  })
}

export function useFilingDetail(tid: string, appid: string, id: string) {
  return useQuery({
    queryKey: [...qk.filing(tid, appid), 'applications', id],
    queryFn: ({ signal }) => apiGet<Progress>(filingPath(tid, appid, '/applications/' + id), { signal }),
    enabled: !!id, gcTime: 0, staleTime: 0,
  })
}

export function useFilingDictionaries(tid: string, appid: string, keys: (keyof Dictionaries)[]) {
  const results = useQueries({
    queries: keys.map(key => ({
      queryKey: [...qk.filing(tid, appid), 'options', key],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        apiGet<Dictionaries[typeof key]>(filingPath(tid, appid, '/options', { key }), { signal }),
      gcTime: 0,
    })),
  })
  const data: Partial<Dictionaries> = Object.fromEntries(results.map((result, i) => [keys[i], result.data ?? []]))
  return { data, pending: results.some(q => q.isPending), failure: results.find(q => q.isError) }
}

type DraftInput = Pick<Draft, 'id' | 'revision' | 'kind' | 'step' | 'form'> & { ownership?: string; reuse?: Refs; remove?: string[] }
type ActionInput = Pick<Draft, 'id' | 'revision'> & { action: string; confirm?: boolean; evidence?: string }

export function useFilingActions(tid: string, appid: string) {
  const client = useQueryClient()
  const queryKey = qk.filing(tid, appid)
  // 编辑时只标记失效，避免用另一端的快照覆盖当前输入。退出或失败后由办理页主动核对进度。
  const onSettled = () => client.invalidateQueries({ queryKey: [...queryKey, 'overview'], refetchType: 'none' })
  const refresh = useMutation({
    mutationFn: () => apiPost<Overview>(filingPath(tid, appid, '/refresh')),
    onSettled, gcTime: 0,
  })
  const save = useMutation({
    mutationFn: ({ body, signal }: { body: DraftInput; signal?: AbortSignal }) =>
      apiPost<Draft>(filingPath(tid, appid, '/draft'), body, { signal }),
    onSettled, gcTime: 0,
  })
  const discard = useMutation({
    mutationFn: ({ id, revision }: Progress) => apiDelete(filingPath(tid, appid, '/draft/' + id, { revision })),
    onSettled, gcTime: 0,
  })
  const act = useMutation({
    mutationFn: (input: ActionInput) => apiPost<Progress>(filingPath(tid, appid, '/actions'), input),
    onSettled, gcTime: 0,
  })
  return { refresh: refresh.mutateAsync, save: save.mutateAsync, discard: discard.mutateAsync, act: act.mutateAsync,
    latest: (signal: AbortSignal) => apiGet<Overview>(filingPath(tid, appid), { signal }) }
}

export function useFilingMaterials(tid: string, filter: Record<string, string | number>) {
  return useQuery({
    queryKey: [...qk.materials(tid), 'list', filter],
    queryFn: ({ signal }) => apiGet<{ items: Material[]; total: number }>(materialPath(tid) + toQuery(filter), { signal }),
    gcTime: 0, staleTime: 0,
  })
}

export function useFilingMaterial(tid: string, id: string) {
  return useQuery({
    queryKey: [...qk.materials(tid), 'detail', id],
    queryFn: ({ signal }) => apiGet<Material>(materialPath(tid) + '/' + id, { signal }),
    gcTime: 0, staleTime: 0,
  })
}

export function useAddFilingMaterial(tid: string, appid?: string) {
  const client = useQueryClient()
  const onSettled = () => client.invalidateQueries({ queryKey: qk.materials(tid) })
  const add = useMutation({
    mutationFn: ({ slot, form, signal }: { slot: string; form: CombinedData; signal: AbortSignal }) =>
      apiPost<Material>(materialPath(tid), { slot, form }, { signal }),
    onSettled, gcTime: 0,
  })
  const upload = useMutation({
    mutationFn: async ({ slot, file, draft, signal }: { slot: string; file: File; draft?: Draft; signal: AbortSignal }) => {
      const path = (suffix: string) => appid ? filingPath(tid, appid, suffix) : materialPath(tid) + suffix
      const target = draft ? { slot, id: draft.id, revision: draft.revision } : { slot }
      const token = await apiPost<UploadForm>(path('/upload-token'),
        { ...target, name: file.name, content_type: file.type, size: file.size }, { signal })
      signal.throwIfAborted()
      const key = await uploadFile(token, file, signal)
      signal.throwIfAborted()
      return apiPost<Material>(path('/upload-confirm'), { ...target, key, ticket: token.ticket }, { signal })
    },
    onSettled, gcTime: 0,
  })
  return { upload: upload.mutateAsync, add: add.mutateAsync }
}

// 微信两类域名共用一把锁。读写串行，前一次失败不阻塞下一次。
let domainQueue = Promise.resolve()
function serialDomainRequest<T>(request: () => Promise<T>) {
  const next = domainQueue.then(request)
  domainQueue = next.then(() => undefined, () => undefined)
  return next
}

function normalizeComponentDomains(data: ComponentDomains): ComponentDomains {
  const normalize = (list: string[] | null) => list && [...new Set(list.map(domain => domain.toLowerCase()))]
  return { ...data, testing: normalize(data.testing), published: normalize(data.published) }
}

export function useComponentDomains(kind: DomainKind, enabled = true) {
  return useQuery({
    queryKey: qk.componentDomains(kind),
    enabled,
    staleTime: 0,
    refetchOnReconnect: false,
    queryFn: () => serialDomainRequest(() => apiGet<ComponentDomains>(`/platform/domains/${kind}`))
      .then(normalizeComponentDomains),
  })
}

export function useChangeComponentDomains(kind: DomainKind) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: ComponentDomainChange) =>
      serialDomainRequest(() => apiPost<ComponentDomains>(`/platform/domains/${kind}`, input))
        .then(normalizeComponentDomains),
    onSuccess: data => client.setQueryData(qk.componentDomains(kind), data),
    onSettled: () => client.invalidateQueries({ queryKey: qk.componentDomains(kind), refetchType: 'none' }),
  })
}

export function usePublishComponentDomains() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: DomainPublishInput) =>
      serialDomainRequest(() => apiPost<DomainPublishResult>('/platform/domains/publish', input)),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: qk.componentDomains('server') })
      await client.invalidateQueries({ queryKey: qk.componentDomains('business') })
    },
  })
}

export function getDomainConfirmFile() {
  return apiGet<{ file_name: string; file_content: string }>('/platform/domains/business/confirm-file')
}

export function useNotificationList<K extends keyof NotificationLists>(
  scope: NotificationScope, path: K,
  filters: Record<string, string | number | undefined> = {}, enabled = true,
) {
  return useQuery({
    queryKey: qk.notifications(scope, path, filters),
    queryFn: async ({ signal }) => readList(path, await apiGet(notificationPath(scope, path, filters), { signal })),
    enabled,
    retry: false,
    gcTime: 0,
  })
}

export function useNotificationWrite(scope: NotificationScope, path: 'templates' | 'templates/delete' | 'test-send') {
  const client = useQueryClient()
  return useMutation({
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async (body: object) => {
      const result = await apiPost<{ template_id?: string; accepted?: boolean; msgid?: string } | null>(
        notificationPath(scope, path), body, { redirect: 'error', signal: AbortSignal.timeout(30000) },
      )
      if (path === 'templates' && typeof result?.template_id === 'string' && result.template_id.trim()) {
        return result.template_id
      }
      if (path === 'test-send' && result?.accepted === true &&
          (result.msgid === undefined || typeof result.msgid === 'string')) return result.msgid
      if (path === 'templates/delete' && (scope.kind === 'mp_subscribe' ? result === null :
          result && typeof result === 'object' && !Array.isArray(result) && !Object.keys(result).length)) return
      throw new Error('结果未知')
    },
    onSettled: () => {
      if (path !== 'test-send') void client.invalidateQueries({ queryKey: qk.notifications(scope, 'templates') })
    },
  })
}
