# wx-component-pro-admin

[`wx-component-pro-server`](https://gitee.com/qiuxsgit/wx-component-pro-server)（微信开放平台第三方平台 / 服务商）的管理端 SPA。

中文 | [English](README.en.md)

本仓库是 [wx-component-pro](https://gitee.com/qiuxsgit/wx-component-pro-workspace) 的子模块，整体介绍与一键体验见工作区 README。

React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · shadcn/ui · TanStack Query · React Router

平台所有者通过初始化向导创建首个账号，之后可添加、停用和恢复管理员。客户通过[微信工作台](https://gitee.com/qiuxsgit/wx-component-pro-console)管理自己的工作空间。

## 目录结构

| 入口 | 职责 |
| --- | --- |
| [src/main.tsx](src/main.tsx) 与 [src/app/](src/app/) | 应用启动、[路由](src/app/router.tsx)、会话检查和导航 |
| [src/features/](src/features/) | `setup`、`auth` 负责初始化与登录，`platform`、`customers`、`account` 分别管理平台、客户和微信账号 |
| [src/lib/api.ts](src/lib/api.ts) 与 [queries.ts](src/lib/queries.ts) | 同源请求、错误处理和 TanStack Query 数据查询 |
| [src/components/](src/components/) 与 [src/styles/](src/styles/) | 共享组件、主题与样式 |
| [docker/nginx.conf.template](docker/nginx.conf.template) 与 [scripts/deploy.sh](scripts/deploy.sh) | 容器反代与静态文件部署 |

## 本地开发

```bash
nvm use          # Node 20，见 .nvmrc
npm install
npm run dev      # http://localhost:5173
```

Vite 把 `/api` 代理到 `http://127.0.0.1:8080`（服务端默认端口），制造与生产一致的同源环境：不必配 CORS，会话 Cookie 也不必是跨站 Cookie。服务端的本地启动方法见 [`wx-component-pro-server` 的 README](https://gitee.com/qiuxsgit/wx-component-pro-server/blob/master/README.md)。代理目标可以覆盖：

```bash
VITE_DEV_API_TARGET=http://10.0.0.5:8080 npm run dev
```

> **[重要] 会话 Cookie 带 `Secure`。** Chrome 与 Firefox 把 `localhost` 视为安全上下文，本地开发正常；**Safari 不放行**，表现为「登录看着成功、下一个请求就 401」。用 Safari 调试时请走 HTTPS，或换 Chrome。同理，生产**必须 HTTPS**。

## 部署拓扑

设计上是**同源单域名**部署，由 Nginx 分发：

```
浏览器 ──> Nginx（单一域名，HTTPS）
            ├── /                 静态文件（本仓 dist/）
            ├── /api/admin/v1/*   反代 → 服务端
            ├── /api/public/v1/site  反代 → 服务端（公开品牌配置）
            ├── /mcp              反代 → 服务端（平台 MCP）
            ├── /callback/toapis  反代 → 服务端（图片任务回执）
            ├── /wx/*             反代 → 服务端（公网，微信回调）
            ├── /inner/*          反代 → 服务端（仅内网来源）
            └── /ops/*            反代 → 服务端（限速，定时任务调用）
```

同源让前端不需要 CORS，会话走 `HttpOnly` Cookie，而不是放在 localStorage 里的 JWT，令牌不会被 XSS 读到。服务端不托管静态文件，也不用 `embed`，前端改一行不必重新编译服务端。

Nginx 关键片段如下。完整的 server 块（证书、upstream、摘流量）见工作区 [`docs/deployment.md`](https://gitee.com/qiuxsgit/wx-component-pro-workspace/blob/master/docs/deployment.md) 第 6 节。

```nginx
# http 块内（不能写在 server 内）
limit_req_zone $binary_remote_addr zone=ops:1m rate=6r/m;

# server 块内
server_name wxcp.example.com;
root /web/deploy/wx-component-pro-admin;   # 与部署时的静态目录一致

# 透传原始 Host 与来源。X-Forwarded-For 用 $remote_addr 覆盖，不要用 $proxy_add_x_forwarded_for 追加
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;

# SPA：未知路径回落到 index.html，否则刷新 /customers/tenants 会 404
location / {
    try_files $uri $uri/ /index.html;
}

# index.html 不能缓存：它引用带 hash 的资源文件名，
# 缓存住旧的 index.html 会让浏览器一直去要已经被 --delete 删掉的旧 js。
location = /index.html {
    add_header Cache-Control "no-store";
}

# 带 hash 的资源可以永久缓存，内容变了文件名就变了。
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location ~ ^/api/admin/v1/authorizers/[^/]+/categories/file$ {
    client_max_body_size 3m;
    proxy_pass http://127.0.0.1:8080;
}
location /api/admin/v1/ { proxy_pass http://127.0.0.1:8080; }
location = /api/public/v1/site { proxy_pass http://127.0.0.1:8080; }
# 在「平台设置 → 系统设置」中填写平台对外访问地址（例如 https://wxcp.example.com）。
location = /mcp {
    proxy_set_header Host $http_host;
    proxy_pass http://127.0.0.1:8080;
}
location /wx/           { proxy_pass http://127.0.0.1:8080; }
location = /callback/toapis {
    client_max_body_size 256k;
    proxy_pass http://127.0.0.1:8080;
}

# 内网接口没有鉴权，只允许下游业务服务所在的网段
location /inner/ {
    allow 10.0.0.0/8;   # 按实际内网段收紧
    deny  all;
    proxy_pass http://127.0.0.1:8080;
}

# 运维接口。目前只有 POST /ops/token-audit/prune（清理令牌审计流水），由定时任务每天调用一次。
# 它要能从公网被调用，安全性取决于 OPS_TOKEN，所以再加限速；定时任务出口 IP 固定的话再收紧来源。
location /ops/ {
    limit_req zone=ops burst=3 nodelay;
    # allow 203.0.113.7;   # 定时任务的出口 IP
    # deny  all;
    proxy_pass http://127.0.0.1:8080;
}
```

- **`X-Forwarded-For` 为什么要覆盖**：服务端取客户端 IP 时信任这个头的最左一项，管理端登录失败限速按这个 IP 计；追加写法下客户端可以自己伪造最左一项，绕过限速。
- **服务端没配 `OPS_TOKEN` 时 `/ops` 整组不注册**，这段反代会得到 404。这是正确行为，不是配错了。

## 构建与部署

前端是纯静态文件，没有进程、不需要重启、不碰数据库。三种方式任选其一。

**1. 自己构建并托管 `dist/`**

```bash
npm ci
npm run build    # tsc -b && vite build，产物在 dist/
```

把 `dist/` 的内容放到 Nginx 的 root 目录，按上面的片段配置即可。类型错误会让 `npm run build` 直接失败。

**2. 用 `scripts/deploy.sh` 构建并同步到目标机**

脚本依次执行 `npm ci` → `npm run build` → 写入 `dist/version.json` → 把 `dist/` rsync 到每台目标机的静态目录。需要 Node 20+、`rsync` 和到目标机的免密 ssh。

```bash
wxc_admin_host=root@nginx1 \
wxc_admin_path=/web/deploy/wx-component-pro-admin \
bash scripts/deploy.sh
```

| 变量 | 说明 |
|------|------|
| `wxc_admin_host` | **必填**。ssh 目标，逗号分隔 |
| `wxc_admin_path` | **必填**。目标机上的静态目录绝对路径，即 Nginx 的 root |
| `SSH_OPTS` | 可选。附加 ssh 参数，默认 `-o BatchMode=yes` |
| `BUILD_NUMBER` | 可选。写进 `version.json` 的构建号 |

> **[重要] 同步带 `--delete`**：`wxc_admin_path` 下除本站产物外不要放别的东西，会被清掉。同步分两趟（先只上传、后才删旧），避免出现「新 index.html 引用的 js 还没传上去」的白屏窗口。结束时会在目标机上校验 index.html 引用的每个资源都真的存在。
>
> 部署后访问 `/version.json` 可以确认线上是哪个提交。

脚本不跑 `typecheck` / `lint` / `test`，这些检查在提交前完成（见「质量门控」）。

**3. Docker**

```bash
docker build -t wx-component-pro-admin .
docker run -d --name wxcp-admin \
  -e API_UPSTREAM=http://10.0.0.11:8080 \
  -p 127.0.0.1:8081:80 \
  wx-component-pro-admin
```

镜像用 Nginx 托管 `dist/`，监听 80，配置模板在 `docker/nginx.conf.template`：

- `/api/admin/v1/`、`/api/public/v1/site`、`/mcp`、`/callback/toapis` 与 `/wx/` 反代到 `API_UPSTREAM`，默认 `http://server:8080`。
- `/inner/` 与 `/ops/` 返回 404。下游业务服务与定时任务要在内网直接访问服务端。
- 容器只提供 HTTP，前面要加一层 HTTPS 终结。这一层必须用 `proxy_set_header X-Forwarded-For $remote_addr;` 覆盖来源 IP：容器自己的 Nginx 会在这个头后面再追加一段，外层再用追加写法，客户端就能伪造最左一项。

工作区根目录的 `docker-compose.yml` 用的就是这个镜像。

## 首次上线

1. 部署服务端（`CONFIG_ENCRYPTION_KEY` 必填，`openssl rand -hex 32` 生成），它会以**未初始化**状态起来。
2. 取初始 token：从服务端日志 `grep 'INITIAL SETUP TOKEN'`，或读服务端的 `SETUP_TOKEN_FILE`。
3. 部署本仓的 `dist/`，浏览器打开 `https://wxcp.example.com/`，会自动进入 `/setup` 向导。
4. 三步走完：解锁 → 创建管理员 → 填服务商凭据（AppID、AppSecret、消息校验 Token、EncodingAESKey）。核对「微信回调根地址」，复制两个接收 URL 到微信开放平台。管理端主机以 `admin.` 开头时，向导默认改用 `wx.`。可在向导中修改，初始化后在「平台设置 → 系统设置」维护。
5. **初始化完成不等于服务可用**：服务商令牌依赖 ticket，ticket 只能等微信推送，最长约 10 分钟。进度在管理端顶栏的「服务商状态」查看。

详细步骤与多实例注意事项见 [`docs/deployment.md`](https://gitee.com/qiuxsgit/wx-component-pro-workspace/blob/master/docs/deployment.md) 第 7 节。

## 页面入口

| 入口 | 操作 |
| --- | --- |
| `/setup`、`/login` | 初始化与管理员登录 |
| 首页 `/` | 查看客户、工作空间与授权趋势，顶栏显示服务商状态 |
| `/customers/accounts`、`/customers/tenants` | 管理客户账号和工作空间，从空间详情进入微信账号 |
| `/customers/tenants/:tid/authorizers/:appid` | 查看概览、权限集，配置事件下推。小程序另有版本发布、审核、域名、类目和隐私设置 |
| `/platform/*` | 模板库、回调与令牌流水、对账、管理员、系统和官网设置、短信、AI 配置与用量、MCP 令牌 |

新增微信账号授权从微信工作台发起。图文、菜单和自动回复由[公众号工作台](https://gitee.com/qiuxsgit/wx-component-pro-oa-web)管理。

## 质量门控

提交前四项必须全部通过：

```bash
npm run typecheck && npm run lint && npm run test && npm run build
```

编码规范见 [`.claude/rules/frontend.md`](.claude/rules/frontend.md)，贡献流程见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 许可证

[AGPL-3.0-only](LICENSE)
