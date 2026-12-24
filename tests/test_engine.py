# -*- coding: utf-8 -*-
"""引擎与接口的基础测试：python -m pytest tests -q"""
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.core import constants as C
from app.core import liuyao as LY
from app.core.bazi import compute_bazi
from app.core.marriage import analyze_pair, analyze_single
from app.main import app

NOW = datetime(2026, 12, 24, 15, 0)


# --------------------------------------------------------------------------
# 基础常量
# --------------------------------------------------------------------------
def test_ten_god():
    assert C.ten_god("甲", "甲") == "比肩"
    assert C.ten_god("甲", "乙") == "劫财"
    assert C.ten_god("甲", "丙") == "食神"
    assert C.ten_god("甲", "丁") == "伤官"
    assert C.ten_god("甲", "戊") == "偏财"
    assert C.ten_god("甲", "己") == "正财"
    assert C.ten_god("甲", "庚") == "七杀"
    assert C.ten_god("甲", "辛") == "正官"
    assert C.ten_god("甲", "壬") == "偏印"
    assert C.ten_god("甲", "癸") == "正印"


def test_branch_relations():
    assert "六合" in C.branch_relations("子", "丑")
    assert "六冲" in C.branch_relations("子", "午")
    assert "六害" in C.branch_relations("子", "未")
    assert "三合" in C.branch_relations("申", "子")
    assert "相刑" in C.branch_relations("寅", "巳")
    assert "自刑" in C.branch_relations("辰", "辰")


def test_season_state():
    assert C.season_state("木", "寅") == "旺"
    assert C.season_state("火", "寅") == "相"
    assert C.season_state("水", "寅") == "休"
    assert C.season_state("金", "寅") == "囚"
    assert C.season_state("土", "寅") == "死"


# --------------------------------------------------------------------------
# 八字
# --------------------------------------------------------------------------
PROFILE_M = {"name": "测试", "gender": "male", "calendar": "solar",
             "year": 1995, "month": 8, "day": 15, "hour": 14, "minute": 30}


def test_bazi_pillars_and_structure():
    r = compute_bazi(PROFILE_M, now=NOW)
    assert [p["gan"] + p["zhi"] for p in r["pillars"]] == ["乙亥", "甲申", "戊寅", "己未"]
    assert r["day_master"]["gan"] == "戊"
    assert r["day_master"]["element"] == "土"
    assert r["day_master"]["strength"] == "身弱"
    assert "火" in r["favor"]["favorable"] and "土" in r["favor"]["favorable"]
    assert abs(sum(r["elements"]["percents"].values()) - 100) < 0.5
    assert r["shishen"]["geju"] == "食神格"
    # 大运：阳年男顺排 / 此例乙亥年男逆排
    assert [d["ganzhi"] for d in r["luck"]["dayun"][:3]] == ["癸未", "壬午", "辛巳"]
    cur = r["luck"]["dayun"][r["luck"]["current_index"]]
    assert cur["ganzhi"] == "辛巳" and cur["is_current"]
    assert r["luck"]["current_liunian"]["year"] == 2026
    assert r["luck"]["current_liunian"]["ganzhi"] == "丙午"
    assert len(r["reading"]["personality"]) >= 3


def test_bazi_lunar_leap_month():
    r = compute_bazi({"gender": "female", "calendar": "lunar", "year": 1995, "month": 8,
                      "day": 15, "hour": 14, "minute": 30, "is_leap": True}, now=NOW)
    assert r["profile"]["solar"].startswith("1995-10-09")
    assert "闰八月" in r["profile"]["lunar"]
    assert [p["gan"] + p["zhi"] for p in r["pillars"]] == ["乙亥", "丙戌", "癸酉", "己未"]


def test_bazi_female_direction():
    r = compute_bazi({"gender": "female", "calendar": "solar", "year": 2000, "month": 1,
                      "day": 1, "hour": 0, "minute": 30}, now=NOW)
    # 己卯年（阴年）女命顺排
    assert [d["ganzhi"] for d in r["luck"]["dayun"][:3]] == ["丁丑", "戊寅", "己卯"]


def test_bazi_invalid_input():
    with pytest.raises(ValueError):
        compute_bazi({"gender": "male", "calendar": "solar", "year": 2020, "month": 2, "day": 31, "hour": 10})
    # 农历该月只有二十九天，却填三十
    with pytest.raises(ValueError):
        compute_bazi({"gender": "male", "calendar": "lunar", "year": 2024, "month": 1, "day": 30, "hour": 10})
    # 该年该月并无闰月
    with pytest.raises(ValueError):
        compute_bazi({"gender": "male", "calendar": "lunar", "year": 2024, "month": 3, "day": 1,
                      "hour": 10, "is_leap": True})


# --------------------------------------------------------------------------
# 六爻
# --------------------------------------------------------------------------
def test_king_wen_and_palaces_complete():
    assert len(LY.KING_WEN) == 64
    assert len(set(v[0] for v in LY.KING_WEN.values())) == 64
    assert len(LY.PALACES) == 64
    # 乾宫八卦
    cases = {
        "乾为天": ("乾", "本宫", 6), "天风姤": ("乾", "一世", 1), "天山遁": ("乾", "二世", 2),
        "天地否": ("乾", "三世", 3), "风地观": ("乾", "四世", 4), "山地剥": ("乾", "五世", 5),
        "火地晋": ("乾", "游魂", 4), "火天大有": ("乾", "归魂", 3),
    }
    for bits, pal in LY.PALACES.items():
        m = LY._hex_meta(bits)
        if m["name"] in cases:
            palace, stage, shi = cases[m["name"]]
            assert (m["palace"], m["stage"], m["shi"]) == (palace, stage, shi)
            assert m["ying"] == ((shi + 2) % 6) + 1


def test_qian_hexagram_zhuang_gua():
    h = LY.build_hexagram([7, 7, 7, 7, 7, 7])
    assert h["meta"]["name"] == "乾为天"
    assert h["meta"]["is_liuchong"] and not h["meta"]["is_liuhe"]
    lines = h["lines"]
    assert [(l["gan"], l["zhi"]) for l in lines] == [
        ("甲", "子"), ("甲", "寅"), ("甲", "辰"), ("壬", "午"), ("壬", "申"), ("壬", "戌")]
    assert [l["liuqin"] for l in lines] == ["子孙", "妻财", "父母", "官鬼", "兄弟", "父母"]
    assert [l["shiying"] for l in lines] == ["", "", "应", "", "", "世"]
    assert h["missing_liuqin"] == []
    ti = LY.get_time_info(datetime(2026, 12, 24, 15, 0))
    LY.attach_time(h, ti)
    # 壬日：初爻起玄武，依次 青龙 朱雀 勾陈 腾蛇 白虎
    assert [l["liushen"] for l in lines] == ["玄武", "青龙", "朱雀", "勾陈", "腾蛇", "白虎"]


def test_moving_line_and_bian_gua():
    # 初爻老阳发动：乾为天 → 天风姤
    h = LY.build_hexagram([9, 7, 7, 7, 7, 7])
    assert h["bian_meta"]["name"] == "天风姤"
    chg = h["lines"][0]["change"]
    assert (chg["gan"], chg["zhi"], chg["liuqin"]) == ("辛", "丑", "父母")


def test_time_and_number_cast():
    r = LY.cast_time(datetime(2026, 12, 24, 15, 30))
    assert len(r["lines"]) == 6 and set(r["lines"]) <= {6, 7, 8, 9}
    assert sum(1 for v in r["lines"] if v in (6, 9)) == 1
    r2 = LY.cast_numbers(8, 8, 6)
    assert r2["lines"] == [8, 8, 8, 8, 8, 6]  # 坤为地，上爻老阴动
    assert LY.build_hexagram(r2["lines"])["meta"]["name"] == "坤为地"
    with pytest.raises(ValueError):
        LY.cast_numbers(0, 1, 1)
    with pytest.raises(ValueError):
        LY.cast_manual([7, 7, 7])


def test_coin_cast_distribution():
    for seed in range(20):
        coins = LY.cast_coins()
        assert len(coins) == 6
        for c in coins:
            assert len(c["coins"]) == 3
            backs = c["coins"].count("背")
            assert c["value"] == {0: 6, 1: 7, 2: 8, 3: 9}[backs]
            assert c["moving"] == (c["value"] in (6, 9))


def test_yongshen_selection_and_fushen():
    # 天泽履：艮宫五世卦，卦中无妻财 → 伏神丙子（第5爻）
    lines = [7, 7, 8, 7, 7, 7]
    r = LY.analyze(lines, dt=datetime(2026, 12, 24, 15, 0), category="wealth", gender="male")
    assert r["ben"]["name"] == "天泽履"
    assert r["ben"]["palace_label"] == "艮宫"
    y = r["yongshen"]
    assert y["liuqin"] == "妻财" and y["is_fushen"] and y["positions"] == [5]
    assert y["zhi"] == "子" and y["element"] == "水"
    assert any("伏" in s["title"] for s in r["signals"])
    # 用神取六亲：男测感情取妻财，女测感情取官鬼
    r_m = LY.analyze([7, 7, 7, 7, 7, 7], dt=datetime(2026, 12, 24, 15, 0), category="love", gender="male")
    assert r_m["yongshen"]["liuqin"] == "妻财" and r_m["yongshen"]["positions"] == [2]
    r_f = LY.analyze([7, 7, 7, 7, 7, 7], dt=datetime(2026, 12, 24, 15, 0), category="love", gender="female")
    assert r_f["yongshen"]["liuqin"] == "官鬼" and r_f["yongshen"]["positions"] == [4]
    # 健康 / 综合 → 世爻为用神
    r_h = LY.analyze([7, 7, 7, 7, 7, 7], dt=datetime(2026, 12, 24, 15, 0), category="health")
    assert r_h["yongshen"]["liuqin"] == "世爻" and r_h["yongshen"]["is_shi"]


def test_liuyao_analysis_shape():
    lines = LY.cast_time(datetime(2026, 12, 24, 15, 30))["lines"]
    r = LY.analyze(lines, dt=datetime(2026, 12, 24, 15, 30), category="career", gender="male", question="工作")
    assert r["verdict"]["level"] in ("大吉", "吉", "中平", "凶", "大凶")
    assert r["verdict"]["text"]
    assert len(r["ben"]["lines"]) == 6
    assert r["bian"] is not None and len(r["bian"]["lines"]) == 6
    assert any(l["moving"] for l in r["ben"]["lines"])
    assert r["time"]["month_zhi"] == "子"
    assert r["time"]["xunkong_text"] == "戌亥"
    # 可 JSON 序列化
    import json
    json.dumps(r, ensure_ascii=False)


def test_static_hexagram_no_bian():
    r = LY.analyze([8, 8, 8, 8, 8, 8], dt=datetime(2026, 12, 24, 15, 0), category="general")
    assert r["bian"] is None
    assert r["ben"]["name"] == "坤为地" and r["ben"]["is_liuchong"]


def test_bian_gua_lines_use_own_najia():
    # 火风鼎（离宫）二爻、五爻动 → 变卦 天山遁；变卦各爻按自身上下卦纳甲
    r = LY.analyze([8, 9, 7, 7, 6, 7], dt=datetime(2026, 12, 24, 15, 0), category="love", gender="female")
    assert r["ben"]["name"] == "火风鼎" and r["ben"]["palace_label"] == "离宫"
    assert r["bian"]["name"] == "天山遁"
    assert [(l["gan"], l["zhi"], l["liuqin"]) for l in r["bian"]["lines"]] == [
        ("丙", "辰", "子孙"), ("丙", "午", "兄弟"), ("丙", "申", "妻财"),
        ("壬", "午", "兄弟"), ("壬", "申", "妻财"), ("壬", "戌", "子孙")]
    assert [l["moving"] for l in r["bian"]["lines"]] == [False, True, False, False, True, False]
    assert r["bian"]["xiangyi"]
    assert r["yongshen"]["liuqin"] == "官鬼" and r["yongshen"]["positions"] == [2]


# --------------------------------------------------------------------------
# 姻缘
# --------------------------------------------------------------------------
FEMALE = {"name": "小雅", "gender": "female", "calendar": "solar",
          "year": 1996, "month": 5, "day": 20, "hour": 10, "minute": 30}
MALE = {"name": "阿明", "gender": "male", "calendar": "solar",
        "year": 1994, "month": 3, "day": 8, "hour": 8, "minute": 30}


def test_single_marriage():
    r = analyze_single(FEMALE, now=NOW)
    assert r["spouse_star"]["names"] == ["正官", "七杀"]
    assert r["spouse_palace"]["shishen"] in C.TEN_GOD_GROUPS
    assert len(r["years"]) == 10 and r["years"][0]["year"] == 2026
    assert r["summary"]
    assert r["traits"]


def test_pair_marriage():
    r = analyze_pair(MALE, FEMALE, now=NOW)
    assert 0 <= r["score"] <= 100
    assert len(r["dimensions"]) == 5
    assert abs(sum(d["score"] for d in r["dimensions"]) - r["score"]) < 0.11
    assert r["rating"] in ("天作之合", "佳偶天成", "平稳融洽", "需多磨合", "缘分较浅")
    assert r["strengths"] and r["advice"]
    # 确定性
    r2 = analyze_pair(MALE, FEMALE, now=NOW)
    assert r2["score"] == r["score"]


# --------------------------------------------------------------------------
# HTTP 接口
# --------------------------------------------------------------------------
client = TestClient(app)


def test_api_health_and_index():
    assert client.get("/api/health").json()["status"] == "ok"
    res = client.get("/")
    assert res.status_code == 200 and "观象" in res.text
    # 静态资源用相对路径引用，便于在妙搭等静态托管（可能带子路径）下直接发布
    assert 'href="styles.css"' in res.text and 'src="app.js"' in res.text
    for script in ("data.js", "constants.js", "astro.js", "bazi.js", "liuyao.js", "marriage.js"):
        assert ('src="js/%s"' % script) in res.text
    for path in ("/styles.css", "/app.js", "/favicon.svg", "/static/styles.css",
                 "/js/data.js", "/js/constants.js", "/js/astro.js", "/js/bazi.js", "/js/liuyao.js", "/js/marriage.js"):
        assert client.get(path).status_code == 200, path
    assert client.get("/js/../app/main.py").status_code == 404
    assert client.get("/api/meta").json()["categories"]


def test_vercel_function_entries():
    """api/ 下每个 Vercel Serverless Function 入口都应导出同一个 FastAPI 应用。"""
    import importlib.util
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    entries = [
        "api/health.py", "api/meta.py", "api/bazi.py",
        "api/liuyao/cast.py", "api/marriage/single.py", "api/marriage/pair.py",
    ]
    for rel in entries:
        spec = importlib.util.spec_from_file_location("vercel_fn_" + rel.replace("/", "_").replace(".", "_"), root / rel)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        assert mod.app is app, rel


def test_api_bazi():
    res = client.post("/api/bazi", json=PROFILE_M)
    assert res.status_code == 200
    assert [p["gan"] + p["zhi"] for p in res.json()["pillars"]] == ["乙亥", "甲申", "戊寅", "己未"]
    bad = client.post("/api/bazi", json={"gender": "male", "calendar": "solar", "year": 2020, "month": 2, "day": 31})
    assert bad.status_code == 400


def test_api_liuyao_all_methods():
    base = {"question": "测试", "category": "love", "gender": "female"}
    for method in ("coin", "time", "number", "manual"):
        body = dict(base, method=method)
        if method == "number":
            body["numbers"] = [8, 8, 6]
        if method == "manual":
            body["manual"] = [8, 8, 8, 8, 8, 6]
        res = client.post("/api/liuyao/cast", json=body)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["casting"]["method"] == method
        if method == "coin":
            assert len(data["casting"]["coins"]) == 6
        if method == "manual":
            assert data["ben"]["name"] == "坤为地" and data["bian"]["name"] == "山地剥"
    bad = client.post("/api/liuyao/cast", json=dict(base, method="number", numbers=[1, 2]))
    assert bad.status_code == 400
    bad2 = client.post("/api/liuyao/cast", json=dict(base, method="manual", manual=[1, 2, 3, 4, 5, 6]))
    assert bad2.status_code == 400


def test_api_marriage():
    res = client.post("/api/marriage/single", json=FEMALE)
    assert res.status_code == 200 and len(res.json()["years"]) == 10
    res = client.post("/api/marriage/pair", json={"a": MALE, "b": FEMALE})
    assert res.status_code == 200 and 0 <= res.json()["score"] <= 100
    bad = client.post("/api/marriage/pair", json={"a": MALE, "b": dict(FEMALE, gender="x")})
    assert bad.status_code == 400
