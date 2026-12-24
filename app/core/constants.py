# -*- coding: utf-8 -*-
"""天干地支、五行、十神、刑冲合害等基础常量与关系统计。"""

STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]
BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]
ELEMENTS = ["木", "火", "土", "金", "水"]

STEM_ELEMENT = {
    "甲": "木", "乙": "木", "丙": "火", "丁": "火", "戊": "土",
    "己": "土", "庚": "金", "辛": "金", "壬": "水", "癸": "水",
}
STEM_YINYANG = {s: ("阳" if i % 2 == 0 else "阴") for i, s in enumerate(STEMS)}

BRANCH_ELEMENT = {
    "子": "水", "丑": "土", "寅": "木", "卯": "木", "辰": "土", "巳": "火",
    "午": "火", "未": "土", "申": "金", "酉": "金", "戌": "土", "亥": "水",
}
BRANCH_YINYANG = {b: ("阳" if i % 2 == 0 else "阴") for i, b in enumerate(BRANCHES)}
BRANCH_ANIMAL = {
    "子": "鼠", "丑": "牛", "寅": "虎", "卯": "兔", "辰": "龙", "巳": "蛇",
    "午": "马", "未": "羊", "申": "猴", "酉": "鸡", "戌": "狗", "亥": "猪",
}

# 地支藏干：(天干, 权重)，权重和为 1
HIDDEN_STEMS = {
    "子": [("癸", 1.0)],
    "丑": [("己", 0.6), ("癸", 0.3), ("辛", 0.1)],
    "寅": [("甲", 0.6), ("丙", 0.3), ("戊", 0.1)],
    "卯": [("乙", 1.0)],
    "辰": [("戊", 0.6), ("乙", 0.3), ("癸", 0.1)],
    "巳": [("丙", 0.6), ("庚", 0.3), ("戊", 0.1)],
    "午": [("丁", 0.7), ("己", 0.3)],
    "未": [("己", 0.6), ("丁", 0.3), ("乙", 0.1)],
    "申": [("庚", 0.6), ("壬", 0.3), ("戊", 0.1)],
    "酉": [("辛", 1.0)],
    "戌": [("戊", 0.6), ("辛", 0.3), ("丁", 0.1)],
    "亥": [("壬", 0.7), ("甲", 0.3)],
}

ELEMENT_GENERATES = {"木": "火", "火": "土", "土": "金", "金": "水", "水": "木"}  # 我生
ELEMENT_CONTROLS = {"木": "土", "土": "水", "水": "火", "火": "金", "金": "木"}   # 我克


def generated_by(el: str) -> str:
    """生我者。"""
    for k, v in ELEMENT_GENERATES.items():
        if v == el:
            return k
    raise KeyError(el)


def controlled_by(el: str) -> str:
    """克我者。"""
    for k, v in ELEMENT_CONTROLS.items():
        if v == el:
            return k
    raise KeyError(el)


def ten_god(day_stem: str, other_stem: str) -> str:
    """以日干为“我”，求另一个天干的十神。"""
    me = STEM_ELEMENT[day_stem]
    other = STEM_ELEMENT[other_stem]
    same_polarity = (STEMS.index(day_stem) % 2) == (STEMS.index(other_stem) % 2)
    if other == me:
        return "比肩" if same_polarity else "劫财"
    if ELEMENT_GENERATES[me] == other:
        return "食神" if same_polarity else "伤官"
    if ELEMENT_CONTROLS[me] == other:
        return "偏财" if same_polarity else "正财"
    if ELEMENT_CONTROLS[other] == me:
        return "七杀" if same_polarity else "正官"
    return "偏印" if same_polarity else "正印"


TEN_GOD_GROUPS = {
    "比肩": "比劫", "劫财": "比劫",
    "食神": "食伤", "伤官": "食伤",
    "正财": "财星", "偏财": "财星",
    "正官": "官杀", "七杀": "官杀",
    "正印": "印星", "偏印": "印星",
}

# ---------------- 天干关系 ----------------
STEM_WUHE = {
    frozenset(("甲", "己")): "土",
    frozenset(("乙", "庚")): "金",
    frozenset(("丙", "辛")): "水",
    frozenset(("丁", "壬")): "木",
    frozenset(("戊", "癸")): "火",
}
STEM_CHONG = {
    frozenset(("甲", "庚")), frozenset(("乙", "辛")),
    frozenset(("丙", "壬")), frozenset(("丁", "癸")),
}

# ---------------- 地支关系 ----------------
BRANCH_LIUHE = {
    frozenset(("子", "丑")): "土", frozenset(("寅", "亥")): "木",
    frozenset(("卯", "戌")): "火", frozenset(("辰", "酉")): "金",
    frozenset(("巳", "申")): "水", frozenset(("午", "未")): "土",
}
BRANCH_LIUCHONG = {
    frozenset(("子", "午")), frozenset(("丑", "未")), frozenset(("寅", "申")),
    frozenset(("卯", "酉")), frozenset(("辰", "戌")), frozenset(("巳", "亥")),
}
BRANCH_LIUHAI = {
    frozenset(("子", "未")), frozenset(("丑", "午")), frozenset(("寅", "巳")),
    frozenset(("卯", "辰")), frozenset(("申", "亥")), frozenset(("酉", "戌")),
}
SANHE = [
    ("申", "子", "辰", "水"), ("亥", "卯", "未", "木"),
    ("寅", "午", "戌", "火"), ("巳", "酉", "丑", "金"),
]
SANHUI = [
    ("寅", "卯", "辰", "木"), ("巳", "午", "未", "火"),
    ("申", "酉", "戌", "金"), ("亥", "子", "丑", "水"),
]
XING_TRIPLES = [("寅", "巳", "申"), ("丑", "戌", "未"), ("子", "卯")]
SELF_XING = {"辰", "午", "酉", "亥"}


def branch_relations(a: str, b: str) -> list:
    """两个地支之间的关系列表：六合/三合/六冲/六害/相刑/自刑/比和。"""
    rels = []
    key = frozenset((a, b))
    if a == b:
        rels.append("比和")
        if a in SELF_XING:
            rels.append("自刑")
        return rels
    if key in BRANCH_LIUHE:
        rels.append("六合")
    for x, y, z, _el in SANHE:
        if a in (x, y, z) and b in (x, y, z):
            rels.append("三合")
            break
    if key in BRANCH_LIUCHONG:
        rels.append("六冲")
    if key in BRANCH_LIUHAI:
        rels.append("六害")
    for tri in XING_TRIPLES:
        if a in tri and b in tri:
            rels.append("相刑")
            break
    return rels


def sanhe_group(branch: str) -> list:
    for x, y, z, el in SANHE:
        if branch in (x, y, z):
            return [x, y, z]
    return []


def stem_relations(a: str, b: str) -> list:
    rels = []
    key = frozenset((a, b))
    if a == b:
        rels.append("比和")
        return rels
    if key in STEM_WUHE:
        rels.append("五合")
    if key in STEM_CHONG:
        rels.append("相冲")
    ea, eb = STEM_ELEMENT[a], STEM_ELEMENT[b]
    if ELEMENT_GENERATES.get(ea) == eb or ELEMENT_GENERATES.get(eb) == ea:
        rels.append("相生")
    return rels


# 十二长生（用于地支自坐/地势说明，可选展示）
DISHI = ["长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养"]

# 五行 → 展示/建议
ELEMENT_ADVICE = {
    "木": {
        "color": "青、绿", "direction": "东方", "season": "春", "numbers": "3、8",
        "industries": "教育文化、出版传媒、医药健康、服装纺织、园林花木、公益慈善",
        "trait": "仁厚、进取、有规划、向上生长",
    },
    "火": {
        "color": "红、紫、橙", "direction": "南方", "season": "夏", "numbers": "2、7",
        "industries": "能源电力、餐饮、电子科技、文化演艺、互联网、广告营销",
        "trait": "热情、明朗、重礼节、表达力强",
    },
    "土": {
        "color": "黄、棕、咖", "direction": "中央、西南、东北", "season": "长夏", "numbers": "5、10",
        "industries": "房地产、建筑工程、农业、仓储物流、顾问咨询、陶瓷玉石",
        "trait": "诚信、稳重、包容、踏实可靠",
    },
    "金": {
        "color": "白、金、银", "direction": "西方", "season": "秋", "numbers": "4、9",
        "industries": "金融投资、机械制造、法律司法、汽车、珠宝五金、精密硬件",
        "trait": "果断、讲义气、重原则、执行力强",
    },
    "水": {
        "color": "黑、蓝、灰", "direction": "北方", "season": "冬", "numbers": "1、6",
        "industries": "贸易物流、旅游航运、水产饮品、传媒咨询、策划、信息技术",
        "trait": "聪慧、灵活、善变通、洞察力强",
    },
}

# 五行在四季的旺相休囚死
def season_state(element: str, month_branch: str) -> str:
    """某五行在某月建下的旺相休囚死。"""
    month_el = BRANCH_ELEMENT[month_branch]
    if element == month_el:
        return "旺"
    if ELEMENT_GENERATES[month_el] == element:
        return "相"
    if ELEMENT_GENERATES[element] == month_el:
        return "休"
    if ELEMENT_CONTROLS[element] == month_el:
        return "囚"
    return "死"


STATE_SCORE = {"旺": 2.0, "相": 1.0, "休": 0.0, "囚": -1.0, "死": -2.0}

# 桃花（咸池）：年支/日支三合局 → 桃花地支
TAOHUA = {
    "申": "酉", "子": "酉", "辰": "酉",
    "寅": "卯", "午": "卯", "戌": "卯",
    "巳": "午", "酉": "午", "丑": "午",
    "亥": "子", "卯": "子", "未": "子",
}
ELEMENT_DIRECTION = {"木": "东方", "火": "南方", "土": "中央/西南", "金": "西方", "水": "北方"}
