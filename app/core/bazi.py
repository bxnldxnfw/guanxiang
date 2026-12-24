# -*- coding: utf-8 -*-
"""八字排盘与规则解读引擎。

历法换算（节气、干支、大运、流年）基于 lunar_python；五行力量、十神统计、
旺衰喜忌与解读文案由本模块的规则计算，结果完全确定、可离线复现。
"""
from __future__ import annotations

from datetime import datetime
from lunar_python import Solar, Lunar

from . import constants as C
from . import texts as T

PILLAR_KEYS = ["year", "month", "day", "time"]
PILLAR_LABELS = {"year": "年柱", "month": "月柱", "day": "日柱", "time": "时柱"}
PILLAR_CAP = {"year": "Year", "month": "Month", "day": "Day", "time": "Time"}
# 地支力量权重：月令最重，日支次之
BRANCH_WEIGHTS = {"year": 1.0, "month": 1.6, "day": 1.2, "time": 1.0}
STEM_WEIGHT = 1.0

SHISHEN_ORDER = ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"]
TEN_GOD_GROUPS = {
    "比劫": ["比肩", "劫财"],
    "食伤": ["食神", "伤官"],
    "财星": ["正财", "偏财"],
    "官杀": ["正官", "七杀"],
    "印星": ["正印", "偏印"],
}


# --------------------------------------------------------------------------
# 出生信息 → 历法对象
# --------------------------------------------------------------------------
def parse_profile(p: dict) -> dict:
    """把提交的出生信息转为 Solar / Lunar 对象。"""
    gender = p.get("gender") or "male"
    if gender not in ("male", "female"):
        raise ValueError("gender 必须是 male 或 female")
    calendar = p.get("calendar") or "solar"
    year, month, day = int(p["year"]), int(p["month"]), int(p["day"])
    hour = int(p.get("hour", 12))
    minute = int(p.get("minute", 0))
    if not (1 <= month <= 12 and 1 <= day <= 31 and 0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError("出生日期或时间超出范围")
    name = (p.get("name") or "").strip() or "无名氏"
    if calendar == "lunar":
        m = -month if p.get("is_leap") else month
        try:
            lunar = Lunar.fromYmdHms(year, m, day, hour, minute, 0)
            solar = lunar.getSolar()
        except Exception:  # 该月无三十、无此闰月等
            raise ValueError("无效的农历日期：该月可能没有三十日，或该年该月并无闰月")
    else:
        try:
            solar = Solar.fromYmdHms(year, month, day, hour, minute, 0)
            lunar = solar.getLunar()
        except Exception as exc:  # lunar_python 对非法日期会抛异常
            raise ValueError("无效的公历日期：%s" % exc)
    return {
        "name": name,
        "gender": gender,
        "calendar": calendar,
        "solar": solar,
        "lunar": lunar,
    }


# --------------------------------------------------------------------------
# 四柱
# --------------------------------------------------------------------------
def _build_pillars(ec, day_gan: str) -> list:
    pillars = []
    for key in PILLAR_KEYS:
        cap = PILLAR_CAP[key]
        gz = getattr(ec, "get" + cap)()
        gan, zhi = gz[0], gz[1]
        hidden = []
        for hs, w in C.HIDDEN_STEMS[zhi]:
            hidden.append({
                "gan": hs,
                "element": C.STEM_ELEMENT[hs],
                "shishen": C.ten_god(day_gan, hs),
                "weight": w,
            })
        pillars.append({
            "key": key,
            "label": PILLAR_LABELS[key],
            "gan": gan,
            "zhi": zhi,
            "gan_element": C.STEM_ELEMENT[gan],
            "zhi_element": C.BRANCH_ELEMENT[zhi],
            "gan_yinyang": C.STEM_YINYANG[gan],
            "zhi_yinyang": C.BRANCH_YINYANG[zhi],
            "shishen": "日主" if key == "day" else C.ten_god(day_gan, gan),
            "hidden": hidden,
            "nayin": getattr(ec, "get" + cap + "NaYin")(),
            "dishi": getattr(ec, "get" + cap + "DiShi")(),
            "xunkong": getattr(ec, "get" + cap + "XunKong")(),
        })
    return pillars


def _calc_elements(pillars: list) -> dict:
    """五行力量：天干各 1.0；地支按藏干权重 × 柱位权重（月令 1.6、日支 1.2）。"""
    scores = {el: 0.0 for el in C.ELEMENTS}
    for p in pillars:
        scores[p["gan_element"]] += STEM_WEIGHT
        bw = BRANCH_WEIGHTS[p["key"]]
        for h in p["hidden"]:
            scores[h["element"]] += bw * h["weight"]
    total = sum(scores.values()) or 1.0
    for el in scores:
        scores[el] = round(scores[el], 2)
    percents = {el: round(scores[el] / total * 100, 1) for el in C.ELEMENTS}
    ranked = sorted(C.ELEMENTS, key=lambda e: scores[e], reverse=True)
    return {
        "scores": scores,
        "percents": percents,
        "total": round(total, 2),
        "strongest": ranked[0],
        "weakest": ranked[-1],
        "missing": [e for e in C.ELEMENTS if scores[e] == 0],
        "ranked": ranked,
    }


def _calc_shishen(pillars: list, day_el: str) -> dict:
    """十神力量：天干（除日主）各 1.0；地支藏干按权重累加。"""
    scores = {g: 0.0 for g in SHISHEN_ORDER}
    for p in pillars:
        if p["key"] != "day":
            scores[p["shishen"]] += 1.0
        bw = BRANCH_WEIGHTS[p["key"]]
        for h in p["hidden"]:
            scores[h["shishen"]] += bw * h["weight"]
    for g in scores:
        scores[g] = round(scores[g], 2)
    groups = {name: round(sum(scores[g] for g in gs), 2) for name, gs in TEN_GOD_GROUPS.items()}
    ranked = sorted(SHISHEN_ORDER, key=lambda g: scores[g], reverse=True)
    ranked_groups = sorted(TEN_GOD_GROUPS, key=lambda g: groups[g], reverse=True)
    return {
        "scores": scores,
        "groups": groups,
        "dominant": ranked[0],
        "dominant_group": ranked_groups[0],
        "geju": None,  # 由 _calc_geju 填充
        "note": _group_note(groups, day_el),
    }


def _group_note(groups: dict, day_el: str) -> str:
    total = sum(groups.values()) or 1.0
    parts = []
    for g in sorted(groups, key=lambda x: groups[x], reverse=True):
        if groups[g] <= 0:
            continue
        pct = groups[g] / total * 100
        if pct >= 22:
            parts.append("「%s」%.0f%%" % (g, pct))
    return "力量主要集中在 " + "、".join(parts) if parts else "十神分布较为均衡"


def _calc_geju(month_zhi: str, day_gan: str) -> str:
    main_stem = C.HIDDEN_STEMS[month_zhi][0][0]
    god = C.ten_god(day_gan, main_stem)
    if god == "比肩":
        return "建禄格"
    if god == "劫财":
        return "羊刃格"
    return god + "格"


def _strength_ratio(elements: dict, day_el: str) -> float:
    same_els = (day_el, C.generated_by(day_el))
    same = sum(elements["scores"][e] for e in same_els)
    return same / (elements["total"] or 1.0)


def _favor(day_el: str, strength: str, elements: dict, month_zhi: str) -> dict:
    """依据日主旺衰给出喜用/忌神（简化取法）。"""
    yin = C.generated_by(day_el)      # 印
    bi = day_el                        # 比劫
    shi = C.ELEMENT_GENERATES[day_el]  # 食伤
    cai = C.ELEMENT_CONTROLS[day_el]   # 财
    guan = C.controlled_by(day_el)     # 官杀

    if strength in ("身强", "偏强"):
        favorable = [guan, cai, shi]
        unfavorable = [yin, bi]
        primary = min(favorable, key=lambda e: elements["scores"][e])
        logic = "日主偏旺，宜克、泄、耗以求平衡：喜官杀、财星、食伤，忌再见印星与比劫生扶。"
    else:
        favorable = [yin, bi]
        unfavorable = [guan, cai, shi]
        primary = max(favorable, key=lambda e: elements["scores"][e])
        logic = "日主偏弱，宜生、扶以助其身：喜印星、比劫，忌财星、官杀、食伤耗泄。"

    tiaohou = None
    tiaohou_note = None
    if month_zhi in ("亥", "子", "丑"):
        tiaohou = "火"
        tiaohou_note = "生于冬月，天寒地冻，命局兼喜「火」调候暖局。"
    elif month_zhi in ("巳", "午", "未"):
        tiaohou = "水"
        tiaohou_note = "生于夏月，火炎土燥，命局兼喜「水」调候润局。"

    return {
        "favorable": favorable,
        "unfavorable": unfavorable,
        "primary": primary,
        "tiaohou": tiaohou,
        "tiaohou_note": tiaohou_note,
        "logic": logic,
    }


def _rate_ganzhi(gz: str, favorable: list, unfavorable: list) -> dict:
    """大运/流年吉凶评级：干支五行落入喜用记 +1，落入忌神记 -1。"""
    gan, zhi = gz[0], gz[1]
    els = [C.STEM_ELEMENT[gan], C.BRANCH_ELEMENT[zhi]]
    score = 0
    for e in els:
        if e in favorable:
            score += 1
        elif e in unfavorable:
            score -= 1
    label = "吉" if score >= 1 else ("凶" if score <= -1 else "平")
    return {"label": label, "score": score, "elements": els}


def _build_luck(ec, gender: str, day_gan: str, favor: dict, now_year: int) -> dict:
    yun = ec.getYun(1 if gender == "male" else 0)
    dayun = []
    current_index = -1
    for idx, d in enumerate(yun.getDaYun()):
        if idx == 0:
            continue  # 起运前的童限
        gz = d.getGanZhi()
        if not gz:
            continue
        gan, zhi = gz[0], gz[1]
        rate = _rate_ganzhi(gz, favor["favorable"], favor["unfavorable"])
        item = {
            "index": idx,
            "ganzhi": gz,
            "gan": gan,
            "zhi": zhi,
            "gan_element": C.STEM_ELEMENT[gan],
            "zhi_element": C.BRANCH_ELEMENT[zhi],
            "shishen": C.ten_god(day_gan, gan),
            "zhi_shishen": C.ten_god(day_gan, C.HIDDEN_STEMS[zhi][0][0]),
            "start_age": d.getStartAge(),
            "end_age": d.getEndAge(),
            "start_year": d.getStartYear(),
            "end_year": d.getEndYear(),
            "rating": rate["label"],
            "rating_score": rate["score"],
            "is_current": bool(d.getStartYear() <= now_year <= d.getEndYear()),
        }
        if item["is_current"]:
            current_index = len(dayun)
            item["liunian"] = []
            for ln in d.getLiuNian():
                lgz = ln.getGanZhi()
                lgan = lgz[0]
                lrate = _rate_ganzhi(lgz, favor["favorable"], favor["unfavorable"])
                item["liunian"].append({
                    "year": ln.getYear(),
                    "age": ln.getAge(),
                    "ganzhi": lgz,
                    "shishen": C.ten_god(day_gan, lgan),
                    "rating": lrate["label"],
                    "is_current_year": ln.getYear() == now_year,
                })
        dayun.append(item)

    current_liunian = None
    for dy in dayun:
        for ln in dy.get("liunian", []):
            if ln["is_current_year"]:
                current_liunian = ln
    if current_liunian is None:
        # 极端情况（未落入任何大运区间）时直接按年推算
        gz = _year_ganzhi(now_year)
        lrate = _rate_ganzhi(gz, favor["favorable"], favor["unfavorable"])
        current_liunian = {
            "year": now_year, "age": None, "ganzhi": gz,
            "shishen": C.ten_god(day_gan, gz[0]),
            "rating": lrate["label"], "is_current_year": True,
        }

    start_solar = yun.getStartSolar()
    return {
        "start_desc": "出生后 %d 年 %d 个月 %d 天起运" % (
            yun.getStartYear(), yun.getStartMonth(), yun.getStartDay()),
        "start_solar": start_solar.toYmd(),
        "dayun": dayun,
        "current_index": current_index,
        "current_liunian": current_liunian,
    }


def _year_ganzhi(year: int) -> str:
    return C.STEMS[(year - 4) % 10] + C.BRANCHES[(year - 4) % 12]


# --------------------------------------------------------------------------
# 主入口
# --------------------------------------------------------------------------
def compute_bazi(p: dict, now: datetime | None = None) -> dict:
    """排八字并生成规则解读。p 为出生信息 dict。"""
    now = now or datetime.now()
    profile = parse_profile(p)
    solar: Solar = profile["solar"]
    lunar: Lunar = profile["lunar"]
    gender = profile["gender"]
    ec = lunar.getEightChar()

    day_gan = ec.getDayGan()
    day_zhi = ec.getDayZhi()
    day_el = C.STEM_ELEMENT[day_gan]
    pillars = _build_pillars(ec, day_gan)
    elements = _calc_elements(pillars)
    shishen = _calc_shishen(pillars, day_el)
    shishen["geju"] = _calc_geju(ec.getMonthZhi(), day_gan)

    ratio = _strength_ratio(elements, day_el)
    if ratio >= 0.56:
        strength = "身强"
    elif ratio >= 0.50:
        strength = "偏强"
    elif ratio >= 0.42:
        strength = "偏弱"
    else:
        strength = "身弱"

    month_zhi = ec.getMonthZhi()
    favor = _favor(day_el, strength, elements, month_zhi)
    luck = _build_luck(ec, gender, day_gan, favor, now.year)

    # ---------------- 解读文案 ----------------
    personality = [T.DAY_MASTER_TEXT[day_gan], T.STRENGTH_TEXT[strength]]
    strongest = elements["strongest"]
    if elements["percents"][strongest] >= 30:
        personality.append(T.ELEMENT_STRONG_TEXT[strongest])
    for el in elements["ranked"]:
        pct = elements["percents"][el]
        if el not in elements["missing"] and pct < 10 and el != strongest:
            personality.append(T.ELEMENT_WEAK_TEXT[el])
    for el in elements["missing"]:
        personality.append("命中缺「%s」：%s" % (el, T.ELEMENT_WEAK_TEXT[el]))
    personality.append("十神以「%s」为最显：%s" % (shishen["dominant"], T.SHISHEN_TEXT[shishen["dominant"]]))

    primary = favor["primary"]
    adv = C.ELEMENT_ADVICE[primary]
    career = [
        T.GEJU_TEXT[shishen["geju"]],
        "喜用五行为「%s」（主）、「%s」；忌「%s」。" % (
            primary,
            "」「".join([e for e in favor["favorable"] if e != primary]) or primary,
            "」「".join(favor["unfavorable"]),
        ) + (favor["tiaohou_note"] or ""),
        "发展建议：宜从事与「%s」相关的行业，如%s；有利方位为%s，幸运色为%s。" % (
            primary, adv["industries"], adv["direction"], adv["color"]),
    ]

    summary = "日主%s%s，生于%s月，%s（同类力量约 %.0f%%）；喜用%s，忌%s。" % (
        day_gan, day_el, month_zhi, strength, ratio * 100,
        "、".join(favor["favorable"]), "、".join(favor["unfavorable"]),
    )

    gender_label = "男" if gender == "male" else "女"
    # getMonthInChinese() 对闰月已自带“闰”字
    lunar_desc = "%s年 %s月%s %s时" % (
        lunar.getYearInGanZhi(), lunar.getMonthInChinese(),
        lunar.getDayInChinese(), lunar.getTimeZhi(),
    )

    return {
        "profile": {
            "name": profile["name"],
            "gender": gender,
            "gender_label": gender_label,
            "calendar": profile["calendar"],
            "solar": solar.toYmdHms()[:16],
            "lunar": lunar_desc,
            "lunar_year": lunar.getYear(),
            "lunar_month": lunar.getMonth(),
            "lunar_day": lunar.getDay(),
            "zodiac": lunar.getYearShengXiao(),
        },
        "pillars": pillars,
        "day_master": {
            "gan": day_gan,
            "element": day_el,
            "yinyang": C.STEM_YINYANG[day_gan],
            "zhi": day_zhi,
            "zhi_element": C.BRANCH_ELEMENT[day_zhi],
            "strength": strength,
            "ratio": round(ratio * 100, 1),
        },
        "elements": elements,
        "shishen": shishen,
        "favor": favor,
        "luck": luck,
        "reading": {
            "summary": summary,
            "personality": personality,
            "career": career,
            "advice": {
                "color": adv["color"],
                "direction": adv["direction"],
                "numbers": adv["numbers"],
                "industries": adv["industries"],
                "favorable": favor["favorable"],
                "unfavorable": favor["unfavorable"],
            },
        },
        "extras": {
            "taiyuan": ec.getTaiYuan(),
            "minggong": ec.getMingGong(),
            "shengong": ec.getShenGong(),
        },
    }
