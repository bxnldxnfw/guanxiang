# -*- coding: utf-8 -*-
"""历法对拍（Python 侧）：以 lunar_python 为基准，校验 public/js/astro.js 的离线推算。

用法：.venv/bin/python tools/parity_astro.py [随机样本数]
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

from lunar_python import Solar  # noqa: E402

from app.core import constants as C  # noqa: E402

PY = sys.executable


def ref_chart(c: dict) -> dict:
    solar = Solar.fromYmdHms(c["y"], c["mo"], c["d"], c["h"], c["mi"], c["s"])
    lunar = solar.getLunar()
    ec = lunar.getEightChar()
    gender = 1 if c["gender"] == "male" else 0
    yun = ec.getYun(gender)
    dayun = []
    for idx, d in enumerate(yun.getDaYun()):
        if idx == 0:
            continue
        gz = d.getGanZhi()
        if not gz:
            continue
        dayun.append({
            "gz": gz, "startYear": d.getStartYear(), "endYear": d.getEndYear(),
            "startAge": d.getStartAge(), "endAge": d.getEndAge(),
        })
    caps = ["Year", "Month", "Day", "Time"]
    pillars = []
    for cap in caps:
        pillars.append({
            "gz": getattr(ec, "get" + cap)(),
            "nayin": getattr(ec, "get" + cap + "NaYin")(),
            "dishi": getattr(ec, "get" + cap + "DiShi")(),
            "xunkong": getattr(ec, "get" + cap + "XunKong")(),
        })
    return {
        "pillars": pillars,
        "taiYuan": ec.getTaiYuan(),
        "mingGong": ec.getMingGong(),
        "shengGong": ec.getShenGong(),
        "lunar": {
            "year": lunar.getYear(), "month": lunar.getMonth(), "day": lunar.getDay(),
            "yearGZ": lunar.getYearInGanZhi(), "monthCN": lunar.getMonthInChinese(),
            "dayCN": lunar.getDayInChinese(), "zodiac": lunar.getYearShengXiao(),
            "timeZhi": lunar.getTimeZhi(),
        },
        "yun": {
            "forward": bool(yun.isForward()),
            "startYear": yun.getStartYear(), "startMonth": yun.getStartMonth(),
            "startDay": yun.getStartDay(), "startSolar": yun.getStartSolar().toYmd(),
            "dayun": dayun,
        },
    }


def build_cases(n_random: int) -> list:
    rng = random.Random(20261224)
    cases = []

    def add(y, mo, d, h, mi, s, gender):
        cases.append({"y": y, "mo": mo, "d": d, "h": h, "mi": mi, "s": s, "gender": gender})

    # 固定样例
    for g in ("male", "female"):
        add(1995, 8, 15, 14, 30, 0, g)
        add(2000, 1, 1, 12, 30, 0, g)
        add(2000, 1, 1, 22, 30, 0, g)
        add(2000, 1, 1, 23, 0, 0, g)
        add(2000, 1, 1, 23, 30, 0, g)
        add(2000, 1, 1, 23, 59, 59, g)
        add(2000, 1, 2, 0, 0, 0, g)
        add(2000, 1, 2, 0, 30, 0, g)
        add(1984, 2, 4, 23, 19, 0, g)
        add(2026, 12, 24, 10, 0, 0, g)
        add(1900, 1, 1, 0, 0, 0, g)
        add(2100, 12, 31, 23, 59, 0, g)
    # 节气边界：每个样本年份取 12 个节交接时刻及其前后 1 秒
    for y in list(range(1900, 2101, 7)) + [1900, 1984, 1995, 2000, 2023, 2024, 2025, 2026, 2027, 2031, 2099, 2100]:
        table = Solar.fromYmd(y, 6, 1).getLunar().getJieQiTable()
        for k in ["小寒", "立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪"]:
            s = table[k]
            if s.getYear() != y:
                continue
            base = datetime(s.getYear(), s.getMonth(), s.getDay(), s.getHour(), s.getMinute(), s.getSecond())
            for delta in (-1, 0, 1):
                dt = datetime.fromtimestamp(base.timestamp() + delta)
                add(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second, rng.choice(["male", "female"]))
    # 随机样本
    for _ in range(n_random):
        y = rng.randint(1900, 2100)
        mo = rng.randint(1, 12)
        d = rng.randint(1, calendar.monthrange(y, mo)[1])
        h = rng.choice([0, 1, 2, 5, 9, 11, 12, 13, 15, 17, 19, 21, 22, 23])
        mi = rng.randint(0, 59)
        add(y, mo, d, h, mi, rng.randint(0, 59), rng.choice(["male", "female"]))
    # 每月 30/31 日与 2 月 28/29
    for y in (1900, 1996, 2000, 2024, 2026, 2100):
        for mo, d in ((2, 28), (2, 29), (4, 30), (1, 31), (12, 31)):
            if d <= calendar.monthrange(y, mo)[1]:
                add(y, mo, d, 12, 0, 0, "male")
    return cases


def main() -> None:
    n_random = int(sys.argv[1]) if len(sys.argv) > 1 else 600
    cases = build_cases(n_random)
    with tempfile.TemporaryDirectory() as td:
        cin = Path(td) / "cases.json"
        cout = Path(td) / "out.json"
        cin.write_text(json.dumps(cases), encoding="utf-8")
        subprocess.run(["node", str(ROOT / "tools" / "parity_astro.js"), str(cin), str(cout)], check=True)
        js_out = json.loads(cout.read_text(encoding="utf-8"))
    mism = 0
    for c, jr in zip(cases, js_out):
        pr = ref_chart(c)
        if not jr.get("ok"):
            mism += 1
            print("JS ERROR", c, jr.get("error"))
            continue
        jr2 = {k: v for k, v in jr.items() if k != "ok"}
        if jr2 != pr:
            mism += 1
            if mism <= 8:
                print("MISMATCH", c)
                for key in pr:
                    if jr2.get(key) != pr[key]:
                        print("  ", key, "\n    py:", json.dumps(pr[key], ensure_ascii=False)[:400], "\n    js:", json.dumps(jr2.get(key), ensure_ascii=False)[:400])
    print("cases:", len(cases), "mismatches:", mism)
    sys.exit(1 if mism else 0)


if __name__ == "__main__":
    main()
