# -*- coding: utf-8 -*-
"""姻缘模块：个人姻缘分析 + 双人合婚（规则引擎）。"""
from __future__ import annotations

from datetime import datetime

from . import constants as C
from . import texts as T
from .bazi import compute_bazi


def _year_ganzhi(year: int) -> str:
    return C.STEMS[(year - 4) % 10] + C.BRANCHES[(year - 4) % 12]


def _pillar_has(bazi: dict, branch: str) -> list:
    """某地支出现在四柱的哪些位置。"""
    hits = []
    for p in bazi["pillars"]:
        if p["zhi"] == branch:
            hits.append(p["label"])
    return hits


# ==========================================================================
# 个人姻缘
# ==========================================================================
def analyze_single(p: dict, now: datetime | None = None) -> dict:
    now = now or datetime.now()
    bz = compute_bazi(p, now=now)
    gender = bz["profile"]["gender"]
    pillars = bz["pillars"]
    year_p, month_p, day_p, time_p = pillars
    day_gan, day_zhi = day_p["gan"], day_p["zhi"]
    day_el = C.STEM_ELEMENT[day_gan]

    # ---------- 配偶星 ----------
    if gender == "male":
        star_names = ["正财", "偏财"]
        star_el = C.ELEMENT_CONTROLS[day_el]
    else:
        star_names = ["正官", "七杀"]
        star_el = C.controlled_by(day_el)
    ss = bz["shishen"]["scores"]
    star_score = round(sum(ss[n] for n in star_names), 2)
    if star_score >= 2.0:
        star_level = "旺"
    elif star_score >= 1.0:
        star_level = "中"
    elif star_score > 0:
        star_level = "弱"
    else:
        star_level = "不显"

    positions = []
    for p_ in pillars:
        if p_["shishen"] in star_names and p_["key"] != "day":
            positions.append("%s天干（%s）" % (p_["label"], p_["shishen"]))
        for h in p_["hidden"]:
            if h["shishen"] in star_names:
                positions.append("%s地支藏干（%s）" % (p_["label"], h["shishen"]))

    present = [n for n in star_names if ss[n] > 0]
    if star_level == "不显":
        star_text_key = "无"
    elif len(present) == 2:
        star_text_key = "正财偏财" if gender == "male" else "正官七杀"
    else:
        star_text_key = present[0]

    spouse_star = {
        "names": star_names,
        "element": star_el,
        "score": star_score,
        "level": star_level,
        "label": "、".join(star_names),
        "positions": positions,
        "text": T.SPOUSE_STAR_TEXT[star_text_key],
    }

    # ---------- 夫妻宫（日支） ----------
    main_hidden = day_p["hidden"][0]
    palace_shishen = main_hidden["shishen"]
    spouse_palace = {
        "zhi": day_zhi,
        "element": C.BRANCH_ELEMENT[day_zhi],
        "main_stem": main_hidden["gan"],
        "shishen": palace_shishen,
        "text": T.SPOUSE_PALACE_TEXT[palace_shishen],
        "nayin": day_p["nayin"],
    }

    # ---------- 桃花 / 红鸾 / 天喜 ----------
    y_idx, d_idx = C.BRANCHES.index(year_p["zhi"]), C.BRANCHES.index(day_zhi)
    peach_branches = []
    for b in (C.TAOHUA[year_p["zhi"]], C.TAOHUA[day_zhi]):
        if b not in peach_branches:
            peach_branches.append(b)
    peach_hits = []
    for b in peach_branches:
        for pos in _pillar_has(bz, b):
            peach_hits.append({"branch": b, "where": pos})
    peach_primary = peach_branches[0]
    peach_el = C.BRANCH_ELEMENT[peach_primary]
    peach = {
        "branches": peach_branches,
        "in_chart": bool(peach_hits),
        "hits": peach_hits,
        "element": peach_el,
        "direction": C.ELEMENT_DIRECTION[peach_el],
        "text": ("命带桃花（%s），异性缘佳、气质吸引人；" if peach_hits else "命中桃花不显（桃花位在%s），感情多靠主动经营；") % (
            "、".join("%s（%s）" % (h["branch"], h["where"]) for h in peach_hits) if peach_hits else peach_primary
        ) + "桃花五行属%s，对应方位%s。" % (peach_el, C.ELEMENT_DIRECTION[peach_el]),
    }

    hongluan_idx = (3 - y_idx) % 12
    tianxi_idx = (hongluan_idx + 6) % 12
    hongluan_branch, tianxi_branch = C.BRANCHES[hongluan_idx], C.BRANCHES[tianxi_idx]
    hongluan = {
        "branch": hongluan_branch,
        "in_chart": bool(_pillar_has(bz, hongluan_branch)),
        "where": _pillar_has(bz, hongluan_branch),
    }
    tianxi = {
        "branch": tianxi_branch,
        "in_chart": bool(_pillar_has(bz, tianxi_branch)),
        "where": _pillar_has(bz, tianxi_branch),
    }

    # ---------- 正缘特征 ----------
    traits = [
        "夫妻宫（日支%s）坐「%s」：%s" % (day_zhi, palace_shishen, T.SPOUSE_PALACE_TEXT[palace_shishen]),
        "配偶星为%s（五行属%s）：正缘%s；有利方位在%s。" % (
            "、".join(star_names), star_el, T.ELEMENT_PARTNER_TRAIT[star_el], C.ELEMENT_DIRECTION[star_el]),
    ]
    if star_level == "不显":
        traits.append("配偶星不显：正缘多来自后天圈子，宜经长辈朋友介绍、多参加社交活动，晚婚更容易遇到合适的人。")
    elif star_level == "旺":
        traits.append("配偶星偏旺：异性缘与感情机会较多，宜专一守诺、明辨真心，避免选择过多而摇摆。")
    if peach_hits:
        traits.append("命带桃花：人缘与异性缘较好，注意把握分寸、分清正缘与烂桃花。")

    # ---------- 未来十年流年 ----------
    years = []
    start_year = now.year
    for year in range(start_year, start_year + 10):
        gz = _year_ganzhi(year)
        gan, zhi = gz[0], gz[1]
        stem_god = C.ten_god(day_gan, gan)
        sigs = []
        score = 0
        if zhi == hongluan_branch:
            sigs.append({"text": "红鸾星动，喜庆婚恋之象", "weight": 2, "kind": "romance"})
            score += 2
        if zhi == tianxi_branch:
            sigs.append({"text": "天喜星动，喜事临门之象", "weight": 2, "kind": "romance"})
            score += 2
        if zhi in peach_branches:
            sigs.append({"text": "流年逢桃花，异性缘旺", "weight": 1, "kind": "romance"})
            score += 1
        brels = C.branch_relations(zhi, day_zhi)
        if "六合" in brels:
            sigs.append({"text": "流年合动夫妻宫，感情易有实质进展", "weight": 2, "kind": "union"})
            score += 2
        elif "三合" in brels:
            sigs.append({"text": "流年三合夫妻宫，利于谈婚论嫁", "weight": 1, "kind": "union"})
            score += 1
        if "六冲" in brels:
            sigs.append({"text": "流年冲动夫妻宫，感情易有变动或迎来婚期", "weight": 1, "kind": "change"})
            score += 1
        if stem_god in star_names:
            sigs.append({"text": "配偶星透干（%s），正缘信号明显" % stem_god, "weight": 2, "kind": "star"})
            score += 2
        elif any(C.ten_god(day_gan, hs) in star_names for hs, _w in C.HIDDEN_STEMS[zhi]):
            sigs.append({"text": "流年支中藏配偶星，有结识机会", "weight": 1, "kind": "star"})
            score += 1
        if score >= 3:
            level = "正缘大年"
        elif score == 2:
            level = "正缘年"
        elif score == 1:
            level = "桃花年"
        else:
            level = ""
        years.append({
            "year": year, "age": year - int(bz["profile"]["solar"][:4]) + 1,
            "ganzhi": gz, "shishen": stem_god,
            "signals": sigs, "score": score, "level": level,
        })

    highlights = [y for y in years if y["level"] in ("正缘大年", "正缘年")]
    summary = "日主%s%s，配偶星为%s且力量「%s」；夫妻宫坐%s（%s）。%s" % (
        day_gan, day_el, "、".join(star_names), star_level, day_zhi, palace_shishen,
        ("未来十年中 %s 正缘信号最强。" % "、".join(str(y["year"]) for y in highlights[:3])) if highlights
        else "未来十年配偶星与婚姻宫的引动相对平缓，感情宜主动经营、细水长流。",
    )

    return {
        "profile": bz["profile"],
        "day_master": bz["day_master"],
        "day_pillar": {
            "gan": day_gan, "zhi": day_zhi, "gan_element": day_el,
            "zhi_element": C.BRANCH_ELEMENT[day_zhi], "nayin": day_p["nayin"],
        },
        "spouse_star": spouse_star,
        "spouse_palace": spouse_palace,
        "peach": peach,
        "hongluan": hongluan,
        "tianxi": tianxi,
        "traits": traits,
        "years": years,
        "summary": summary,
    }


# ==========================================================================
# 双人合婚
# ==========================================================================
def _pick_relation(rels: list, order: list, default: str) -> str:
    for r in order:
        if r in rels:
            return r
    return default


def _dim(name: str, key: str, score: float, max_score: float, label: str, text: str) -> dict:
    score = round(max(0.0, min(max_score, score)), 1)
    return {
        "key": key, "name": name, "score": score, "max": max_score,
        "percent": round(score / max_score * 100, 1),
        "label": label, "text": text,
    }


def analyze_pair(pa: dict, pb: dict, now: datetime | None = None) -> dict:
    now = now or datetime.now()
    A = compute_bazi(pa, now=now)
    B = compute_bazi(pb, now=now)

    def _brief(bz: dict) -> dict:
        day = bz["pillars"][2]
        year = bz["pillars"][0]
        gender = bz["profile"]["gender"]
        day_el = C.STEM_ELEMENT[day["gan"]]
        star_names = ["正财", "偏财"] if gender == "male" else ["正官", "七杀"]
        star_score = sum(bz["shishen"]["scores"][n] for n in star_names)
        return {
            "name": bz["profile"]["name"],
            "gender_label": bz["profile"]["gender_label"],
            "solar": bz["profile"]["solar"],
            "day_master": "%s%s" % (day["gan"], day_el),
            "strength": bz["day_master"]["strength"],
            "day_pillar": day["gan"] + day["zhi"],
            "year_pillar": year["gan"] + year["zhi"],
            "zodiac": bz["profile"]["zodiac"],
            "day_branch_shishen": day["hidden"][0]["shishen"],
            "spouse_palace_text": T.SPOUSE_PALACE_TEXT[day["hidden"][0]["shishen"]],
            "spouse_star": "、".join(star_names),
            "spouse_star_score": round(star_score, 2),
            "favorable": bz["favor"]["favorable"],
            "unfavorable": bz["favor"]["unfavorable"],
            "percents": bz["elements"]["percents"],
            "strongest": bz["elements"]["strongest"],
        }

    a, b = _brief(A), _brief(B)
    a_day, b_day = A["pillars"][2], B["pillars"][2]
    a_year, b_year = A["pillars"][0], B["pillars"][0]
    dims = []
    strengths, cautions, advice = [], [], []

    # -------- 1. 日柱天干（25 分）--------
    srels = C.stem_relations(a_day["gan"], b_day["gan"])
    pair_txt = "%s%s × %s%s" % (a_day["gan"], C.STEM_ELEMENT[a_day["gan"]], b_day["gan"], C.STEM_ELEMENT[b_day["gan"]])
    if "五合" in srels:
        el = C.STEM_WUHE[frozenset((a_day["gan"], b_day["gan"]))]
        d1 = _dim("日柱天干", "day_stem", 25, 25, "天干五合",
                  "%s 构成天干五合（合化%s）：两人心意相通、互相吸引，是命理中难得的“天作之合”之象。" % (pair_txt, el))
        strengths.append("日主天干五合：心意相通、彼此吸引，是合婚中最难得的缘分信号。")
    elif "相冲" in srels:
        d1 = _dim("日柱天干", "day_stem", 8, 25, "天干相冲",
                  "%s 天干相冲：两人核心观念与处事方式差异较大，容易各执己见，需要刻意磨合。" % pair_txt)
        cautions.append("日主天干相冲：遇事容易针锋相对，建议重大决定先各自冷静再商量，学会“对事不对人”。")
    elif "相生" in srels:
        d1 = _dim("日柱天干", "day_stem", 20, 25, "天干相生",
                  "%s 天干相生：一方生助另一方，相处中自然形成照顾与被照顾的默契。" % pair_txt)
    elif "比和" in srels:
        d1 = _dim("日柱天干", "day_stem", 16, 25, "天干比和",
                  "%s 同气相求：性格与三观相近，容易成为知己型伴侣，但也需避免想法过于雷同而缺乏互补。" % pair_txt)
    else:
        d1 = _dim("日柱天干", "day_stem", 12, 25, "天干平和",
                  "%s 五行无直接生克：两人相处平和，关系走向更多取决于后天经营。" % pair_txt)
    dims.append(d1)

    # -------- 2. 夫妻宫 / 日支（25 分）--------
    brels = C.branch_relations(a_day["zhi"], b_day["zhi"])
    rel = _pick_relation(brels, ["六合", "三合", "六冲", "六害", "相刑", "比和"], "无")
    pair_zhi = "夫妻宫 %s × %s" % (a_day["zhi"], b_day["zhi"])
    if rel == "六合":
        d2 = _dim("夫妻宫", "palace", 25, 25, "六合",
                  "%s 地支六合：夫妻宫相合，是合婚中最吉之象，婚后彼此体谅、家庭和睦。" % pair_zhi)
        strengths.append("夫妻宫六合：婚姻宫相合，彼此体谅、家庭和睦。")
    elif rel == "三合":
        d2 = _dim("夫妻宫", "palace", 21, 25, "三合",
                  "%s 地支三合：夫妻宫同属三合局，价值观与生活节奏契合度高，易共同奋斗。" % pair_zhi)
        strengths.append("夫妻宫三合：生活节奏契合，适合一起打拼经营。")
    elif rel == "比和":
        extra = -3 if "自刑" in brels else 0
        d2 = _dim("夫妻宫", "palace", 17 + extra, 25, "比和",
                  "%s 同支比和：夫妻宫同气，两人生活习惯相近、相处自在；但也需保持各自空间。" % pair_zhi)
        if "自刑" in brels:
            cautions.append("夫妻宫同为自刑之地支：两人都容易对自己/对方要求过高、钻牛角尖，宜多些松弛感。")
    elif rel == "六冲":
        d2 = _dim("夫妻宫", "palace", 7, 25, "六冲",
                  "%s 地支六冲：夫妻宫相冲，代表两人脾气、节奏或家庭观念差异大，易有争执与聚少离多。" % pair_zhi)
        cautions.append("夫妻宫相冲：相处易起摩擦，建议明确分工、保持定期沟通，给彼此留出冷静空间。")
    elif rel == "六害":
        d2 = _dim("夫妻宫", "palace", 11, 25, "六害",
                  "%s 地支六害：夫妻宫相害，多为琐事心结与言语误会，需多些耐心与坦诚。" % pair_zhi)
        cautions.append("夫妻宫相害：容易因小事积累不满，建议有情绪及时表达，不让误会过夜。")
    elif rel == "相刑":
        d2 = _dim("夫妻宫", "palace", 10, 25, "相刑",
                  "%s 地支相刑：夫妻宫相刑，相处中易互相消耗、彼此挑剔，需学会换位思考。" % pair_zhi)
        cautions.append("夫妻宫相刑：避免用“为你好”的方式施压，多尊重对方的选择与边界。")
    else:
        d2 = _dim("夫妻宫", "palace", 14, 25, "平和",
                  "%s 无直接刑冲合害：夫妻宫平和，婚姻基础稳定，幸福与否更多在于共同经营。" % pair_zhi)
    dims.append(d2)

    # -------- 3. 年柱生肖（15 分）--------
    yrels = C.branch_relations(a_year["zhi"], b_year["zhi"])
    yrel = _pick_relation(yrels, ["六合", "三合", "六冲", "六害", "相刑", "比和"], "无")
    pair_y = "生肖 %s(%s) × %s(%s)" % (a_year["zhi"], a["zodiac"], b_year["zhi"], b["zodiac"])
    ymap = {
        "六合": (15, "六合", "%s 生肖六合：根基相合，长辈与家庭层面易得祝福。" % pair_y),
        "三合": (13, "三合", "%s 生肖三合：三观与家庭背景契合，利于共同经营家庭。" % pair_y),
        "比和": (10, "同气", "%s 生肖同支：性情相近、容易理解彼此，但需防争执时互不相让。" % pair_y),
        "无": (8, "平和", "%s 生肖无冲合：根基平和，无先天的生肖冲突。" % pair_y),
        "相刑": (5, "相刑", "%s 生肖相刑：家庭层面可能有些口舌心结，宜多沟通化解。" % pair_y),
        "六害": (5, "六害", "%s 生肖相害：传统上认为易有外人挑拨或小误会，双方需坚定信任。" % pair_y),
        "六冲": (4, "六冲", "%s 生肖相冲：传统合婚视为根基不稳，彼此家庭观念可能差异较大，需要更多包容。" % pair_y),
    }
    sc, lb, tx = ymap[yrel]
    d3 = _dim("生肖年支", "zodiac", sc, 15, lb, tx)
    if yrel == "六合":
        strengths.append("生肖六合：根基相合，易得双方家庭与长辈祝福。")
    elif yrel == "三合":
        strengths.append("生肖三合：家庭观念契合，利于共同经营生活。")
    if yrel in ("六冲", "六害", "相刑"):
        cautions.append("生肖%s：传统合婚较忌，但仅看年支较片面，可把重点放在日柱与五行互补上，用后天相处化解。" % yrel)
    dims.append(d3)

    # -------- 4. 五行互补（25 分）--------
    def _share(src: dict, dst: dict) -> float:
        return sum(src["percents"].get(e, 0.0) for e in dst["favorable"]) / 100.0

    a2b = _share(a, b)  # B 的五行中有多少是 A 的喜用（A 从 B 处受益）
    b2a = _share(b, a)
    comp = (a2b + b2a) / 2.0
    comp_score = min(25.0, 25.0 * comp * 1.25)
    if comp_score >= 19:
        d4 = _dim("五行互补", "elements", comp_score, 25, "高度互补",
                  "%s的命局中约 %.0f%% 的力量是%s的喜用五行，%s的命局中约 %.0f%% 是%s的喜用——双方五行高度互补，在一起能彼此成就。" % (
                      b["name"], b2a * 100, a["name"], a["name"], a2b * 100, b["name"]))
        strengths.append("五行高度互补：对方命局恰好补足你的喜用，久处能彼此滋养、运势互助。")
    elif comp_score >= 13:
        d4 = _dim("五行互补", "elements", comp_score, 25, "较好互补",
                  "%s约 %.0f%% 的力量是%s的喜用，%s约 %.0f%% 为%s的喜用——五行互补较好，相处中能互相补位。" % (
                      b["name"], b2a * 100, a["name"], a["name"], a2b * 100, b["name"]))
    elif comp_score >= 8:
        d4 = _dim("五行互补", "elements", comp_score, 25, "一般互补",
                  "%s约 %.0f%% 的力量为%s的喜用，%s约 %.0f%% 为%s的喜用——五行互补一般，更多需要性格上的理解与迁就。" % (
                      b["name"], b2a * 100, a["name"], a["name"], a2b * 100, b["name"]))
    else:
        d4 = _dim("五行互补", "elements", comp_score, 25, "互补较弱",
                  "%s与%s的喜用五行重合度较低（约 %.0f%%），双方偏旺的五行未必是对方所需，相处需多些包容与独立空间。" % (
                      a["name"], b["name"], comp * 100))
        cautions.append("五行互补偏弱：与其勉强改变对方，不如各自保留兴趣爱好与成长空间，反而更长久。")
    if a["strongest"] == b["strongest"]:
        d4["text"] += "两人同为「%s」最旺，气息相投，但也容易在同一问题上一起钻牛角尖。" % a["strongest"]
        cautions.append("两人五行同旺「%s」：优点相似、短板也相似，宜刻意互补分工。" % a["strongest"])
    dims.append(d4)

    # -------- 5. 配偶星（10 分）--------
    def _spouse_pts(brief):
        s = brief["spouse_star_score"]
        if s <= 0:
            return 2.0, "不显"
        return min(5.0, 2.5 + s * 1.0), "显现"

    pts_a, st_a = _spouse_pts(a)
    pts_b, st_b = _spouse_pts(b)
    both_star = st_a == "显现" and st_b == "显现"
    d5 = _dim("配偶星", "spouse_star", pts_a + pts_b, 10, "双方皆显" if both_star else "一方不显",
              "%s（%s）以「%s」为配偶星，力量%s；%s（%s）以「%s」为配偶星，力量%s。%s" % (
                  a["name"], a["gender_label"], a["spouse_star"], "显现" if st_a == "显现" else "不显",
                  b["name"], b["gender_label"], b["spouse_star"], "显现" if st_b == "显现" else "不显",
                  "双方配偶星皆现，重感情、有责任感，对婚姻的期待清晰。" if both_star
                  else "一方或双方配偶星不显，缘分更要靠主动争取与经营。"))
    if both_star:
        strengths.append("双方配偶星皆现：重感情、有责任感，对婚姻的期待清晰。")
    dims.append(d5)

    total = round(sum(d["score"] for d in dims), 1)
    rating, rating_text = None, None
    for threshold, rt, rtxt in T.MATCH_RATINGS:
        if total >= threshold:
            rating, rating_text = rt, rtxt
            break

    if not strengths:
        strengths.append("两人之间没有明显硬伤，整体属于平稳相处的组合，感情靠日常点滴积累。")

    if total >= 58 and not advice:
        advice.append("多创造共同回忆（旅行、共同爱好），让感情在柴米油盐之外保持新鲜感。")
        advice.append("尊重彼此的原生家庭与生活习惯，重大规划（购房、育儿、财务）提前商量。")
    elif total < 58:
        advice.append("先深入了解彼此的三观与生活节奏，不急于做重大决定，时间会给出答案。")
        advice.append("把分歧摊开来说，建立“不翻旧账、不冷战”的沟通规则。")
    if total >= 45 and total < 85:
        advice.append("可多与双方长辈朋友相处，获得身边人的祝福与支持会让关系更稳固。")

    summary = "%s 与 %s 合婚得分 %.1f 分，评级「%s」。核心契合点为%s，主要磨合点在%s。" % (
        a["name"], b["name"], total, rating,
        "、".join([d["name"] + "·" + d["label"] for d in dims if d["percent"] >= 80]) or "整体平稳",
        "、".join([d["name"] + "·" + d["label"] for d in dims if d["percent"] < 50]) or "无明显硬伤",
    )

    return {
        "a": a,
        "b": b,
        "score": total,
        "rating": rating,
        "rating_text": rating_text,
        "dimensions": dims,
        "strengths": strengths,
        "cautions": cautions,
        "advice": advice,
        "summary": summary,
    }
