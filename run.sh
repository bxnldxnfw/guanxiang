#!/usr/bin/env bash
# 一键启动「观象 · 命理推演」
set -e
cd "$(dirname "$0")"

if [ ! -x .venv/bin/python ]; then
  echo "首次运行：创建虚拟环境并安装依赖…"
  if command -v uv >/dev/null 2>&1; then
    uv venv .venv
    uv pip install --python .venv/bin/python -r requirements.txt
  else
    python3 -m venv .venv
    .venv/bin/python -m pip install -r requirements.txt
  fi
fi

PORT="${PORT:-8770}"
echo "观象已启动： http://127.0.0.1:${PORT}"
exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port "${PORT}"
