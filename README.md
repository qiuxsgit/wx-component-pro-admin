# wx-component-pro-admin

`wx-component-pro-server`（微信开放平台第三方平台 / 服务商）的管理端 SPA。

React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · shadcn/ui · TanStack Query · React Router

## 本地开发

```bash
nvm use          # Node 20，见 .nvmrc
npm install
npm run dev      # http://localhost:5173
```

Vite 把 `/api` 代理到 `http://127.0.0.1:8080`（Go 服务默认端口），制造与生产一致的同源假象——
不必配 CORS，会话 Cookie 也不必是跨站 Cookie。代理目标可覆盖：

```bash
VITE_DEV_API_TARGET=http://10.0.0.5:8080 npm run dev
```

> **[重要] 会话 Cookie 带 `Secure`。** Chrome 与 Firefox 对 `localhost` 放行（视为安全上下文），
> 所以本地开发正常；**Safari 不放行**，会表现为"登录看着成功、下一个请求就 401"。
> 用 Safari 调试时请走 HTTPS，或换 Chrome。同理，生产**必须 HTTPS**。

## 构建与部署

日常发布走 Jenkins（`Jenkinsfile`，**纯手动、无参数**——进 job 点「Build Now」即可），
它做的事就是 `npm ci` → `npm run build` → 把 `dist/` rsync 到目标机的静态目录。
前端是纯静态文件，**没有进程、不需要重启、不碰数据库**，所以没有服务端那条流水线的
「SQL 变更检测 / 人工确认 DDL」两步。

目标机与静态目录**写死在 `Jenkinsfile` 的 `environment` 里**（`root@nginx1` +
`/web/deploy/wx-component-pro-admin`，即 Nginx 的 root）：只有一套生产环境，这两个值从来没变过，
做成参数唯一的作用是给手滑留口子——同步带 `--delete`，填错目录就是在别人家目录里删文件。
换机器/换目录就改那两行，走一次 code review。构建节点用任意可用节点（需有 `rsync`、`ssh`）。

**流水线里不跑 `typecheck` / `lint` / `test`**：质量门控是提交前的事，没过的代码不会进 `master`，
而流水线发的就是 `master` 的 HEAD；在这里重跑只是每次发布多等两分钟。类型错误照样发不出去——
`npm run build` 本身是 `tsc -b && vite build`。

Node 由 Jenkins 全局工具提供（`tools { nodejs 'node-v20.19.4' }`，见 Manage Jenkins → Tools），
与本仓 `.nvmrc` 是同一个补丁版本 —— 本地与 CI 用同一份 Node，省掉「本地过了 CI 挂了」这类排查。

也可以在本机直接跑同一个脚本：

```bash
npm run build    # 只构建，产物在 dist/

# 构建 + 同步（等价于 Jenkins 那条流水线做的事）
wxc_admin_host=root@nginx1 \
wxc_admin_path=/web/deploy/wx-component-pro-admin \
bash scripts/deploy.sh
```

> **[重要] 同步带 `--delete`**：`wxc_admin_path` 下除本站产物外不要放别的东西，会被清掉。
> 同步分两趟（先只上传、后才删旧），避免中间出现「新 index.html 引用的 js 还没传上去」
> 的白屏窗口。结束时会在目标机上校验 index.html 引用的每个 asset 都真的存在。
>
> 部署后访问 `/version.json` 可确认线上跑的是哪个 commit —— 静态站点没有启动日志可查。

设计上是**同源单域名**部署，Nginx 分发：

```
浏览器 ──> Nginx（单一域名，HTTPS）
            ├── /                 静态文件（本仓 dist/）
            ├── /api/admin/v1/*   反代 → Go
            ├── /inner/*          反代 → Go（仅内网来源）
            └── /wx/*             反代 → Go（公网，微信回调）
```

同源是这个拓扑的全部意义：不需要 CORS，会话走 `HttpOnly` Cookie 而非 localStorage 里的 JWT，
从而天然规避令牌被 XSS 读取。**Go 侧不托管静态文件、不用 `embed`**——前端改一行不必重编 Go。

Nginx 关键片段（SPA 需要把未知路径回落到 `index.html`，否则刷新 `/platform/status` 会 404）：

```nginx
root /web/deploy/wx-component-pro-admin;   # 与 Jenkinsfile 里的 wxc_admin_path 一致

location / {
    try_files $uri $uri/ /index.html;
}

# index.html 绝不能被缓存：它引用的是带 hash 的 asset 文件名，
# 缓存住旧的 index.html 会让浏览器一直去要已经被 --delete 掉的旧 js。
location = /index.html {
    add_header Cache-Control "no-store";
}

# 反过来，带 hash 的 asset 可以永久缓存——内容变了文件名就变了。
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location /api/admin/v1/ { proxy_pass http://127.0.0.1:8080; }
location /wx/           { proxy_pass http://127.0.0.1:8080; }

location /inner/ {
    allow 10.0.0.0/8;   # 按实际内网段收紧
    deny  all;
    proxy_pass http://127.0.0.1:8080;
}

# 运维接口。目前只有 POST /ops/token-audit/prune（清理令牌审计流水），
# 由外部定时任务每天调一次。
#
# [重要] 它与 /inner 不同：/inner 是只读取数口且被内网段挡住，/ops 是**写删口**
# 且要能从公网被定时任务打到，安全性几乎全压在 OPS_TOKEN 上。所以再加两道：
#   1. 限速 —— 它每天只该被调用一次，个位数 req/min 绰绰有余
#   2. 定时任务出口 IP 固定的话就收紧来源，比只靠一个密钥可靠得多
location /ops/ {
    limit_req zone=ops burst=3 nodelay;
    # allow 203.0.113.7;   # 填定时任务的出口 IP
    # deny  all;
    proxy_pass http://127.0.0.1:8080;
}
```

`limit_req_zone` 要放在 `http` 块里（不能写在 `server` 内）：

```nginx
limit_req_zone $binary_remote_addr zone=ops:1m rate=6r/m;
```

**服务端没配 `OPS_TOKEN` 时 `/ops` 整组不注册**，此时这段反代会得到 404 ——
那是正确行为（没配密钥就让路由压根不存在），不是配错了。

反代都要透传原始 Host 与协议，否则服务端记的 IP 与前端拼出的回调地址都会不对：

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

## 首次上线

1. 部署 Go 服务（`CONFIG_ENCRYPTION_KEY` 必填，`openssl rand -hex 32`），它会以**未初始化**状态起来
2. 从服务端日志取初始 token：`grep 'INITIAL SETUP TOKEN' /path/to/app.log`
   （或读 `SETUP_TOKEN_FILE`，默认 `./data/initial-setup-token`）
3. 部署本仓 `dist/`，浏览器打开域名根路径——会自动进 `/setup` 向导
4. 三步走完：解锁 → 建管理员 → 填服务商四件套（页面会给出要回填到微信后台的两个回调地址）
5. **初始化完成 ≠ 服务可用**：`component_access_token` 依赖 ticket，而 ticket 只能等微信推送，
   最长约 10 分钟。进度在「平台 → 服务商状态」页常驻可见

## 实现范围

| 区 | 页面 | 说明 |
|----|------|------|
| 无导航 | 初始化向导 / 登录 | 三步向导：解锁 → 建管理员 → 填四件套 |
| 平台 | 服务商状态 | ticket / 令牌 / DB / 缓存 四个健康信号，30s 自刷新 |
| 平台 | 授权新账号 | 生成授权页链接（预授权码约 10 分钟失效） |
| 平台 | 代码模板库 | 草稿箱 → 模板库，服务商级能力 |
| 平台 | 回调流水 | 分页、筛选、详情、重放；失败的授权事件置顶 |
| 平台 | 对账 | 与微信侧授权方列表比对，四类结论分开呈现 |
| 账号 · 小程序 | 概览 / 版本与发布 / 审核记录 / 域名与隐私 / 权限集 | 版本页是三个并行槽位，不是线性流程 |
| 账号 · 公众号 | 概览 / 权限集 | **只有两页**：本服务不做代公众号运营 |

**不做**：代公众号运营（菜单、素材、模板消息）、授权方业务消息转发下游（S4）、
网页授权、多用户与角色、E2E 测试。这些入口一律**不渲染**，不放占位。
