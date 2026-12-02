#!/usr/bin/env bash
#
# deploy.sh — 构建前端产物并同步到目标机的静态目录。
#
# 前端是纯静态文件：没有进程、不需要重启、不需要健康检查。
# 这个脚本做的全部事情就是 build 出 dist/，再 rsync 到 Nginx 的 root 目录。
#
# 必需环境变量（由 Jenkins job 导出）：
#   wxc_admin_host   ssh 目标，逗号分隔；如 "root@nginx1"
#   wxc_admin_path   每台机上的静态目录绝对路径；如 "/web/deploy/wx-component-pro-admin"
#
# 可选：
#   SSH_OPTS         附加 ssh 参数；缺省 "-o BatchMode=yes"
#   BUILD_NUMBER     Jenkins 构建号，写进 version.json
#
# 目标机必须已配好免密 ssh（公钥），且 Nginx 的 root 指向 wxc_admin_path。

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

SSH_OPTS="${SSH_OPTS:--o BatchMode=yes}"
DIST_DIR="$REPO_ROOT/dist"

log() { printf '%s %s\n' "[$(date '+%Y-%m-%d %H:%M:%S')]" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

# --- 构建节点自检 -------------------------------------------------------------
# 走 Jenkins 时 node/npm 由流水线的 tools 块（全局工具 node-v20.19.4）放进 PATH，
# 这道自检只会在有人绕过流水线、在自己机器上直接跑本脚本时触发。
# 留着它是因为 Node 太老时，失败会以各种奇怪的语法错误出现在 vite/tsc 内部，看不出根因。
check_node() {
  command -v node >/dev/null 2>&1 || die "PATH 里没有 node。本地跑请先 nvm use（见 .nvmrc）；走 Jenkins 请检查全局工具 node-v20.19.4 是否配好。"
  command -v npm  >/dev/null 2>&1 || die "PATH 里没有 npm。"

  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  if [[ "$major" -lt 20 ]]; then
    die "Node 版本过低：$(node -v)，需要 20+（见 .nvmrc）。"
  fi
  log "node $(node -v) / npm $(npm -v)"
}

# --- 构建 ---------------------------------------------------------------------
# npm ci 而不是 npm install：前者严格按 package-lock.json 装，
# 保证构建节点上装出来的依赖树与本地一致；后者会顺手改 lock 文件。
#
# [重要] 这里**不跑 typecheck / lint / test**（2026-09-15 起，连带去掉了 SKIP_TESTS 开关）：
# 质量门控是提交前的事，没过的代码不会进 master，而部署发的就是 master 的 HEAD；
# 在部署路径上重跑一遍只是让每次发布多等两分钟，还得配一个「紧急时跳过」的开关供人绕过。
# 类型错误照样发不出去 —— npm run build 本身是 `tsc -b && vite build`。
build() {
  cd "$REPO_ROOT"

  log "installing dependencies (npm ci)"
  npm ci --no-audit --no-fund

  log "--- build ---"
  # build 脚本里带了 tsc -b，类型不过这一步就失败。
  npm run build

  [[ -f "$DIST_DIR/index.html" ]] || die "构建没有产出 $DIST_DIR/index.html"
  log "built $(find "$DIST_DIR" -type f | wc -l | xargs) files into dist/"
}

# --- 版本信息 -----------------------------------------------------------------
# 写一个 version.json 进产物根目录。部署后浏览器直接访问 /version.json 就能确认
# 「线上这份到底是哪个 commit 构建的」—— 静态站点没有启动日志可查，
# 没有这个文件就只能靠 asset 文件名的 hash 去猜。
write_version() {
  local rev build_num built_at
  rev="$( cd "$REPO_ROOT" && git rev-parse HEAD 2>/dev/null || echo unknown )"
  build_num="${BUILD_NUMBER:-0}"
  built_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  printf '{"rev":"%s","buildNum":"%s","builtAt":"%s"}\n' \
    "$rev" "$build_num" "$built_at" > "$DIST_DIR/version.json"
  log "version.json: rev=${rev:0:7} buildNum=$build_num builtAt=$built_at"
}

# --- 目标机解析 ---------------------------------------------------------------
parse_hosts() {
  : "${wxc_admin_host:?wxc_admin_host is not set — export it in the Jenkins job}"
  : "${wxc_admin_path:?wxc_admin_path is not set — export it in the Jenkins job}"

  # 兜一道绝对路径校验：这个值会拼进 rsync 的目标与 --delete 的作用域，
  # 写成相对路径会同步到 ssh 登录用户的家目录下，而 --delete 会在那里删文件。
  [[ "$wxc_admin_path" == /* ]] || die "wxc_admin_path 必须是绝对路径，当前是 '$wxc_admin_path'"
  [[ "$wxc_admin_path" != "/" ]] || die "wxc_admin_path 不能是 /"

  local raw host
  IFS=',' read -r -a __HOSTS <<< "$wxc_admin_host"
  TARGETS=()
  for raw in "${__HOSTS[@]}"; do
    host="$(printf '%s' "$raw" | xargs)"
    [[ -n "$host" ]] && TARGETS+=("$host")
  done
  [[ ${#TARGETS[@]} -gt 0 ]] || die "no usable host parsed from wxc_admin_host='$wxc_admin_host'"
  log "deploying to ${#TARGETS[@]} host(s): ${TARGETS[*]}"
}

# --- 单台同步 -----------------------------------------------------------------
#
# [重要] 分两趟 rsync，顺序不能反：
#   第一趟不带 --delete，先把新文件（含新的 assets/*.js）全部传上去；
#   第二趟才带 --delete，清掉上一版遗留的旧 asset。
# 一趟搞定的话，rsync 可能先传 index.html 再传 assets/ —— 中间那几百毫秒里
# 新 index.html 引用的 js 还不存在，此刻刷新页面就是白屏。
# 前端产物一共几百 KB，多传一趟的代价可以忽略。
deploy_to_host() {
  local host="$1"

  log "[$host] ensuring $wxc_admin_path exists"
  # shellcheck disable=SC2086
  ssh $SSH_OPTS "$host" "mkdir -p '$wxc_admin_path'" || return $?

  log "[$host] pass 1/2 — 上传新文件（不删旧的）"
  # shellcheck disable=SC2086
  rsync -az --chmod=D755,F644 -e "ssh $SSH_OPTS" \
    "$DIST_DIR/" "$host:$wxc_admin_path/" || return $?

  log "[$host] pass 2/2 — 清理上一版遗留文件"
  # shellcheck disable=SC2086
  rsync -az --delete --chmod=D755,F644 -e "ssh $SSH_OPTS" \
    "$DIST_DIR/" "$host:$wxc_admin_path/" || return $?

  # 落地自检：index.html 引用的每个 asset 都得在目标机上真的存在。
  # rsync 报成功但文件不全（磁盘满、权限）时，这一步能当场发现，
  # 而不是等使用者打开页面看到白屏。
  log "[$host] verifying assets referenced by index.html"
  # shellcheck disable=SC2086
  ssh $SSH_OPTS "$host" "bash -s" <<REMOTE || return $?
set -euo pipefail
cd '$wxc_admin_path'
missing=0
for ref in \$(grep -oE '/assets/[A-Za-z0-9._-]+' index.html | sort -u); do
  if [ ! -f ".\$ref" ]; then
    echo "缺失: \$ref" >&2
    missing=1
  fi
done
[ "\$missing" -eq 0 ] || { echo "index.html 引用的文件在目标机上不全" >&2; exit 1; }
echo "assets ok"
REMOTE
}

# --- 多台扇出 -----------------------------------------------------------------
deploy_all() {
  local host
  declare -a FAILED=()
  for host in "${TARGETS[@]}"; do
    if deploy_to_host "$host"; then
      log "[$host] deploy complete"
    else
      log "ERROR: [$host] deploy failed" >&2
      FAILED+=("$host")
    fi
  done

  if [[ ${#FAILED[@]} -gt 0 ]]; then
    die "deploy failed on ${#FAILED[@]}/${#TARGETS[@]} host(s): ${FAILED[*]}"
  fi
  log "deploy complete on all ${#TARGETS[@]} host(s)"
}

# 顺序有意：先把「配置对不对」全部查完（node 版本、目标机、路径），再动手构建。
# 反过来的话，一个写错的 wxc_admin_path 要等 npm ci + build 跑完一分多钟才报出来。
check_node
parse_hosts
build
write_version
deploy_all

log "完成。Nginx 的 root 需指向 ${wxc_admin_path}，且未知路径回落到 /index.html（SPA）。"
log "线上版本可用 /version.json 确认。"
