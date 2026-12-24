# -*- coding: utf-8 -*-
"""生成前端静态数据文件 public/js/data.js。

数据来源：
- 文案与六十四卦卦辞：直接来自 app.core.texts / app.core.liuyao（保证与后端一致）；
- 节气交接时刻（1899–2101 每年 12 节）、农历年历表（1900–2100 每年每月大小及闰月）、
  六十甲子纳音、农历月/日/生肖中文名：由 lunar_python 预计算成紧凑数据表，
  供浏览器端 astro.js 离线推算四柱、大运与农历日期。

用法：.venv/bin/python tools/build_js_data.py
"""
from __future__ import annotations

import calendar
import json
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from lunar_python import Lunar, LunarYear, Solar  # noqa: E402
from lunar_python.util import LunarUtil  # noqa: E402

from app.core import liuyao as LY  # noqa: E402
from app.core import texts as T  # noqa: E402

OUT = ROOT / "public" / "js" / "data.js"

JIE_KEYS = ["小寒", "立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪"]
JIE_BASE_YEAR = 1899
JIE_END_YEAR = 2101
LUNAR_BASE_YEAR = 1899  # 覆盖公历 1900-01-01 起（此时仍属农历 1899 年腊月）
LUNAR_END_YEAR = 2100
EPOCH_JDN = 2440588  # 1970-01-01 的儒略日数


def _day_num(y: int, m: int, d: int) -> int:
    return (date(y, m, d) - date(1970, 1, 1)).days


def build_jie() -> list:
    """每年的 12 个「节」交接时刻，单位：自 1970-01-01 00:00 起的秒数（按民用钟表时间）。"""
    out = []
    for y in range(JIE_BASE_YEAR, JIE_END_YEAR + 1):
        table = Solar.fromYmd(y, 6, 1).getLunar().getJieQiTable()
        row = []
        for k in JIE_KEYS:
            s = table[k]
            assert s.getYear() == y, (y, k, s.toYmdHms())
            secs = calendar.timegm((s.getYear(), s.getMonth(), s.getDay(), s.getHour(), s.getMinute(), s.getSecond(), 0, 0, 0))
            row.append(int(secs))
        assert len(row) == 12
        out.append(row)
    return out


def build_lunar() -> list:
    """农历年表：每年 [正月初一的日序数（1970-01-01 起的天数）, 闰月(0 表示无闰), [各月天数]]。"""
    out = []
    for y in range(LUNAR_BASE_YEAR, LUNAR_END_YEAR + 1):
        ly = LunarYear.fromYear(y)
        months = [m for m in ly.getMonths() if m.getYear() == y]
        assert len(months) in (12, 13), (y, len(months))
        start = Lunar.fromYmd(y, 1, 1).getSolar()
        start_day = _day_num(start.getYear(), start.getMonth(), start.getDay())
        leap = ly.getLeapMonth()
        lengths = [m.getDayCount() for m in months]
        # 月份顺序应为 1..12，闰月紧跟在同月之后
        expect = []
        for m in range(1, 13):
            expect.append(m)
            if leap == m:
                expect.append(-m)
        assert [m.getMonth() for m in months] == expect, (y, [m.getMonth() for m in months])
        out.append([start_day, leap, lengths])
    return out


def build_nayin() -> list:
    jiazi = list(LunarUtil.JIA_ZI)
    return [LunarUtil.NAYIN[gz] for gz in jiazi]


def build_texts() -> dict:
    names = [
        "DAY_MASTER_TEXT", "SHISHEN_TEXT", "GEJU_TEXT", "STRENGTH_TEXT",
        "ELEMENT_STRONG_TEXT", "ELEMENT_WEAK_TEXT", "LIUQIN_MEANING",
        "CATEGORY_INFO", "LIUYAO_VERDICT_TEXT", "LIUYAO_ADVICE",
        "SPOUSE_PALACE_TEXT", "SPOUSE_STAR_TEXT", "ELEMENT_PARTNER_TRAIT",
        "MATCH_RATINGS",
    ]
    data = {}
    for n in names:
        v = getattr(T, n)
        if n == "MATCH_RATINGS":
            v = [list(x) for x in v]
        data[n] = v
    return data


def build_king_wen() -> list:
    return [[u, l, name, guaci, xiangyi] for (u, l), (name, guaci, xiangyi) in LY.KING_WEN.items()]


def main() -> None:
    texts = build_texts()
    king_wen = build_king_wen()
    jie = build_jie()
    lunar = build_lunar()
    nayin = build_nayin()
    month_cn = [Lunar.fromYmd(2024, m, 1).getMonthInChinese() for m in range(1, 13)]
    day_cn = [Lunar.fromYmd(2024, 2, d).getDayInChinese() for d in range(1, 31)]
    zodiac = list(LunarUtil.SHENGXIAO[1:])
    assert len(zodiac) == 12 and len(day_cn) == 30 and len(month_cn) == 12

    dumps = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))  # noqa: E731
    parts = [
        "/* 自动生成：python tools/build_js_data.py（请勿手改） */",
        "(function (GX) {",
        "  'use strict';",
        "  GX.TEXTS = " + dumps(texts) + ";",
        "  GX.KING_WEN = " + dumps(king_wen) + ";",
        "  GX.JIE_BASE_YEAR = %d;" % JIE_BASE_YEAR,
        "  GX.JIE = " + dumps(jie) + ";",
        "  GX.LUNAR_BASE_YEAR = %d;" % LUNAR_BASE_YEAR,
        "  GX.LUNAR = " + dumps(lunar) + ";",
        "  GX.NAYIN = " + dumps(nayin) + ";",
        "  GX.MONTH_CN = " + dumps(month_cn) + ";",
        "  GX.DAY_CN = " + dumps(day_cn) + ";",
        "  GX.ZODIAC = " + dumps(zodiac) + ";",
        "})(globalThis.GX = globalThis.GX || {});",
        "",
    ]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(parts), encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, "bytes; jie years:", len(jie), "lunar years:", len(lunar))
    print("month_cn:", month_cn, "zodiac:", "".join(zodiac), "nayin[0..3]:", nayin[:4])


if __name__ == "__main__":
    main()
