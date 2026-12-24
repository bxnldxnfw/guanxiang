# -*- coding: utf-8 -*-
"""观象 · 命理推演 —— FastAPI 服务入口。"""
from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .core import liuyao as LY
from .core import texts as T
from .core.bazi import compute_bazi
from .core.marriage import analyze_pair, analyze_single

BASE_DIR = Path(__file__).resolve().parent
# 静态资源放在项目根目录 public/：本地由 FastAPI 提供，Vercel 上由平台直接托管
STATIC_DIR = BASE_DIR.parent / "public"

app = FastAPI(title="观象 · 命理推演", description="八字排盘 · 六爻起卦 · 姻缘合婚（纯规则引擎，离线可用）", version="1.0.0")


# --------------------------------------------------------------------------
# 请求模型
# --------------------------------------------------------------------------
class Profile(BaseModel):
    name: str = ""
    gender: str = "male"          # male | female
    calendar: str = "solar"       # solar | lunar
    year: int = Field(..., ge=1900, le=2100)
    month: int = Field(..., ge=1, le=12)
    day: int = Field(..., ge=1, le=31)
    hour: int = Field(12, ge=0, le=23)
    minute: int = Field(30, ge=0, le=59)
    is_leap: bool = False


class LiuyaoRequest(BaseModel):
    question: str = ""
    category: str = "general"
    gender: Optional[str] = None
    method: str = "coin"          # coin | time | number | manual
    dt: Optional[str] = None      # 起卦时间，默认当前时间
    numbers: Optional[List[int]] = None
    manual: Optional[List[int]] = None


class PairRequest(BaseModel):
    a: Profile
    b: Profile


def _parse_dt(text: Optional[str]) -> datetime:
    if not text:
        return datetime.now()
    text = text.strip().replace("T", " ").replace("/", "-")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            continue
    raise HTTPException(status_code=400, detail="时间格式应为 YYYY-MM-DD HH:MM")


def _bad_request(exc: Exception) -> HTTPException:
    return HTTPException(status_code=400, detail=str(exc))


# --------------------------------------------------------------------------
# 页面与静态资源
# --------------------------------------------------------------------------
@app.get("/", include_in_schema=False)
def index():
    return FileResponse(str(STATIC_DIR / "index.html"))


@app.get("/styles.css", include_in_schema=False)
def styles_css():
    return FileResponse(str(STATIC_DIR / "styles.css"), media_type="text/css")


@app.get("/app.js", include_in_schema=False)
def app_js():
    return FileResponse(str(STATIC_DIR / "app.js"), media_type="application/javascript")


@app.get("/favicon.svg", include_in_schema=False)
def favicon_svg():
    return FileResponse(str(STATIC_DIR / "favicon.svg"), media_type="image/svg+xml")


@app.get("/js/{name}", include_in_schema=False)
def js_file(name: str):
    """前端离线规则引擎脚本（public/js/*.js）；公网静态托管时由平台直接提供。"""
    path = STATIC_DIR / "js" / name
    if not name.endswith(".js") or not path.is_file():
        raise HTTPException(status_code=404, detail="Not Found")
    return FileResponse(str(path), media_type="application/javascript")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(str(STATIC_DIR / "favicon.svg"), media_type="image/svg+xml")


# 兼容旧的 /static/... 引用
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "guanxiang", "time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")}


@app.get("/api/meta")
def meta():
    """前端需要的静态选项。"""
    return {
        "categories": [
            {"value": k, "label": v["label"]} for k, v in T.CATEGORY_INFO.items()
        ],
        "liuyao_methods": [
            {"value": "coin", "label": "铜钱摇卦", "desc": "三枚铜钱摇六次，最经典的六爻起卦法"},
            {"value": "time", "label": "时间起卦", "desc": "按起卦时的农历年月日时推算上卦、下卦与动爻"},
            {"value": "number", "label": "报数起卦", "desc": "心中默念所问之事，报出三个数字"},
            {"value": "manual", "label": "手动装卦", "desc": "直接选择六爻的阴阳老少"},
        ],
    }


# --------------------------------------------------------------------------
# 八字
# --------------------------------------------------------------------------
@app.post("/api/bazi")
def api_bazi(profile: Profile):
    try:
        return compute_bazi(profile.model_dump())
    except ValueError as exc:
        raise _bad_request(exc)


# --------------------------------------------------------------------------
# 六爻
# --------------------------------------------------------------------------
@app.post("/api/liuyao/cast")
def api_liuyao_cast(req: LiuyaoRequest):
    dt = _parse_dt(req.dt)
    method = req.method
    coins_info = None
    try:
        if method == "coin":
            coins = LY.cast_coins()
            lines = [c["value"] for c in coins]
            coins_info = coins
            detail = "三枚铜钱摇卦：背为阳面、字为阴面；一背少阳、两背少阴、三背老阳、三字老阴。"
        elif method == "time":
            res = LY.cast_time(dt)
            lines, detail = res["lines"], res["detail"]
        elif method == "number":
            nums = req.numbers or []
            if len(nums) != 3:
                raise ValueError("报数起卦需要恰好三个正整数")
            res = LY.cast_numbers(nums[0], nums[1], nums[2])
            lines, detail = res["lines"], res["detail"]
        elif method == "manual":
            res = LY.cast_manual(req.manual or [])
            lines, detail = res["lines"], res["detail"]
        else:
            raise ValueError("不支持的起卦方式：%s" % method)
        if req.gender not in (None, "", "male", "female"):
            raise ValueError("gender 必须是 male 或 female")
        result = LY.analyze(lines, dt=dt, category=req.category, gender=req.gender or None,
                            question=req.question)
    except ValueError as exc:
        raise _bad_request(exc)

    labels = {"coin": "铜钱摇卦", "time": "时间起卦", "number": "报数起卦", "manual": "手动装卦"}
    result["casting"] = {
        "method": method, "method_label": labels.get(method, method),
        "detail": detail, "lines": lines, "coins": coins_info,
    }
    return result


# --------------------------------------------------------------------------
# 姻缘
# --------------------------------------------------------------------------
@app.post("/api/marriage/single")
def api_marriage_single(profile: Profile):
    try:
        return analyze_single(profile.model_dump())
    except ValueError as exc:
        raise _bad_request(exc)


@app.post("/api/marriage/pair")
def api_marriage_pair(req: PairRequest):
    try:
        return analyze_pair(req.a.model_dump(), req.b.model_dump())
    except ValueError as exc:
        raise _bad_request(exc)


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8770"))
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, reload=False)
