# -*- coding: utf-8 -*-
"""引擎对拍（Python 侧）：以 FastAPI 接口/后端引擎为基准，校验 public/js 下的前端引擎。

用法：.venv/bin/python tools/parity_engine.py [每类随机样本数] [--only bazi,liuyao,single,pair]
"""
from __future__ import annotations

import calendar
import json
import random
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fastapi import HTTPException  # noqa: E402

from app.core import texts as T  # noqa: E402
from app.core.marriage import analyze_pair, analyze_single  # noqa: E402
from app.main import LiuyaoRequest, Profile, api_bazi, api_liuyao_cast  # noqa: E402

NOW = datetime(2026, 12, 24, 12, 0, 0)


def rand_profile(rng: random.Random, allow_invalid: bool = False) -> dict:
    cal = rng.choice(["solar", "solar", "lunar"])
    g = rng.choice(["male", "female"])
    y = rng.randint(1920, 2030)
    mo = rng.randint(1, 12)
    if cal == "solar":
        d = rng.randint(1, 28 if not allow_invalid else 31)
        return {"name": rng.choice(["", "甲", "测试者", "张三"]), "gender": g, "calendar": "solar",
                "year": y, "month": mo, "day": d, "hour": rng.randint(0, 23), "minute": rng.randint(0, 59), "is_leap": False}
    d = rng.randint(1, 29 if not allow_invalid else 30)
    return {"name": rng.choice(["", "乙", "李四"]), "gender": g, "calendar": "lunar",
            "year": y, "month": mo, "day": d, "hour": rng.randint(0, 23), "minute": rng.randint(0, 59),
            "is_leap": rng.choice([False, True]) if allow_invalid else False}


def fixed_profiles() -> list:
    return [
        {"name": "测试", "gender": "male", "calendar": "solar", "year": 1995, "month": 8, "day": 15, "hour": 14, "minute": 30},
        {"name": "", "gender": "female", "calendar": "solar", "year": 2000, "month": 1, "day": 1, "hour": 23, "minute": 30},
        {"name": "闰八月", "gender": "female", "calendar": "lunar", "year": 1995, "month": 8, "day": 15, "hour": 14, "minute": 30, "is_leap": True},
        {"name": "lunar", "gender": "male", "calendar": "lunar", "year": 2024, "month": 1, "day": 1, "hour": 0, "minute": 0},
        {"name": "x", "gender": "male", "calendar": "solar", "year": 1984, "month": 2, "day": 4, "hour": 23, "minute": 19},
        {"name": "y", "gender": "female", "calendar": "solar", "year": 2026, "month": 12, "day": 24, "hour": 10, "minute": 0},
        {"name": "z", "gender": "male", "calendar": "solar", "year": 1900, "month": 1, "day": 1, "hour": 0, "minute": 0},
        {"name": "w", "gender": "female", "calendar": "lunar", "year": 2025, "month": 6, "day": 1, "hour": 12, "minute": 0, "is_leap": True},
        {"name": "v", "gender": "male", "calendar": "solar", "year": 2100, "month": 12, "day": 31, "hour": 23, "minute": 59},
    ]


def build_bazi_cases(rng: random.Random, n: int) -> list:
    cases = fixed_profiles()
    for _ in range(n):
        cases.append(rand_profile(rng, allow_invalid=True))
    # 非法日期
    cases += [
        {"name": "bad", "gender": "male", "calendar": "solar", "year": 2023, "month": 2, "day": 29, "hour": 12, "minute": 0},
        {"name": "bad", "gender": "male", "calendar": "lunar", "year": 2024, "month": 1, "day": 30, "hour": 12, "minute": 0},
        {"name": "bad", "gender": "male", "calendar": "lunar", "year": 2024, "month": 3, "day": 1, "hour": 12, "minute": 0, "is_leap": True},
    ]
    return cases


def build_liuyao_cases(rng: random.Random, n: int) -> list:
    cases = []
    cats = list(T.CATEGORY_INFO.keys())
    dts = ["2026-12-24 10:00", "2000-01-01 23:30", "1995-08-15 14:30", "2025-08-01 09:15:30",
           "2024-02-04 16:27", "2024-02-04 16:28", "2023-03-22 08:00", "1984-02-04 23:19", "2026-02-04 04:02",
           "2026-12-07 10:52", "2026-12-07 10:53", "2021-02-12 00:00"]
    # 64 卦全量 + 全动/全静 + 动爻组合
    hex_lines = []
    for mask in range(64):
        bits = [(mask >> i) & 1 for i in range(6)]
        hex_lines.append([7 if b else 8 for b in bits])
    for hx in hex_lines:
        cases.append({"question": "测试", "category": rng.choice(cats), "gender": rng.choice([None, "male", "female"]),
                      "method": "manual", "dt": rng.choice(dts), "manual": hx})
    for which in (6, 9):
        for mask in range(64):
            bits = [(mask >> i) & 1 for i in range(6)]
            hx = [(9 if which == 9 else 7) if b else (6 if which == 6 else 8) for b in bits]
            cases.append({"question": "", "category": rng.choice(cats), "gender": rng.choice(["male", "female"]),
                          "method": "manual", "dt": rng.choice(dts), "manual": hx})
    # 随机六爻（各值等概率混合）
    for _ in range(n):
        meth = rng.choice(["manual", "time", "number", "time", "manual"])
        dt = "%04d-%02d-%02d %02d:%02d" % (rng.randint(1920, 2030), rng.randint(1, 12), rng.randint(1, 28),
                                            rng.randint(0, 23), rng.randint(0, 59))
        if meth == "manual":
            req = {"question": rng.choice(["", "问感情", "工作如何"]), "category": rng.choice(cats),
                   "gender": rng.choice([None, "", "male", "female"]),
                   "method": "manual", "dt": dt, "manual": [rng.choice([6, 7, 8, 9]) for _ in range(6)]}
        elif meth == "number":
            req = {"question": "", "category": rng.choice(cats), "gender": rng.choice([None, "male", "female"]),
                   "method": "number", "dt": dt, "numbers": [rng.randint(1, 999), rng.randint(1, 999), rng.randint(1, 99)]}
        else:
            req = {"question": "时间起卦", "category": rng.choice(cats), "gender": rng.choice([None, "male", "female"]),
                   "method": "time", "dt": dt}
        cases.append(req)
    # 分类 × 性别 × 同一卦
    for cat in cats:
        for g in (None, "male", "female"):
            req = {"question": "", "category": cat, "method": "manual", "dt": "2026-12-24 10:00",
                   "manual": [9, 7, 8, 6, 7, 8]}
            if g is not None:
                req["gender"] = g
            cases.append(req)
    # 错误分支
    cases += [
        {"method": "number", "dt": "2026-12-24 10:00", "numbers": [1, 2]},
        {"method": "number", "dt": "2026-12-24 10:00", "numbers": [1, 2, 0]},
        {"method": "manual", "dt": "2026-12-24 10:00", "manual": [6, 7, 8, 9, 7]},
        {"method": "manual", "dt": "2026-12-24 10:00", "manual": [6, 7, 8, 9, 7, 5]},
        {"method": "time", "dt": "2026/13/40 10:00"},
        {"method": "time", "dt": "not-a-date"},
        {"method": "time", "dt": "2026-12-24 10:00", "gender": "other"},
        {"method": "bogus", "dt": "2026-12-24 10:00"},
    ]
    return cases


def build_single_cases(rng: random.Random, n: int) -> list:
    return fixed_profiles() + [rand_profile(rng, allow_invalid=False) for _ in range(n)] + [
        {"name": "bad", "gender": "male", "calendar": "lunar", "year": 2024, "month": 1, "day": 30, "hour": 12, "minute": 0},
    ]


def build_pair_cases(rng: random.Random, n: int) -> list:
    fps = fixed_profiles()
    cases = [{"a": fps[0], "b": fps[1]}, {"a": fps[2], "b": fps[3]}, {"a": fps[4], "b": fps[5]}]
    for _ in range(n):
        cases.append({"a": rand_profile(rng), "b": rand_profile(rng)})
    cases.append({"a": fps[0], "b": {"name": "bad", "gender": "male", "calendar": "lunar", "year": 2024, "month": 1, "day": 30, "hour": 12, "minute": 0}})
    return cases


def diff(a, b, path=""):
    out = []
    if isinstance(a, bool) != isinstance(b, bool):
        return [(path, a, b)]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        if abs(float(a) - float(b)) > 1e-9:
            out.append((path, a, b))
        return out
    if type(a) != type(b):
        return [(path, a, b)]
    if isinstance(a, dict):
        for k in a:
            if k not in b:
                out.append((path + "." + k, a[k], "<missing>"))
            else:
                out += diff(a[k], b[k], path + "." + k)
        for k in b:
            if k not in a:
                out.append((path + "." + k, "<missing>", b[k]))
    elif isinstance(a, list):
        if len(a) != len(b):
            return [(path, "len=%d" % len(a), "len=%d" % len(b))]
        for i, (x, y) in enumerate(zip(a, b)):
            out += diff(x, y, path + "[%d]" % i)
    else:
        if a != b:
            out.append((path, a, b))
    return out


def py_bazi(profile: dict):
    try:
        return {"ok": True, "data": api_bazi(Profile(**profile))}
    except HTTPException as e:
        return {"ok": False, "error": e.detail}
    except Exception as e:  # pydantic 校验错误等
        return {"ok": False, "error": "VALIDATION:" + str(e)[:80]}


def py_liuyao(req: dict):
    try:
        return {"ok": True, "data": api_liuyao_cast(LiuyaoRequest(**req))}
    except HTTPException as e:
        return {"ok": False, "error": e.detail}
    except Exception as e:
        return {"ok": False, "error": "VALIDATION:" + str(e)[:80]}


def py_single(profile: dict):
    try:
        return {"ok": True, "data": analyze_single(profile, now=NOW)}
    except ValueError as e:
        return {"ok": False, "error": str(e)}
    except Exception as e:
        return {"ok": False, "error": "VALIDATION:" + str(e)[:80]}


def py_pair(c: dict):
    try:
        return {"ok": True, "data": analyze_pair(c["a"], c["b"], now=NOW)}
    except ValueError as e:
        return {"ok": False, "error": str(e)}
    except Exception as e:
        return {"ok": False, "error": "VALIDATION:" + str(e)[:80]}


def main() -> None:
    args = sys.argv[1:]
    only = None
    if "--only" in args:
        i = args.index("--only")
        only = set(args[i + 1].split(","))
        del args[i:i + 2]
    n = int(args[0]) if args else 200
    rng = random.Random(20261224)
    want = lambda k: (only is None or k in only)  # noqa: E731

    inputs: dict = {}
    if want("bazi"):
        inputs["bazi"] = build_bazi_cases(rng, n)
    if want("liuyao"):
        inputs["liuyao"] = build_liuyao_cases(rng, n)
    if want("single"):
        inputs["single"] = build_single_cases(rng, n)
    if want("pair"):
        inputs["pair"] = build_pair_cases(rng, n)
    inputs["nowYear"] = NOW.year

    with tempfile.TemporaryDirectory() as td:
        cin = Path(td) / "in.json"
        cout = Path(td) / "out.json"
        cin.write_text(json.dumps(inputs, ensure_ascii=False), encoding="utf-8")
        subprocess.run(["node", str(ROOT / "tools" / "parity_engine.js"), str(cin), str(cout)], check=True)
        js_out = json.loads(cout.read_text(encoding="utf-8"))

    total_bad = 0
    py_funcs = {"bazi": py_bazi, "liuyao": py_liuyao, "single": py_single, "pair": py_pair}
    for section in ("bazi", "liuyao", "single", "pair"):
        if section not in inputs:
            continue
        cases = inputs[section]
        bad = 0
        shown = 0
        for c, jr in zip(cases, js_out[section]):
            pr = py_funcs[section](c)
            # JS 未实现该模块时跳过
            if pr["ok"] and not jr["ok"] and "is not a function" in jr.get("error", ""):
                bad = 0
                break
            if pr["ok"] != jr["ok"]:
                bad += 1
                if shown < 5:
                    shown += 1
                    print("[%s] OK-DIFF %s\n   py=%s\n   js=%s" % (section, json.dumps(c, ensure_ascii=False)[:200], pr.get("error"), jr.get("error")))
                continue
            if not pr["ok"]:
                if pr["error"] != jr["error"]:
                    bad += 1
                    if shown < 5:
                        shown += 1
                        print("[%s] ERR-DIFF %s\n   py=%s\n   js=%s" % (section, json.dumps(c, ensure_ascii=False)[:200], pr["error"], jr["error"]))
                continue
            d = diff(pr["data"], jr["data"])
            if d:
                bad += 1
                if shown < 5:
                    shown += 1
                    print("[%s] MISMATCH %s" % (section, json.dumps(c, ensure_ascii=False)[:240]))
                    for it in d[:10]:
                        print("    ", it[0], "py=", repr(it[1])[:150], "js=", repr(it[2])[:150])
        total_bad += bad
        print("[%s] cases=%d mismatches=%d" % (section, len(cases), bad))
    sys.exit(1 if total_bad else 0)


if __name__ == "__main__":
    main()
