#!/bin/bash
# Per-user LaunchAgent. Re-run after rebuilding to update the installed copy.
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ "$(uname -s)" == Darwin ]] || fail '此脚本仅适用于 macOS。'
[[ "$EUID" -ne 0 ]] || fail '请使用当前登录的桌面用户运行，不要使用 sudo。'
[[ -d "$HOME" && "$HOME" == /* && "$HOME" != / ]] || fail '无法确定用户目录。'

root="$(cd -P "$(dirname "$0")/.." && pwd)"
label=io.github.duanyuanzhe.folio-wechat
domain="gui/$EUID"
service="$domain/$label"
support="$HOME/Library/Application Support"
app="$support/FolioWechat"
marker="$app/.managed-by-folio"
server="$app/scripts/serve.mjs"
agents="$HOME/Library/LaunchAgents"
plist="$agents/$label.plist"
action="${1:-install}"
[[ "$action" == install || "$action" == --uninstall ]] || fail '仅支持安装或 --uninstall。'

# Never replace an unrelated directory, symlink, launch configuration or service.
for path in "$app" "$marker" "$app/scripts" "$server" "$app/dist" "$plist" "$app/server.log"; do
  [[ ! -L "$path" ]] || fail "拒绝修改符号链接 $path"
done
if [[ -e "$app" ]]; then
  [[ -d "$app" && -f "$marker" && "$(cat "$marker")" == "$label" ]] || fail "目录未由墨页管理，请检查 $app"
fi
if [[ -e "$plist" ]]; then
  [[ -f "$plist" && -f "$marker" &&
    "$(/usr/bin/plutil -extract Label raw "$plist")" == "$label" &&
    "$(/usr/bin/plutil -extract ProgramArguments.1 raw "$plist")" == "$server" ]] ||
    fail "已有其他同名启动项，请检查 $plist"
fi
status=''
if status="$(/bin/launchctl print "$service" 2>/dev/null)"; then
  [[ -f "$plist" && "$status" == *"$server"* ]] || fail "已有其他同名服务 $service"
else
  status=''
fi

if [[ "$action" == --uninstall ]]; then
  if [[ -n "$status" ]]; then /bin/launchctl bootout "$service"; fi
  rm -f "$plist" "$server" "$app/server.log"
  # Only remove the marked installation's build, leaving unrelated files in place.
  if [[ -f "$marker" ]]; then
    rm -rf "$app/dist"
    rm -f "$marker"
    rmdir "$app/scripts" "$app" 2>/dev/null || true
  fi
  printf '墨页本地服务已卸载。浏览器中的本地草稿未删除。\n'
  exit 0
fi

[[ -f "$root/dist/index.html" && ! -L "$root/dist" ]] || fail '找不到构建产物，请先运行 npm run build。'
[[ -z "$(find "$root/dist" -type l -print -quit)" ]] || fail 'dist 含符号链接，请清理后重新构建。'
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
node_bin="$(command -v node || true)"
[[ "$node_bin" == /* && -x "$node_bin" ]] || fail '未找到 Node.js，请先安装。'
"$node_bin" --check "$root/scripts/serve.mjs"

port="${PORT:-4176}"
[[ "$port" =~ ^[1-9][0-9]{0,4}$ && "$port" -le 65535 ]] || fail 'PORT 必须为 1 到 65535 的整数。'
url="http://127.0.0.1:$port/"
old_pid="$(awk '/^[[:space:]]*pid = / {print $3; exit}' <<< "$status")"
while read -r pid; do
  [[ -z "$pid" || "$pid" == "$old_pid" ]] ||
    fail "端口 $port 已被其他程序占用，请使用 PORT=4177 bash scripts/macos-install.sh 等命令改用空闲端口。"
done < <(/usr/sbin/lsof -nP -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)

mkdir -p "$support" "$agents"
stage="$(mktemp -d "$support/.folio-install.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
cp -R "$root/dist" "$stage/dist"
cp "$root/scripts/serve.mjs" "$stage/serve.mjs"

# plutil escapes paths with spaces, ampersands and other XML characters.
config="$stage/$label.plist"
/usr/bin/plutil -create xml1 "$config"
property() { /usr/bin/plutil -insert "$@" "$config"; }
property Label -string "$label"
property ProgramArguments -array
property ProgramArguments.0 -string "$node_bin"
property ProgramArguments.1 -string "$server"
property EnvironmentVariables -dictionary
property EnvironmentVariables.PORT -string "$port"
property RunAtLoad -bool YES
property KeepAlive -dictionary
property KeepAlive.SuccessfulExit -bool NO
property ThrottleInterval -integer 10
property StandardOutPath -string "$app/server.log"
property StandardErrorPath -string "$app/server.log"
/usr/bin/plutil -lint -s "$config"

if [[ -n "$status" ]]; then /bin/launchctl bootout "$service"; fi
mkdir -p "$app/scripts"
printf '%s\n' "$label" > "$marker"
if [[ -d "$app/dist" ]]; then mv "$app/dist" "$stage/old-dist"; fi
mv "$stage/dist" "$app/dist"
mv -f "$stage/serve.mjs" "$server"
mv -f "$config" "$plist"
/bin/launchctl enable "$service"
/bin/launchctl bootstrap "$domain" "$plist"

for attempt in {1..30}; do
  headers="$(/usr/bin/curl --noproxy '*' -fsSI --max-time 1 "$url" 2>/dev/null || true)"
  if [[ "$headers" == *'X-Folio-Server: FolioWechat'* ]]; then
    printf '墨页已启动，登录后会自动运行。\n%s\n' "$url"
    exit 0
  fi
  sleep 0.25
done
/bin/launchctl bootout "$service" 2>/dev/null || true
fail "墨页启动失败，请检查 $port 端口和日志 $app/server.log"
