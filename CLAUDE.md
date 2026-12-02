# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**wx-component-pro-admin** —— `wx-component-pro-server`（微信开放平台第三方平台服务商）的管理端 SPA。

**定位**：本服务商**只服务使用者自己的账号**（当前 1 个公众号 + 2 个小程序）。
**没有多租户、没有商户自助台、没有业务用户体系**。这里的"管理员"是运维账号，
**只有一个**，与微信侧的业务用户（openid / unionid / 返利用户）毫无关系。

设计文档在父工作区 `docs/superpowers/specs/2026-08-15-admin-console-design.md`——**动手前必读**，
尤其 §6（信息架构）、§7（视觉系统）、§11（工程结构）、§12（错误处理）。

**当前阶段**：计划 B + C 完成 —— 骨架、初始化向导、登录，平台区五页
（服务商状态 / 授权新账号 / 代码模板库 / 回调流水 / 对账），
账号区小程序五页（概览 / 版本与发布 / 审核记录 / 域名与隐私 / 权限集）、公众号两页。

## Development Commands

**Node 20.19.4**（`.nvmrc` 钉死到补丁号，与 Jenkins 全局工具 `node-v20.19.4` 一致；
本机默认可能是 18，先 `nvm use`）。

```bash
nvm use                 # 读 .nvmrc
npm install
npm run dev             # http://localhost:5173，/api 代理到 127.0.0.1:8080
npm run typecheck       # tsc -b --noEmit
npm run lint            # eslint .
npm run test            # vitest run
npm run build           # tsc -b && vite build → dist/
```

**Quality gate**：`typecheck` + `lint`（零 error）+ `test` + `build` 四项通过，方可提交/标记完成。

代理目标可用 `VITE_DEV_API_TARGET` 覆盖：`VITE_DEV_API_TARGET=http://10.0.0.5:8080 npm run dev`。

**部署**：`Jenkinsfile`（**纯手动、无参数**，点「Build Now」）→ `scripts/deploy.sh`。前端是纯静态文件，
构建产物直接 rsync 到 Nginx 的 root（写死在 `Jenkinsfile` 的 `environment`：`root@nginx1:/web/deploy/wx-component-pro-admin`）——
没有进程、不重启、不碰数据库。**同步带 `--delete`**，那个目录下不要放别的东西。
**部署路径上不跑 typecheck / lint / test**（2026-09-15 起）：上面那道 Quality gate 是**提交前**的事，
没过的代码不进 `master`，而流水线只发 `master` 的 HEAD——所以别指望流水线帮你兜住。
Node 由 Jenkins 全局工具提供（`tools { nodejs 'node-v20.19.4' }`），换版本时
Jenkins 那边与 `.nvmrc` 要一起改。拓扑与 Nginx 片段见 `README.md`。

## Architecture

同源部署（见 `README.md`），前端不持有任何令牌——会话是服务端下发的 `HttpOnly` Cookie。

```
src/
├── app/          Providers（QueryClient + Router）· router · AppShell · gates · SessionBridge
├── components/ui/  shadcn 源码（在仓内，可改）
├── components/     业务组件：AccountRail / StatusPill / ErrorBanner / CopyButton …
├── features/       setup · auth · platform · account
├── lib/            api · queries · types · enums · funcids · format · theme · utils
└── styles/         tokens.css（设计 §7 的全部颜色）+ index.css（Tailwind 映射）
```

分层恒定：`features/*` 页面 → `lib/queries.ts` 的 hook → `lib/api.ts`。不跳层。

## [重要] 四条铁律

1. **`src/lib/api.ts` 是唯一碰 `fetch` 的地方**。业务代码用 `lib/queries.ts` 的 hook；
   新端点在 queries.ts 里加 hook，不在组件里拼 URL。
   ESLint 的 `no-restricted-globals` 会拦裸 `fetch`。
2. **状态语义色只有四种**：绿（正常/通过）· 橙（需要注意）· 红（坏了）· 灰（无/未启用）。
   `--accent`（蓝）**只表示"可交互"，不承载任何状态含义**。禁止写死 `#rrggbb`，
   禁止用 Tailwind 自带调色板（`bg-slate-900` 之类）——颜色一律走 `styles/tokens.css` 的变量。
3. **`id` 一律当字符串**。服务端主键是 `BIGINT`，超出 JS 安全整数范围，接口已以字符串出参。
   **禁止 `Number(id)`**。
4. **appid / 时间戳 / 错误码 / 版本号 / 审核单号一律 `<Mono>`**。
   这些内容要用眼睛逐字符比对，等宽是功能不是审美。

## [重要] 不给不存在的能力画壳子

**服务端没有对应端点的入口一律不渲染**，也不放"敬请期待"占位。
当前被这条挡住的：代公众号运营（菜单、素材、模板消息 —— 本服务根本不做）、网页授权。
公众号账号区因此只有「概览 / 权限集 / 事件下推」三页，这不是漏做。

**「事件下推」是唯一不按 `account_type` 分的页签**（`AccountLayout`）：其它三页是小程序专属，
而下推对公众号与小程序都适用 —— 公众号私信正是主要场景。

## [重要] 三槽位是并行的，不是流程

「版本与发布」页的体验版 / 审核中 / 线上版是**三个互相独立的槽位**：
审核期间可以再传体验版，线上版与体验版可以长期不同步，审核可以中途撤回。
可用操作矩阵收在 `src/lib/mpslots.ts` 的 `slotActions()`（纯函数，有单测）——
**不要把这些判断散回 JSX**：组合有十几种，散开后只能靠手点验证。

审核状态**不轮询**：`weapp_audit_success` / `weapp_audit_fail` 是微信推送的回调，
服务端收到即更新。页面上的「与微信校准」是回调丢失时的手工补救，不是常规刷新手段。

## [重要] 失败信息不能用 toast

会自动消失的提示**不得**承载失败信息（设计 §12）：

- 表单 / 单个操作失败 → 行内提示，说清哪个字段、什么原因（`FieldError`、按钮旁的行内文案）
- 页面级失败 → 顶部常驻条 + 保留重试入口（`ErrorBanner`）

## 会话与错误码分流

| 信封 code | 含义 | 前端行为 |
|-----------|------|---------|
| 200 / 201 | 成功 | 取 `data` |
| 401 | 未登录 / 会话过期 | 跳 `/login`（`SessionBridge`） |
| 403 | **系统尚未初始化** | 作废 setup 状态缓存后跳 `/setup` |
| 其余 4xx | 业务失败 | 抛 `ApiError`，由页面就地呈现 |
| 0 | 传输层失败（服务没起、Nginx 502、非 JSON） | `ApiError.isTransport` |

**401 与 403 不可混**：未初始化时库里根本没有管理员账号，跳登录页是把人送进一个
永远登不进去的地方。引导探测（`/setup/status`、`/auth/me`）与登录页必须带
`silentSession: true`，否则会自跳成死循环。

## 与服务端的契约

- 前缀 `/api/admin/v1`，**标准信封 HTTP 恒 200**，真实码在 `body.code`。
  （`/inner` 用的是 `code:0` 的兼容契约，与这里刻意不同，不要混。）
- **服务端任何端点都不返回 token，也不返回服务商三项密钥**（连掩码都不返回）。
  `src/lib/types.ts` 里若出现 `*_token` / `*_secret` / `encoding_aes_key` 字段，
  先去查服务端是不是漏了那条铁律。
- `callback-events/:id` 的 `payload` 是**全量解密内容，含 ticket 等凭据**。
  界面上必须标明，不要顺手加到列表页或日志里。

## Detailed Rules

| Topic | File |
|-------|------|
| 前端编码规范（组件 / 状态 / 样式 / 测试） | `.claude/rules/frontend.md` |
| 部署拓扑与本地开发 | `README.md` |
| 管理端设计文档 | 父工作区 `docs/superpowers/specs/2026-08-15-admin-console-design.md` |
| 服务端接口全表 | 父工作区 `docs/code-map/server.md` |
| 本仓代码导航 | 父工作区 `docs/code-map/admin.md` |
