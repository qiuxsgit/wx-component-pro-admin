/**
 * `/api/admin/v1` 的响应类型。字段名与服务端逐字段显式构造的 JSON 一一对应，
 * 因此这里刻意保留下划线命名 —— 改成驼峰就得多一层映射，而那层映射是纯粹的
 * 出错机会（服务端加字段时前端静默丢字段）。
 *
 * [重要] 服务端有一条铁律：任何端点都不返回 token，也不返回服务商三项密钥。
 * 这里**不应该**出现任何 *_token / *_secret / encoding_aes_key 字段；
 * 若哪天出现了，先去看服务端是不是漏了那条铁律。
 */

/** 时间一律是 RFC3339 字符串；可空的时间列为 null。 */
export type IsoTime = string

export interface MCPPermission {
  group: string
  label: string
  key: string
  requires: string[]
  tools: string[]
}

export interface MCPApprovalView {
  approval: {
    id: string
    tool: string
    token_id: string
    request_id: string
    label: string
    impact: string
    expires_at: IsoTime
    params: Record<string, unknown>
  }
  current: Record<string, unknown>
  revision: string
}

export interface MCPToken {
  id: string
  label: string
  fingerprint: string
  permissions: string[]
  ver: number
  created_by: string
  created_at: IsoTime
  expires_at: IsoTime | null
  last_used_at: IsoTime | null
  revoked_at: IsoTime | null
  status: 'active' | 'expired' | 'revoked'
}

export interface MCPTokenCreateInput {
  label: string
  permissions: string[]
  expires_at: IsoTime | null
}

export type MCPTokenCreateResult = MCPToken & { secret: string }

export interface SetupStatus {
  initialized: boolean
}

export type AdminRole = 'owner' | 'admin'

export interface AuthIdentity {
  username: string
  role: AdminRole
}

export interface PlatformAdminUser extends AuthIdentity {
  id: string
  status: 0 | 1
  last_login_at: IsoTime | null
  last_login_ip: string
  created_at: IsoTime
  updated_at: IsoTime
}

export interface CustomerPage<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface CustomerAccount {
  account_id: string
  phone: string
  nickname: string
  status: 0 | 1
  tenant_quota: number | null
  last_login_at: IsoTime | null
  created_at: IsoTime
  updated_at: IsoTime
}

export interface PlatformTenantSummary {
  tenant_id: string
  name: string
  status: 0 | 1
  owner_account_id: string
  owner_phone: string
  creator_account_id: string | null
  created_at: IsoTime
  updated_at: IsoTime
}

export interface PlatformTenantDetail extends PlatformTenantSummary {
  developer_mode: boolean
  members: Array<{ account_id: string; phone: string; role: string; created_at: IsoTime }>
  authorizers: Array<AuthorizerSummary & { service_type: number }>
  role_permissions: { admin: string[]; user: string[] }
}

export interface RegistrationSource {
  appid: string
  nick_name: string
  service_type: number
}

export type RegistrationInput =
  | { kind: 'enterprise'; name: string; code_type: 1 | 2 | 3; code: string; legal_persona_name: string; legal_persona_wechat: string }
  | { kind: 'personal'; wxuser: string }
  | { kind: 'official'; source_appid: string; return_origin: string; acknowledge_attempt_id?: string }

export type RegistrationKind = RegistrationInput['kind']

export interface RegistrationAttempt {
  id: string
  kind: RegistrationKind
  source_appid?: string
  source_name: string
  actor_name: string
  status: 'awaiting_confirmation' | 'processing' | 'succeeded' | 'partial' | 'failed' | 'expired' | 'cancelled' | 'unknown'
  verification: 'unknown' | 'unverified' | 'verified'
  created_at: IsoTime
  expires_at: IsoTime
  appid?: string
  recovery?: 'authorize_existing' | 'contact_platform'
  message?: string
  request_id?: string
  authorize_url?: string
  can_resume?: boolean
  events?: Array<{ created_at: IsoTime; actor_name: string; message: string }>
}

export type RegistrationStart =
  | { attempt: RegistrationAttempt; url?: string }
  | { conflict: { kind: 'active' | 'review_required'; attempt_id: string; own_attempt?: boolean } }

export type RegistrationAction =
  | { action: 'refresh' | 'cancel' | 'resume' }
  | { action: 'resolve'; body: { created: boolean; appid?: string; evidence: string } }

export interface PlatformSettings {
  tenant_quota_default: number
  sms_daily_limit: number
}

export interface AuthorizerSummary {
  appid: string
  /** 1=公众号 2=小程序 */
  account_type: number
  nick_name: string
  head_img: string
  /** 0=已失效（需商户重新授权） 1=授权中 */
  auth_status: number
}

export interface AuthorizerDetail extends AuthorizerSummary {
  user_name: string
  alias: string
  principal_name: string
  service_type: number
  verify_type: number
  authorized_at: IsoTime | null
  unauthorized_at: IsoTime | null
  created_at: IsoTime
  updated_at: IsoTime
}

export interface AuthorizerFuncInfo {
  appid: string
  func_ids: number[]
}

export interface PlatformStatus {
  initialized: boolean
  component_appid: string
  /** component_secret.updated_at，即最近一次收到 ticket 推送的时刻。 */
  ticket_received_at: IsoTime | null
  /** 超过 20 分钟没收到推送即为 true（微信每 10 分钟一推，给了一倍余量）。 */
  ticket_stale: boolean
  component_token_expires_at: IsoTime | null
  db_ok: boolean
  cache_ok: boolean
}

export type DashboardDays = 7 | 30

export interface DashboardCounts {
  users: number
  workspaces: number
  authorizers: number
}

export interface DashboardData {
  totals: DashboardCounts
  account_types: {
    mini_programs: number
    mini_games: number
    official_accounts: number
    service_accounts: number
    unknown: number
  }
  series: Array<DashboardCounts & { date: string }>
}

/**
 * 人工作废令牌并重新取号的结果。
 *
 * 只有过期时刻 —— 服务端那两个端点在 Registry 的签名层面就拿不到令牌值。
 * 这里要是哪天多出一个 `*_token` 字段，先去查服务端是不是漏了那条铁律。
 */
export interface TokenRefreshResult {
  expires_at: IsoTime
}

export interface CallbackEvent {
  /** [重要] 字符串。服务端是 BIGINT，超出 JS 安全整数范围，禁止 Number()。 */
  id: string
  /** 1=服务商全局 2=授权方 */
  source: number
  authorizer_appid: string
  info_type: string
  msg_type: string
  /** 0=已接收 1=处理成功 2=处理失败 3=已跳过（明确决定不处理） */
  process_status: number
  /**
   * 处理错误。
   *
   * [重要] `process_status === 3` 时这一格存的**不是错误，是决策理由**
   * （「未注册的回调类型: …」/「授权方 … 未配置事件下推地址」/「… 的事件下推已停用」）。
   * 界面上不要把它一律染成红色。
   */
  process_error: string
  received_at: IsoTime
}

export interface CallbackEventDetail extends CallbackEvent {
  idempotency_key: string
  /** [重要] 全量解密内容，含 ticket 等凭据。界面上要标明这一点。 */
  payload: string
}

export interface CallbackEventPage {
  items: CallbackEvent[]
  total: number
  limit: number
  offset: number
}

export interface CallbackEventFilter {
  info_type?: string
  authorizer_appid?: string
  /** 0/1/2/3，不传即不过滤。 */
  status?: number
  limit?: number
  offset?: number
}

// ---------------------------------------------------------------- 令牌申请审计

/**
 * 一条令牌申请审计流水。
 *
 * [重要] 这里**没有也不该有**任何令牌值字段。哪天多出 `*_token`，
 * 先去查服务端是不是漏了「任何端点都不返回 token」那条铁律。
 */
export interface TokenAuditItem {
  /** [重要] 字符串。服务端是 BIGINT，超出 JS 安全整数范围，禁止 Number()。 */
  id: string
  /** X-Caller 头 / 管理员用户名 / `system`；下游未带头时为 `unknown`。 */
  caller: string
  /** 1=下游服务 2=管理员 3=本服务自身 */
  caller_kind: number
  client_ip: string
  user_agent: string
  /** 1=服务商令牌 2=授权方令牌 */
  token_kind: number
  /** 令牌归属账号：授权方 appid，或服务商自身 appid。 */
  target_appid: string
  /** 1=取用 2=人工作废重取 3=向微信取号 */
  action: number
  /**
   * 0 成功。非 0 时按来源解释：`/inner` 是 1001-1004，管理端是 HTTP 状态码，
   * 取号失败是 1，-1 是结果未知（handler panic）。
   *
   * [重要] 界面上只分成败两档，不要试图逐码翻译 —— 它们分属三套命名空间，
   * 具体原因看 `fail_reason`。
   */
  result_code: number
  fail_reason: string
  request_id: string
  created_at: string
}

export interface TokenAuditPage {
  items: TokenAuditItem[]
  total: number
  limit: number
  offset: number
  /**
   * 服务端实际生效的时间段。
   *
   * [重要] 不传 start/end 时服务端会补一个默认窗口（最近 24 小时），
   * **不传不等于查全表**。界面必须把这两个值显示出来，否则使用者
   * 会以为自己看的是全量数据。
   */
  start: string
  end: string
}

export interface TokenAuditFilter {
  caller?: string
  target_appid?: string
  /** 1/2，不传即不过滤。 */
  token_kind?: number
  /** 1/2/3，不传即不过滤。 */
  action?: number
  /** 'ok' | 'failed'，不传即不过滤。服务端只收这两档。 */
  result?: string
  /** RFC3339。不传由服务端补默认窗口。 */
  start?: string
  end?: string
  limit?: number
  offset?: number
}

// ---------------------------------------------------------------- 授权方事件下推

/**
 * 一个授权方的事件下推配置。
 *
 * [重要] `secret_masked` 是掩码（`wxc_ep_9f2b••••••••3c7a`），任何 GET 只出它。
 * 明文密钥走**另一个字段名** `secret`，只在服务端生成它的那一次响应里出现
 * （首次 PUT 创建 / POST 重置），见 `EndpointSaveResult`。
 *
 * 这与「服务端任何端点都不返回 token」那条铁律不冲突：那条针对**微信凭据**
 * （微信签发、本服务只是持有者、另有获取途径）；这个密钥由本服务生成、签发给下游，
 * 一次性展示是它唯一的分发方式。
 */
export interface AuthorizerEndpoint {
  authorizer_appid: string
  url: string
  secret_masked: string
  enabled: boolean
  created_at: IsoTime
  updated_at: IsoTime
}

/**
 * 保存下推配置的结果。
 *
 * `secret` **只在首次创建时存在这个键**（不是空串，是没有这个键）——
 * 页面据此决定要不要展开那块「关闭后无法再次查看」的明文卡片。
 */
export interface EndpointSaveResult extends AuthorizerEndpoint {
  secret?: string
}

/** 重置密钥的结果。明文只此一次。 */
export interface EndpointSecretResult {
  secret: string
  secret_masked: string
}

export interface SetupCompleteInput {
  wechat_callback_origin: string
  username: string
  password: string
  component_appid: string
  app_secret: string
  token: string
  encoding_aes_key: string
}

// ---------------------------------------------------------------- 代小程序开发

/**
 * 版本所处的阶段。
 *
 * `committed` 且 `audit_id !== '0'` 表示审核撤回后退回体验版。
 */
export type MPStage =
  | 'committed'
  | 'auditing'
  | 'audit_ok'
  | 'audit_expired'
  | 'audit_fail'
  | 'released'
  | 'superseded'

export type AutoReleaseStatus = 'none' | 'running' | 'success' | 'failed'

export interface MPVersion {
  /** [重要] 字符串。服务端是 BIGINT，禁止 Number()。 */
  id: string
  authorizer_appid: string
  template_id: string
  user_version: string
  user_desc: string
  ext_json: string
  stage: MPStage
  /** '0' 表示未提审过。 */
  audit_id: string
  audit_reason: string
  /** 驳回截图的 media_id，微信用 | 分隔。 */
  audit_screenshot: string
  /** 旧版接口缺少此字段时，不根据原始素材 ID 推测可见性。 */
  audit_screenshot_count?: number
  auto_release: boolean
  auto_release_status: AutoReleaseStatus
  auto_release_error: string
  note: string
  committed_at: IsoTime | null
  audited_at: IsoTime | null
  released_at: IsoTime | null
  created_at: IsoTime
  updated_at: IsoTime
}

export interface MPAuditScreenshot {
  position: number
  status: 'pending' | 'ready' | 'failed'
  preview_url?: string
  fetch_url?: string
}

/** 任一槽位为 null 表示该栏为空。 */
export interface MPSlots {
  trial: MPVersion | null
  auditing: MPVersion | null
  approved: MPVersion | null
  released: MPVersion | null
}

export interface MPVersionPage {
  items: MPVersion[]
  total: number
  limit: number
  offset: number
}

export interface HistoryVersion {
  user_version: string
  user_desc: string
  /** 秒级时间戳。 */
  commit_time: number
}

export interface MPAuditStatus {
  audit_id: string
  /** 0 成功 / 1 驳回 / 2 审核中 / 3 已撤回 / 4 延后。**0 是成功不是未开始。** */
  status: number
  reason: string
  screenshot: string
  user_version: string
}

export interface MPSyncResult {
  audit_applied: boolean
  audit: MPAuditStatus | null
  history_versions: HistoryVersion[]
}

export interface BusinessDomains {
  configured: string[] | null
  effective: string[] | null
}

export interface Domains {
  requestdomain: string[]
  wsrequestdomain: string[]
  uploaddomain: string[]
  downloaddomain: string[]
}

/** 微信保存的服务商配置和微信返回的生效域名。 */
export interface DomainSettings {
  configured: Domains | null
  effective: Domains | null
}

export interface PrivacyOwnerSetting {
  contact_email: string
  contact_phone: string
  contact_qq: string
  contact_weixin: string
  ext_file_media_id: string
  notice_method: string
  store_expire_timestamp: string
}

export interface PrivacySettingItem {
  privacy_key: string
  privacy_text: string
  privacy_label: string
}

export type PrivacyVersion = 1 | 2

export interface PrivacySetting {
  /** 0 表示小程序还没上传过代码，此时 privacy_list 必然为空。 */
  code_exist: number
  privacy_list: string[]
  privacy_desc?: { privacy_key: string; privacy_desc: string }[]
  setting_list: PrivacySettingItem[]
  update_time: number
  owner_setting: PrivacyOwnerSetting
}

export interface TemplateDraft {
  draft_id: string
  user_version: string
  user_desc: string
  create_time: number
  developer: string
  source_miniprogram: string
  source_miniprogram_appid: string
}

export type TemplateVisibility = 1 | 2

export interface TemplateProject {
  source_appids: string[]
  project_id: string
  name: string
  visibility: TemplateVisibility
  tenants: { tenant_id: string; name: string }[]
  template_count: number
}

export interface TemplateProjectScopeInput {
  source_appids: string[]
  visibility: TemplateVisibility
  tenant_ids: string[]
}

export interface TemplateImport {
  import_id: string
  draft_id: string
  template_id: string | null
  user_version: string
  template_type: 0 | 1
  project_id: string
  project?: TemplateProject
  status: 'bound' | 'pending'
  wechat_confirmed: boolean
  can_close: boolean
  candidates?: CodeTemplate[]
}

export interface CodeTemplate {
  template_id: string
  user_version: string
  user_desc: string
  create_time: number
  developer: string
  /** 0 普通模板 / 1 标准模板。 */
  template_type: number
  audit_status: number
  reason: string
  source_miniprogram: string
  source_miniprogram_appid: string
  project: TemplateProject | null
}

// ---------------------------------------------------------------- 平台

export interface ReconcileGroup {
  /** 服务端给的标签文案，前端原样显示——四类里有两类语义相反，不许改写。 */
  label: string
  items: string[]
}

export interface ReconcileBackfillFailure {
  appid: string
  /** 失败原因原文（微信 errcode+errmsg 或本地库错误）。这条路径全程不碰凭据。 */
  reason: string
}

/** 对账顺带做的账号信息补齐结果。`performed` 为 false 表示这次是只读对账。 */
export interface ReconcileBackfill {
  performed: boolean
  refreshed: string[]
  failed: ReconcileBackfillFailure[]
  /** 微信侧查不到的账号：拉必失败，所以不去拉。与 `verify` 指向同一批。 */
  skipped: string[]
}

export interface ReconcileReport {
  wx_total: number
  local_credential_total: number
  local_profile_total: number
  both: number
  /** 微信有、本地无凭据：**必须让商户重新授权**，且补不回。 */
  need_reauth: ReconcileGroup
  /** 本地有凭据、微信侧无：可能已取消授权但事件丢失。 */
  verify: ReconcileGroup
  /** 凭据完好、只缺账号信息：**不需要商户做任何事**。 */
  missing_profile: ReconcileGroup
  /**
   * 补齐结果。**这个端点会写库**：对完账顺手把两侧都有的账号从微信拉成最新
   * （昵称/头像/主体/认证类型/权限集/原文快照），所以调用后账号列表要作废重取。
   */
  backfill: ReconcileBackfill
}

export interface SmsProviderSettings {
  provider: string
  enabled: boolean
  access_key_id_configured: boolean
  access_key_secret_configured: boolean
  sign_name: string
  template_code: string
}

export interface SmsProvidersSettings {
  providers: SmsProviderSettings[]
}

export interface SystemSetting {
  key: string
  value?: string
  remark: string
  secret: boolean
  configured: boolean
}

export interface SystemSettings {
  items: SystemSetting[]
}

export interface PublicSite {
  public_url?: string
  icp_number?: string
  icp_url?: string
  police_number?: string
  police_url?: string
  police_icon_url?: string | null
  has_cases?: boolean
  wechat_name: string
  wechat_guide: string
  wechat_qrcode_url: string | null
  console_url: string
  platform_name: string
  icon_url: string | null
}

export interface PublicSiteSettings extends PublicSite {
  police_icon_file_id?: string
  wechat_qrcode_file_id: string
  icon_file_id: string
}

export interface PublicSiteUpdate {
  icp_number?: string
  icp_url?: string
  police_number?: string
  police_url?: string
  police_icon_file_id?: string
  police_icon_upload_ticket?: string
  wechat_name?: string
  wechat_guide?: string
  wechat_qrcode_file_id?: string
  wechat_qrcode_upload_ticket?: string
  console_url?: string
  platform_name?: string
  icon_file_id?: string
  icon_upload_ticket?: string
}

export interface SiteImage {
  file_id: string
  url: string | null
}

export interface SiteUpload {
  file_id: string
  upload_ticket?: string
}

export interface SiteCase {
  id: string
  name: string
  label: string
  description: string
  published: boolean
  screenshots: SiteImage[]
  qrcode: SiteImage | null
}

export interface SiteCaseSave {
  name: string
  label: string
  description: string
  screenshots: SiteUpload[]
  qrcode: SiteUpload | null
}

export type FileStorage = {
  provider: 'gfs' | 'oss'
  configured?: boolean
  url?: string
  app_id?: string
  secret?: string
  region?: string
  bucket?: string
  access_key_id?: string
  domain?: string
  prefix?: string
  internal?: boolean
}

export interface UploadForm {
  provider: FileStorage['provider']
  url: string
  fields: Record<string, string>
  ticket: string
}

export interface SmsProvidersUpdate {
  providers: {
    provider: string
    enabled: boolean
    access_key_id?: string
    access_key_secret?: string
    sign_name: string
    template_code: string
  }[]
}

export type AIAssetKind = 'persona' | 'work' | 'rule' | 'skill' | 'common' | 'output' | 'tool' | 'scene'
export type AIAgentRole = 'chat' | 'write' | 'format' | 'continue' | 'review'

export interface AIAsset {
  id: string
  kind: AIAssetKind
  name: string
  content: string
  references: number
}

export interface AIProvider {
  id: string
  name: string
  base_url: string
  protocol: string
  key_configured: boolean
  references: number
}

export type AIProviderInput = Pick<AIProvider, 'name' | 'base_url' | 'protocol'> & {
  api_key: string
}

export interface AIProviderModel {
  id: string
  display_name: string
}

export interface AIModelChoice {
  provider_id: string
  model: string
  model_name: string
}

export interface AIAgentInput extends AIModelChoice {
  name: string
  role: AIAgentRole
  persona_id: string
  work_id: string
  rule_ids: string[]
  skill_ids: string[]
}

export interface AIAgent extends AIAgentInput {
  id: string
  provider_name: string
  enabled: boolean
}

export interface AIAgentList {
  items: AIAgent[]
  roles: { role: AIAgentRole; name: string; active_id: string | null }[]
}

export type AIImageAdapter = '' | 'openai' | 'seedream' | 'toapis'

export interface AIModelBillingInput extends AIModelChoice {
  image_adapter?: AIImageAdapter
  markup: string
}

export interface AIModel extends AIModelBillingInput {
  image_adapter: AIImageAdapter
  id: string
  provider_name: string
}

export interface AIPriceRates {
  input_miss_cost: string
  input_hit_cost: string
  output_cost: string
  first_image_cost?: string
  input_image_cost?: string
  output_image_cost?: string
  text_input_cost?: string
  image_input_cost?: string
  cached_text_input_cost?: string
  cached_image_input_cost?: string
  text_output_cost?: string
  image_output_cost?: string
}

export type AIPriceMeter = 'text_token' | 'image_count' | 'image_token'
export type AIPriceTiming = 'start' | 'finish'
export interface AIPriceRange { min?: number; max?: number }
export interface AIPriceTier extends AIPriceRates {
  service_tier?: string
  date?: string
  weekdays?: number
  start_min?: number
  end_min?: number
  input?: AIPriceRange
  output?: AIPriceRange
  pixels?: AIPriceRange
}

export interface AIImageLimit {
  width: number
  height: number
  quality: string
  input_tokens: number
  output_tokens: number
}

export interface AIPriceWindow extends AIPriceRates {
  weekdays: number
  start_min: number
  end_min: number
  remark: string
}

export interface AIPriceInput extends AIPriceRates {
  model_id: string
  effective_at: string
  windows: AIPriceWindow[]
  enabled: boolean
  remark: string
  meter?: AIPriceMeter
  rated_at?: AIPriceTiming
  service_tier?: string
  tiers?: AIPriceTier[]
  image_limits?: AIImageLimit[]
}

export interface AIPriceVersion extends AIPriceInput {
  id: string
  is_current: boolean
  active_window: number | null
}

export interface AICreditSettings {
  enabled: boolean
  point_value: string
}

export type AIUsageGroup = 'agent' | 'workspace' | 'user'
export type AIUsageSource = 'official' | 'estimated' | 'unknown' | 'reconciled'

export interface AIUsageRange {
  start: string
  end: string
}

export interface AIUsageFilter extends AIUsageRange {
  workspace_id?: string
  user_id?: string
  agent_id?: string
  model?: string
  source?: AIUsageSource
}

export interface AIModelAccessFilter extends AIUsageRange {
  workspace_id?: string
  user_id?: string
  model?: string
  state?: string
  request?: string
}

export interface AIModelAccess extends Omit<AIUsageIdentity, 'agent_id'> {
  id: string
  appid: string
  operation: string
  model: string
  provider_name: string
  run_key: string
  round_no: number
  request_id: string
  client_request_id: string
  started_at: string
  duration_ms: number
  method: string
  http_status: number
  state: 'success' | 'failed' | 'timeout' | 'canceled'
  truncated: boolean
}

export interface AIModelAccessDetail {
  endpoint: string
  request_body?: string
  response_body?: string
  failure?: string
}

export interface AIUsageOption {
  id: string
  name: string
}

export interface AIUsageOptions {
  workspaces: AIUsageOption[]
  users: AIUsageOption[]
  agents: AIUsageOption[]
  models: AIUsageOption[]
}

export interface AIUsageTokens {
  input_tokens: string | null
  output_tokens: string | null
  cache_hit_tokens: string | null
  output_images: string | null
}

interface AIUsageIdentity {
  workspace_id: string
  workspace_name: string
  user_id: string
  user_name: string
  agent_id: string
  agent_name: string
}

export interface AIUsageRecord extends AIUsageTokens, AIUsageIdentity {
  id: string
  provider_id: string
  provider_name: string
  model: string
  operation: string
  round_no: number
  run_key: string
  started_at: string
  finished_at: string | null
  request_id: string
  source: AIUsageSource
  cost: string | null
  cache_miss_tokens: string | null
  reasoning_tokens: string | null
  input_images: string | null
  markup: string | null
  quote: (AICreditStage['quote'] & { effective_at?: string }) | null
  state: 'running' | 'pending' | 'settled' | 'released' | 'disabled' | 'interrupted'
  credit_id: string | null
  charged_points: string | null
}

export interface AIUsagePage {
  items: AIUsageRecord[]
  total: number
}

export interface AIUsageMetrics extends AIUsageTokens {
  calls: number
  unknown_count: number
  input_count: number
  output_count: number
  cache_hit_count: number
  cost: string | null
  estimated_cost: string
}

export type AIUsageDay = AIUsageMetrics & { date: string }
export type AIUsageGroupRow = AIUsageMetrics & Partial<AIUsageIdentity>

export interface AIUsageAnalysis {
  summary: AIUsageMetrics & { charged_points: string }
  days: AIUsageDay[]
  groups: AIUsageGroupRow[]
}

export interface AICreditUsage {
  input_hit: number
  input_miss: number
  output: number
  cache_unknown?: boolean
}

export interface AICreditStage {
  operation: string
  started_at: string
  quote: AIPriceRates & { version_id: string; window?: AIPriceWindow; meter?: AIPriceMeter; tier?: AIPriceTier }
  price_snapshot?: AIPriceInput & { id: string }
  model_id?: string
  model_name?: string
  markup?: string
  service_tier?: string
  client_request_id?: string
  request_id?: string
  usage: AICreditUsage | null
  image_usage?: AICreditImageUsage
  image_spec?: { width: number; height: number; quality: string }
  needs_review?: boolean
}

export interface AICreditImageUsage {
  input_images: number
  output_images: number
  text_input: number
  image_input: number
  cached_text_input: number
  cached_image_input: number
  text_output: number
  image_output: number
}

export interface AICreditStageUsage {
  index: number
  usage?: AICreditUsage
  image_usage?: Omit<AICreditImageUsage, 'input_images'> | { output_images: number; input_images?: number }
  service_tier?: string
}

export interface AICreditEntry {
  id: string
  kind: 'adjust' | 'run'
  state: 'running' | 'pending' | 'settled' | 'released'
  operation: string
  model_name: string
  point_value: string
  markup: string
  held: string
  points: string
  available_after: string
  reason: string
  created_at: number
  stages: AICreditStage[]
}

export interface AICreditPage {
  balance: { available: string; frozen: string; charged: string }
  items: AICreditEntry[]
  total: number
}

export interface MPQuota {
  modify_used_count?: number
  modify_quota?: number
}

export interface MPProfile {
  nickname: string
  principal_name: string
  principal_type?: number
  realname_status?: number
  wx_verify_info?: {
    qualification_verify?: boolean
    naming_verify?: boolean
    annual_review?: boolean
    annual_review_begin_time?: number
    annual_review_end_time?: number
  }
  nickname_info?: MPQuota
  signature_info?: MPQuota & { signature: string }
  head_image_info?: MPQuota & { head_image_url: string }
  can_check_name?: boolean
  audit?: { nickname: string; audit_stat: 1 | 2 | 3; fail_reason?: string }
  audit_error?: string
}

export type DomainKind = 'server' | 'business'

export interface ComponentDomains {
  testing: string[] | null
  published: string[] | null
  invalid: string[] | null
}

export interface ComponentDomainChange {
  action: 'add' | 'delete' | 'set'
  domains: string[]
  include_published: boolean
  expected?: { testing: string[]; published?: string[] }
}

export type DomainPublishInput = Record<DomainKind, { testing: string[]; published: string[] }>
export type DomainPublishResult = Record<DomainKind, {
  status: 'published' | 'unchanged' | 'failed' | 'unknown' | 'not_run'
  snapshot: ComponentDomains | null
  message: string
}>

export type NotificationKind = 'mp_subscribe' | 'oa_subscribe' | 'oa_template'
export interface NotificationTemplate {
  template_id: string
  title: string
  content: string
  example: string
  type?: number
  primary_industry?: string
  deputy_industry?: string
  enums?: Record<string, string[] | null>
}
export interface NotificationLists {
  templates: NotificationTemplate
  categories: { id: number; name: string }
  'public-templates': { tid: string; title: string; type: number; category_id: number }
  keywords: { kid: number; name: string; rule: string; example: string }
  targets: { appid: string; name: string; ownership: string }
}
