# -*- coding: utf-8 -*-
"""Vercel Serverless Function（/api/marriage/single）：复用 FastAPI 应用，路由与本地完全一致。"""
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve()
while not (_ROOT / "app" / "main.py").exists() and _ROOT.parent != _ROOT:
    _ROOT = _ROOT.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from app.main import app  # noqa: E402,F401  （Vercel Python 运行时自动识别名为 app 的 ASGI 应用）
