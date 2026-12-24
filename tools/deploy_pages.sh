#!/usr/bin/env bash
# 将 public/ 静态产物发布到 GitHub Pages（gh-pages 分支）。
# 用法：tools/deploy_pages.sh   （需要本机已配置对 GitHub 仓库的推送权限）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE_NAME="${PAGES_REMOTE:-origin}"
REMOTE_URL="$(git -C "$ROOT" remote get-url "$REMOTE_NAME")"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cp -R "$ROOT/public/." "$TMP/"
touch "$TMP/.nojekyll"

cd "$TMP"
git init -b gh-pages -q
git config user.name "lizhuang.zz"
git config user.email "56008055+bxnldxnfw@users.noreply.github.com"
git add -A
git commit -q -m "deploy: 观象静态站点 $(date '+%Y-%m-%d %H:%M')"
git push -q --force "$REMOTE_URL" gh-pages

echo "已发布到 gh-pages，稍候片刻访问：https://bxnldxnfw.github.io/guanxiang/"
