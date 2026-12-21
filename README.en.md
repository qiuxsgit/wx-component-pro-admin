# wx-component-pro-admin

Admin console SPA for [`wx-component-pro-server`](https://gitee.com/qiuxsgit/wx-component-pro-server) (WeChat Open Platform third-party platform / 服务商).

[中文](README.md) | English

This repository is a submodule of [wx-component-pro](https://gitee.com/qiuxsgit/wx-component-pro-workspace). See the workspace README for the overall introduction and the one-command demo. Detailed docs are in Chinese.

React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · shadcn/ui · TanStack Query · React Router

Initial setup creates the platform owner account. The owner can add, disable and restore administrators. Customers manage their workspaces in the [WeChat Workbench](https://gitee.com/qiuxsgit/wx-component-pro-console).

## Repository layout

| Entry point | Responsibility |
| --- | --- |
| [src/main.tsx](src/main.tsx) and [src/app/](src/app/) | Startup, [routes](src/app/router.tsx), session checks and navigation |
| [src/features/](src/features/) | Setup and sign-in in `setup` and `auth`. Platform, customer and WeChat account pages in `platform`, `customers` and `account`. |
| [src/lib/api.ts](src/lib/api.ts) and [queries.ts](src/lib/queries.ts) | Same-origin requests, error handling and TanStack Query hooks |
| [src/components/](src/components/) and [src/styles/](src/styles/) | Shared components, theme and styles |
| [docker/nginx.conf.template](docker/nginx.conf.template) and [scripts/deploy.sh](scripts/deploy.sh) | Container proxy and static deployment |

## Local development

```bash
nvm use          # Node 20, see .nvmrc
npm install
npm run dev      # http://localhost:5173
```

Vite proxies `/api` to `http://127.0.0.1:8080` (the server's default port), so local development is same-origin like production: no CORS, and the session cookie does not need to be cross-site. To start the server locally, see the [`wx-component-pro-server` README](https://gitee.com/qiuxsgit/wx-component-pro-server/blob/master/README.en.md). The proxy target can be overridden:

```bash
VITE_DEV_API_TARGET=http://10.0.0.5:8080 npm run dev
```

> **[Important] The session cookie is `Secure`.** Chrome and Firefox treat `localhost` as a secure context, so local development works. **Safari does not**: login appears to succeed and the next request gets 401. Use HTTPS or switch to Chrome when debugging in Safari. For the same reason, production **must use HTTPS**.

## Topology

The console is designed for **same-origin, single-domain** deployment, routed by Nginx:

```
Browser ──> Nginx (one domain, HTTPS)
             ├── /                 static files (this repo's dist/)
             ├── /api/admin/v1/*   proxy → server
             ├── /api/public/v1/site  proxy → server (public branding)
             ├── /mcp              proxy → server (platform MCP)
             ├── /callback/toapis  proxy → server (image jobs)
             ├── /wx/*             proxy → server (public, WeChat callbacks)
             ├── /inner/*          proxy → server (intranet sources only)
             └── /ops/*            proxy → server (rate-limited, called by scheduled jobs)
```

Same origin means the frontend needs no CORS, and the session is an `HttpOnly` cookie instead of a JWT in localStorage, so XSS cannot read it. The server does not serve static files and does not use `embed`; changing a line of frontend code does not require rebuilding the server.

The key Nginx directives are below. The complete server block (certificates, upstream, traffic draining) is in section 6 of the workspace [`docs/deployment.md`](https://gitee.com/qiuxsgit/wx-component-pro-workspace/blob/master/docs/deployment.md).

```nginx
# inside the http block (not allowed inside server)
limit_req_zone $binary_remote_addr zone=ops:1m rate=6r/m;

# inside the server block
server_name wxcp.example.com;
root /web/deploy/wx-component-pro-admin;   # same as the static directory you deploy to

# Pass the original Host and client address. Overwrite X-Forwarded-For with $remote_addr; do not append with $proxy_add_x_forwarded_for
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;

# SPA: unknown paths fall back to index.html, otherwise refreshing /customers/tenants returns 404
location / {
    try_files $uri $uri/ /index.html;
}

# Never cache index.html: it references hashed asset names, and a cached old
# index.html keeps asking for js files that --delete has already removed.
location = /index.html {
    add_header Cache-Control "no-store";
}

# Hashed assets can be cached forever; new content means a new file name.
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location ~ ^/api/admin/v1/authorizers/[^/]+/categories/file$ {
    client_max_body_size 3m;
    proxy_pass http://127.0.0.1:8080;
}
location /api/admin/v1/ { proxy_pass http://127.0.0.1:8080; }
location = /api/public/v1/site { proxy_pass http://127.0.0.1:8080; }
location = /mcp {
    proxy_set_header Host $http_host;
    proxy_pass http://127.0.0.1:8080;
}
location /wx/           { proxy_pass http://127.0.0.1:8080; }
location = /callback/toapis {
    client_max_body_size 256k;
    proxy_pass http://127.0.0.1:8080;
}

# The intranet API has no authentication; allow only the downstream services' networks
location /inner/ {
    allow 10.0.0.0/8;   # narrow this to your actual network
    deny  all;
    proxy_pass http://127.0.0.1:8080;
}

# Ops API. Currently only POST /ops/token-audit/prune (prunes token audit records), called once a day.
# It must be reachable from the internet and relies on OPS_TOKEN, so add rate limiting; restrict the source too if the job's egress IP is fixed.
location /ops/ {
    limit_req zone=ops burst=3 nodelay;
    # allow 203.0.113.7;   # egress IP of the scheduled job
    # deny  all;
    proxy_pass http://127.0.0.1:8080;
}
```

- **Why overwrite `X-Forwarded-For`**: the server takes the leftmost entry of this header as the client IP, and the admin login failure rate limit is keyed on that IP. With the append form, a client can forge the leftmost entry and bypass the limit.
- **When the server has no `OPS_TOKEN`, the `/ops` group is not registered** and this location returns 404. That is intended, not a misconfiguration.

## Build and deploy

The frontend is static files only: no process, no restart, no database. Pick one of three ways.

**1. Build and host `dist/` yourself**

```bash
npm ci
npm run build    # tsc -b && vite build, output in dist/
```

Put the contents of `dist/` in the Nginx root and configure it as above. Type errors make `npm run build` fail.

**2. Build and sync to target hosts with `scripts/deploy.sh`**

The script runs `npm ci` → `npm run build` → writes `dist/version.json` → rsyncs `dist/` to the static directory on each target host. It needs Node 20+, `rsync` and passwordless ssh to the targets.

```bash
wxc_admin_host=root@nginx1 \
wxc_admin_path=/web/deploy/wx-component-pro-admin \
bash scripts/deploy.sh
```

| Variable | Notes |
|----------|-------|
| `wxc_admin_host` | **Required**. ssh targets, comma-separated |
| `wxc_admin_path` | **Required**. Absolute static directory on the targets, i.e. the Nginx root |
| `SSH_OPTS` | Optional. Extra ssh options, default `-o BatchMode=yes` |
| `BUILD_NUMBER` | Optional. Build number written to `version.json` |

> **[Important] The sync uses `--delete`**: keep nothing but this site's output under `wxc_admin_path`, or it will be removed. The sync runs in two passes (upload first, delete old files second) to avoid a blank-page window where the new index.html references js that has not arrived yet. At the end it checks on the target that every asset referenced by index.html exists.
>
> After deploying, open `/version.json` to see which commit is live.

The script does not run `typecheck` / `lint` / `test`; those run before committing (see Quality gate).

**3. Docker**

```bash
docker build -t wx-component-pro-admin .
docker run -d --name wxcp-admin \
  -e API_UPSTREAM=http://10.0.0.11:8080 \
  -p 127.0.0.1:8081:80 \
  wx-component-pro-admin
```

The image serves `dist/` with Nginx on port 80. The config template is `docker/nginx.conf.template`:

- `/api/admin/v1/`, `/api/public/v1/site`, `/mcp`, `/callback/toapis` and `/wx/` are proxied to `API_UPSTREAM`, default `http://server:8080`.
- `/inner/` and `/ops/` return 404. Downstream services and scheduled jobs must reach the server directly on the intranet.
- The container serves plain HTTP only; put an HTTPS terminator in front. That layer must overwrite the client address with `proxy_set_header X-Forwarded-For $remote_addr;`: the container's own Nginx appends to this header, so if the outer layer also appends, clients can forge the leftmost entry.

The workspace `docker-compose.yml` uses this image.

## First launch

1. Deploy the server (`CONFIG_ENCRYPTION_KEY` is required; generate with `openssl rand -hex 32`). It starts in the **not-set-up** state.
2. Get the initial setup token: `grep 'INITIAL SETUP TOKEN'` in the server log, or read the server's `SETUP_TOKEN_FILE`.
3. Deploy this repo's `dist/` and open `https://wxcp.example.com/`; you are sent to the `/setup` wizard.
4. Complete the three steps: unlock → create the admin → enter the platform credentials (AppID, AppSecret, message token, EncodingAESKey). The page shows the two callback URLs to enter on the WeChat Open Platform.
5. **Setup done does not mean ready**: the component token needs a ticket, which only arrives when WeChat pushes it, up to about 10 minutes. Check provider status in the top bar.

Detailed steps and multi-instance notes are in section 7 of [`docs/deployment.md`](https://gitee.com/qiuxsgit/wx-component-pro-workspace/blob/master/docs/deployment.md).

## Pages

| Route | Tasks |
| --- | --- |
| `/setup`, `/login` | Initialize the provider and sign in |
| Dashboard `/` | View customer, workspace and authorization trends. Check provider status in the top bar. |
| `/customers/accounts`, `/customers/tenants` | Manage customers and workspaces. Open WeChat accounts from workspace details. |
| `/customers/tenants/:tid/authorizers/:appid` | Inspect permissions and configure event delivery. Manage Mini Program releases, reviews, domains, categories and privacy. |
| `/platform/*` | Manage templates, callback and token logs, reconciliation, administrators, site settings, SMS, AI configuration and usage, and MCP tokens |

Start new authorizations in the WeChat Workbench. Manage articles, menus and automatic replies in the [Official Account Workbench](https://gitee.com/qiuxsgit/wx-component-pro-oa-web).

## Quality gate

All four checks must pass before committing:

```bash
npm run typecheck && npm run lint && npm run test && npm run build
```

Coding rules are in [`.claude/rules/frontend.md`](.claude/rules/frontend.md); the contribution process is in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

[AGPL-3.0-only](LICENSE)
