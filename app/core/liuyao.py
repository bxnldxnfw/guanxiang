# -*- coding: utf-8 -*-
"""六爻（纳甲筮法）排盘与规则断卦引擎。

流程：起卦（铜钱/时间/报数/手动）→ 装卦（纳甲、六亲、六神、世应、伏神、变爻）
→ 断卦（取用神、看旺衰、原神忌神、动爻、世应、旬空月破、卦体）→ 吉凶与应期。
历法部分（日辰、月建、旬空）基于 lunar_python。
"""
from __future__ import annotations

import random
from datetime import datetime

from lunar_python import Solar

from . import constants as C
from . import texts as T

# ==========================================================================
# 八卦与纳甲
# ==========================================================================
TRIGRAMS = {
    "乾": {"lines": (1, 1, 1), "symbol": "☰", "nature": "天", "element": "金",
           "inner": [("甲", "子"), ("甲", "寅"), ("甲", "辰")],
           "outer": [("壬", "午"), ("壬", "申"), ("壬", "戌")]},
    "兑": {"lines": (1, 1, 0), "symbol": "☱", "nature": "泽", "element": "金",
           "inner": [("丁", "巳"), ("丁", "卯"), ("丁", "丑")],
           "outer": [("丁", "亥"), ("丁", "酉"), ("丁", "未")]},
    "离": {"lines": (1, 0, 1), "symbol": "☲", "nature": "火", "element": "火",
           "inner": [("己", "卯"), ("己", "丑"), ("己", "亥")],
           "outer": [("己", "酉"), ("己", "未"), ("己", "巳")]},
    "震": {"lines": (1, 0, 0), "symbol": "☳", "nature": "雷", "element": "木",
           "inner": [("庚", "子"), ("庚", "寅"), ("庚", "辰")],
           "outer": [("庚", "午"), ("庚", "申"), ("庚", "戌")]},
    "巽": {"lines": (0, 1, 1), "symbol": "☴", "nature": "风", "element": "木",
           "inner": [("辛", "丑"), ("辛", "亥"), ("辛", "酉")],
           "outer": [("辛", "未"), ("辛", "巳"), ("辛", "卯")]},
    "坎": {"lines": (0, 1, 0), "symbol": "☵", "nature": "水", "element": "水",
           "inner": [("戊", "寅"), ("戊", "辰"), ("戊", "午")],
           "outer": [("戊", "申"), ("戊", "戌"), ("戊", "子")]},
    "艮": {"lines": (0, 0, 1), "symbol": "☶", "nature": "山", "element": "土",
           "inner": [("丙", "辰"), ("丙", "午"), ("丙", "申")],
           "outer": [("丙", "戌"), ("丙", "子"), ("丙", "寅")]},
    "坤": {"lines": (0, 0, 0), "symbol": "☷", "nature": "地", "element": "土",
           "inner": [("乙", "未"), ("乙", "巳"), ("乙", "卯")],
           "outer": [("癸", "丑"), ("癸", "亥"), ("癸", "酉")]},
}
LINES_TO_TRIGRAM = {t["lines"]: name for name, t in TRIGRAMS.items()}
XIAN_TIAN_NUM = {1: "乾", 2: "兑", 3: "离", 4: "震", 5: "巽", 6: "坎", 7: "艮", 8: "坤"}

# 六十四卦：(上卦, 下卦) → (卦名, 卦辞, 象意)
KING_WEN = {
    ("乾", "乾"): ("乾为天", "元亨，利贞。", "天行健，刚健中正，大吉大利，宜守正进取。"),
    ("坤", "坤"): ("坤为地", "元亨，利牝马之贞。", "厚德载物，柔顺包容，宜顺势而为。"),
    ("坎", "震"): ("水雷屯", "元亨，利贞。勿用有攸往，利建侯。", "万物始生，艰难起步，宜积蓄力量。"),
    ("艮", "坎"): ("山水蒙", "亨。匪我求童蒙，童蒙求我。初筮告，再三渎，渎则不告。利贞。", "蒙昧初开，宜求教明师，循序渐进。"),
    ("坎", "乾"): ("水天需", "有孚，光亨，贞吉。利涉大川。", "待时而动，耐心等待，终得亨通。"),
    ("乾", "坎"): ("天水讼", "有孚窒惕，中吉，终凶。利见大人，不利涉大川。", "争讼是非，宜和解退让，不可争强。"),
    ("坤", "坎"): ("地水师", "贞，丈人吉，无咎。", "兴师动众，宜有德长者统率，谨慎行事。"),
    ("坎", "坤"): ("水地比", "吉。原筮，元永贞，无咎。不宁方来，后夫凶。", "亲比互助，择善而从，宜早不宜迟。"),
    ("巽", "乾"): ("风天小畜", "亨。密云不雨，自我西郊。", "小有积蓄，力量尚微，宜守成待发。"),
    ("乾", "兑"): ("天泽履", "履虎尾，不咥人，亨。", "如履虎尾，谨慎前行，以礼行事则吉。"),
    ("坤", "乾"): ("地天泰", "小往大来，吉亨。", "天地交泰，上下和顺，大吉之象。"),
    ("乾", "坤"): ("天地否", "否之匪人，不利君子贞，大往小来。", "天地不交，闭塞不通，宜守正待变。"),
    ("乾", "离"): ("天火同人", "同人于野，亨。利涉大川，利君子贞。", "同心协力，志同道合，利于合作。"),
    ("离", "乾"): ("火天大有", "元亨。", "大有收获，盛大丰有，吉。"),
    ("坤", "艮"): ("地山谦", "亨，君子有终。", "谦受益，低调谦逊，终有善果。"),
    ("震", "坤"): ("雷地豫", "利建侯行师。", "和乐愉悦，顺势而动，宜早作准备。"),
    ("兑", "震"): ("泽雷随", "元亨，利贞，无咎。", "随时随势，择善而随，灵活变通。"),
    ("艮", "巽"): ("山风蛊", "元亨，利涉大川。先甲三日，后甲三日。", "积弊待治，革故鼎新，宜谋划周全。"),
    ("坤", "兑"): ("地泽临", "元亨，利贞。至于八月有凶。", "居高临下，监临督导，盛时思危。"),
    ("巽", "坤"): ("风地观", "盥而不荐，有孚颙若。", "观察省思，静观其变，以诚感人。"),
    ("离", "震"): ("火雷噬嗑", "亨。利用狱。", "咬合排除障碍，宜明断是非，果断处理。"),
    ("艮", "离"): ("山火贲", "亨。小利有攸往。", "文饰美化，小有可为，宜重实质。"),
    ("艮", "坤"): ("山地剥", "不利有攸往。", "剥落衰退，宜静守，不宜妄动。"),
    ("坤", "震"): ("地雷复", "亨。出入无疾，朋来无咎。反复其道，七日来复。利有攸往。", "一阳来复，否极泰来，转机初现。"),
    ("乾", "震"): ("天雷无妄", "元亨，利贞。其匪正有眚，不利有攸往。", "不妄为，守本分，顺其自然则吉。"),
    ("艮", "乾"): ("山天大畜", "利贞。不家食吉，利涉大川。", "大有蓄积，厚积薄发，宜广纳贤才。"),
    ("艮", "震"): ("山雷颐", "贞吉。观颐，自求口实。", "颐养之道，慎言节食，自食其力。"),
    ("兑", "巽"): ("泽风大过", "栋桡。利有攸往，亨。", "阳盛阴衰，负担过重，非常时期行非常事。"),
    ("坎", "坎"): ("坎为水", "习坎，有孚，维心亨，行有尚。", "重重险阻，守信坚定，以诚涉险。"),
    ("离", "离"): ("离为火", "利贞，亨。畜牝牛，吉。", "光明依附，柔顺中正，光明磊落。"),
    ("兑", "艮"): ("泽山咸", "亨，利贞。取女吉。", "感应相通，两情相悦，婚姻大吉。"),
    ("震", "巽"): ("雷风恒", "亨，无咎，利贞。利有攸往。", "恒久之道，持之以恒，守常则吉。"),
    ("乾", "艮"): ("天山遁", "亨，小利贞。", "退避隐忍，以退为进，明哲保身。"),
    ("震", "乾"): ("雷天大壮", "利贞。", "阳刚壮盛，声势浩大，宜守正勿过。"),
    ("离", "坤"): ("火地晋", "康侯用锡马蕃庶，昼日三接。", "旭日东升，晋升上进，吉。"),
    ("坤", "离"): ("地火明夷", "利艰贞。", "光明受阻，韬光养晦，守正待时。"),
    ("巽", "离"): ("风火家人", "利女贞。", "家庭和睦，各守其位，内治为先。"),
    ("离", "兑"): ("火泽睽", "小事吉。", "乖离不合，求同存异，小事可为。"),
    ("坎", "艮"): ("水山蹇", "利西南，不利东北。利见大人，贞吉。", "前路艰难，宜止则止，求助贵人。"),
    ("震", "坎"): ("雷水解", "利西南。无所往，其来复吉。有攸往，夙吉。", "险难消解，宜早行动，宽恕和解。"),
    ("艮", "兑"): ("山泽损", "有孚，元吉，无咎，可贞。利有攸往。", "损下益上，有舍有得，诚信则吉。"),
    ("巽", "震"): ("风雷益", "利有攸往，利涉大川。", "损上益下，增益进取，利于行动。"),
    ("兑", "乾"): ("泽天夬", "扬于王庭，孚号有厉。告自邑，不利即戎。利有攸往。", "决断除弊，果敢决断，忌用武力。"),
    ("乾", "巽"): ("天风姤", "女壮，勿用取女。", "不期而遇，机缘忽至，慎防小人。"),
    ("兑", "坤"): ("泽地萃", "亨。王假有庙。利见大人，亨，利贞。用大牲吉。利有攸往。", "荟萃聚集，人心所向，聚众成事。"),
    ("坤", "巽"): ("地风升", "元亨。用见大人，勿恤。南征吉。", "步步高升，积小成大，顺势进取。"),
    ("兑", "坎"): ("泽水困", "亨。贞，大人吉，无咎。有言不信。", "处境困顿，守正自持，静待转机。"),
    ("坎", "巽"): ("水风井", "改邑不改井，无丧无得，往来井井。汔至亦未繘井，羸其瓶，凶。", "井养不穷，守常稳定，宜修德养人。"),
    ("兑", "离"): ("泽火革", "己日乃孚。元亨，利贞，悔亡。", "变革除旧，顺天应人，时机成熟则吉。"),
    ("离", "巽"): ("火风鼎", "元吉，亨。", "鼎新立业，稳重养贤，大吉。"),
    ("震", "震"): ("震为雷", "亨。震来虩虩，笑言哑哑。震惊百里，不丧匕鬯。", "震动惊惧，处变不惊，先惊后安。"),
    ("艮", "艮"): ("艮为山", "艮其背，不获其身；行其庭，不见其人。无咎。", "当止则止，沉稳静守，适可而止。"),
    ("巽", "艮"): ("风山渐", "女归吉，利贞。", "循序渐进，稳步发展，婚姻吉。"),
    ("震", "兑"): ("雷泽归妹", "征凶，无攸利。", "急于求成，位序不当，慎防冲动。"),
    ("震", "离"): ("雷火丰", "亨。王假之，勿忧，宜日中。", "丰盛盛大，盛极防衰，宜守中道。"),
    ("离", "艮"): ("火山旅", "小亨。旅贞吉。", "羁旅在外，谨慎安分，小有亨通。"),
    ("巽", "巽"): ("巽为风", "小亨。利有攸往。利见大人。", "谦逊顺从，随风而入，柔顺通达。"),
    ("兑", "兑"): ("兑为泽", "亨，利贞。", "和悦喜悦，以诚待人，口才交际。"),
    ("巽", "坎"): ("风水涣", "亨。王假有庙。利涉大川，利贞。", "涣散离析，宜聚人心，化解分散。"),
    ("坎", "兑"): ("水泽节", "亨。苦节不可贞。", "节制有度，适可而止，过犹不及。"),
    ("巽", "兑"): ("风泽中孚", "豚鱼吉。利涉大川，利贞。", "诚信中孚，以诚感人，吉。"),
    ("震", "艮"): ("雷山小过", "亨，利贞。可小事，不可大事。飞鸟遗之音，不宜上，宜下，大吉。", "小有过越，宜下不宜上，小事可为。"),
    ("坎", "离"): ("水火既济", "亨，小利贞。初吉终乱。", "事已成，守成防变，慎终如始。"),
    ("离", "坎"): ("火水未济", "亨。小狐汔济，濡其尾，无攸利。", "尚未完成，继续努力，慎终如始。"),
}

LIUHE_HEX = {"天地否", "地天泰", "泽水困", "水泽节", "山火贲", "火山旅", "地雷复", "雷地豫"}
LIUCHONG_HEX = {"乾为天", "兑为泽", "离为火", "震为雷", "巽为风", "坎为水", "艮为山", "坤为地",
                "天雷无妄", "雷天大壮"}

LIUSHEN = ["青龙", "朱雀", "勾陈", "腾蛇", "白虎", "玄武"]
LIUSHEN_START = {"甲": 0, "乙": 0, "丙": 1, "丁": 1, "戊": 2, "己": 3, "庚": 4, "辛": 4, "壬": 5, "癸": 5}
LIUQIN_LIST = ["父母", "兄弟", "子孙", "妻财", "官鬼"]

LINE_NAMES = {6: "老阴", 7: "少阳", 8: "少阴", 9: "老阳"}
JINSHEN_PAIRS = [("亥", "子"), ("寅", "卯"), ("巳", "午"), ("申", "酉"),
                 ("丑", "辰"), ("辰", "未"), ("未", "戌"), ("戌", "丑")]
MUKU = {"木": "未", "火": "戌", "金": "丑", "水": "辰", "土": "辰"}


# ==========================================================================
# 八宫与世应
# ==========================================================================
def _flip(bits: tuple, idx: int) -> tuple:
    b = list(bits)
    b[idx] = 1 - b[idx]
    return tuple(b)


def _compute_palaces() -> dict:
    palaces = {}
    stage_names = ["一世", "二世", "三世", "四世", "五世"]
    for name, t in TRIGRAMS.items():
        pure = t["lines"] + t["lines"]  # 下卦三位 + 上卦三位
        entries = [("本宫", pure, 6)]
        cur = pure
        for i in range(5):
            cur = _flip(cur, i)
            entries.append((stage_names[i], cur, i + 1))
        you = _flip(cur, 3)
        entries.append(("游魂", you, 4))
        gui = _flip(_flip(_flip(you, 0), 1), 2)
        entries.append(("归魂", gui, 3))
        for stage, bits, shi in entries:
            palaces[bits] = {
                "palace": name, "element": t["element"], "stage": stage,
                "shi": shi, "ying": ((shi + 2) % 6) + 1,
            }
    return palaces


PALACES = _compute_palaces()


# ==========================================================================
# 起卦
# ==========================================================================
def cast_coins(rng=None) -> list:
    """三枚铜钱摇六次（自下而上）。背=阳面，字=阴面：一背少阳、两背少阴、三背老阳、三字老阴。"""
    rng = rng or random.SystemRandom()
    out = []
    for _ in range(6):
        coins = [rng.randint(0, 1) for _ in range(3)]
        backs = sum(coins)
        value = {0: 6, 1: 7, 2: 8, 3: 9}[backs]
        out.append({
            "value": value,
            "coins": ["背" if c else "字" for c in coins],
            "name": LINE_NAMES[value],
            "moving": value in (6, 9),
        })
    return out


def _lines_from_trigrams(lower_name: str, upper_name: str, moving_pos: int | None) -> list:
    """由上下卦生成六爻数值（moving_pos 为 1-6）。"""
    bits = TRIGRAMS[lower_name]["lines"] + TRIGRAMS[upper_name]["lines"]
    vals = []
    for i, b in enumerate(bits):
        pos = i + 1
        if moving_pos == pos:
            vals.append(9 if b else 6)
        else:
            vals.append(7 if b else 8)
    return vals


def cast_time(dt: datetime) -> dict:
    """梅花易数时间起卦：年支数 + 农历月 + 农历日 取上卦，加时辰数取下卦，总数取动爻。"""
    solar = Solar.fromYmdHms(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)
    lunar = solar.getLunar()
    year_num = C.BRANCHES.index(lunar.getYearZhi()) + 1
    month_num = abs(lunar.getMonth())
    day_num = lunar.getDay()
    hour_num = C.BRANCHES.index(lunar.getTimeZhi()) + 1
    total = year_num + month_num + day_num + hour_num
    upper_num = (year_num + month_num + day_num) % 8 or 8
    lower_num = total % 8 or 8
    moving = total % 6 or 6
    vals = _lines_from_trigrams(XIAN_TIAN_NUM[lower_num], XIAN_TIAN_NUM[upper_num], moving)
    return {
        "lines": vals,
        "detail": "年支%s(%d) + 农历%d月(%d) + %d日(%d) → 上卦%s(%d)；再加%s时(%d) → 下卦%s(%d)；总数%d ÷ 6 余 %d → 动爻第%d爻" % (
            lunar.getYearZhi(), year_num, month_num, month_num, day_num, day_num,
            XIAN_TIAN_NUM[upper_num], upper_num, lunar.getTimeZhi(), hour_num,
            XIAN_TIAN_NUM[lower_num], lower_num, total, moving, moving,
        ),
    }


def cast_numbers(n1: int, n2: int, n3: int) -> dict:
    """报数起卦：数一取上卦，数二取下卦，数三取动爻。"""
    if n1 <= 0 or n2 <= 0 or n3 <= 0:
        raise ValueError("报数须为正整数")
    upper_num = n1 % 8 or 8
    lower_num = n2 % 8 or 8
    moving = n3 % 6 or 6
    vals = _lines_from_trigrams(XIAN_TIAN_NUM[lower_num], XIAN_TIAN_NUM[upper_num], moving)
    return {
        "lines": vals,
        "detail": "数一 %d → 上卦%s(%d)；数二 %d → 下卦%s(%d)；数三 %d ÷ 6 余 %d → 动爻第%d爻" % (
            n1, XIAN_TIAN_NUM[upper_num], upper_num, n2, XIAN_TIAN_NUM[lower_num], lower_num,
            n3, moving, moving,
        ),
    }


def cast_manual(values: list) -> dict:
    vals = []
    for v in values:
        iv = int(v)
        if iv not in (6, 7, 8, 9):
            raise ValueError("每一爻只能是 6(老阴)、7(少阳)、8(少阴)、9(老阳)")
        vals.append(iv)
    if len(vals) != 6:
        raise ValueError("需要恰好六爻")
    return {"lines": vals, "detail": "手动装卦"}


# ==========================================================================
# 时间信息（月建、日辰、旬空、六神起点）
# ==========================================================================
def get_time_info(dt: datetime | None = None) -> dict:
    dt = dt or datetime.now()
    solar = Solar.fromYmdHms(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)
    lunar = solar.getLunar()
    ec = lunar.getEightChar()
    day_gz = ec.getDay()
    xunkong_text = ec.getDayXunKong()
    # getMonthInChinese() 对闰月已自带“闰”字，无需再拼前缀
    return {
        "datetime": dt.strftime("%Y-%m-%d %H:%M"),
        "lunar": "%s年 %s月%s %s时" % (
            lunar.getYearInGanZhi(), lunar.getMonthInChinese(),
            lunar.getDayInChinese(), lunar.getTimeZhi()),
        "pillars": {
            "year": ec.getYear(), "month": ec.getMonth(),
            "day": ec.getDay(), "time": ec.getTime(),
        },
        "month_zhi": ec.getMonthZhi(),
        "month_element": C.BRANCH_ELEMENT[ec.getMonthZhi()],
        "day_ganzhi": day_gz,
        "day_gan": day_gz[0],
        "day_zhi": day_gz[1],
        "day_element": C.BRANCH_ELEMENT[day_gz[1]],
        "xunkong": [xunkong_text[0], xunkong_text[1]],
        "xunkong_text": xunkong_text,
        "liushen_start": LIUSHEN_START[day_gz[0]],
    }


# ==========================================================================
# 装卦
# ==========================================================================
def _liuqin(palace_el: str, el: str) -> str:
    if el == palace_el:
        return "兄弟"
    if C.ELEMENT_GENERATES[palace_el] == el:
        return "子孙"
    if C.ELEMENT_GENERATES[el] == palace_el:
        return "父母"
    if C.ELEMENT_CONTROLS[palace_el] == el:
        return "妻财"
    return "官鬼"


def _liuqin_elements(palace_el: str) -> dict:
    """返回 六亲 → 五行 的映射。"""
    return {
        "兄弟": palace_el,
        "子孙": C.ELEMENT_GENERATES[palace_el],
        "妻财": C.ELEMENT_CONTROLS[palace_el],
        "官鬼": C.controlled_by(palace_el),
        "父母": C.generated_by(palace_el),
    }


def _najia(trigram: str, is_upper: bool, pos_in_tri: int) -> tuple:
    t = TRIGRAMS[trigram]
    return t["outer" if is_upper else "inner"][pos_in_tri]


def _hex_meta(bits: tuple) -> dict:
    lower = LINES_TO_TRIGRAM[bits[:3]]
    upper = LINES_TO_TRIGRAM[bits[3:]]
    name, guaci, xiangyi = KING_WEN[(upper, lower)]
    pal = PALACES[bits]
    return {
        "bits": bits, "lower": lower, "upper": upper, "name": name,
        "guaci": guaci, "xiangyi": xiangyi,
        "upper_symbol": TRIGRAMS[upper]["symbol"], "lower_symbol": TRIGRAMS[lower]["symbol"],
        "upper_nature": TRIGRAMS[upper]["nature"], "lower_nature": TRIGRAMS[lower]["nature"],
        "palace": pal["palace"], "palace_label": pal["palace"] + "宫",
        "palace_element": pal["element"], "stage": pal["stage"],
        "shi": pal["shi"], "ying": pal["ying"],
        "is_liuhe": name in LIUHE_HEX, "is_liuchong": name in LIUCHONG_HEX,
    }


def _raw_line(i: int, bits: tuple, palace_el: str) -> dict:
    """按爻位 i(0-5) 取纳甲干支与六亲。"""
    lower = LINES_TO_TRIGRAM[bits[:3]]
    upper = LINES_TO_TRIGRAM[bits[3:]]
    is_upper = i >= 3
    tri = upper if is_upper else lower
    stem, branch = _najia(tri, is_upper, i - 3 if is_upper else i)
    el = C.BRANCH_ELEMENT[branch]
    return {
        "pos": i + 1,
        "yinyang": "阳" if bits[i] else "阴",
        "liuqin": _liuqin(palace_el, el),
        "gan": stem, "zhi": branch, "element": el,
    }


def _change_relation(ben_line: dict, bian_line: dict) -> dict:
    """动爻与变爻的关系（回头生克、进退神、回头合、化墓）。"""
    b_el, h_el = ben_line["element"], bian_line["element"]
    bz, hz = ben_line["zhi"], bian_line["zhi"]
    rels = []
    if C.ELEMENT_GENERATES[h_el] == b_el:
        rels.append("回头生")
    if C.ELEMENT_CONTROLS[h_el] == b_el:
        rels.append("回头克")
    if (bz, hz) in JINSHEN_PAIRS:
        rels.append("化进神")
    if (hz, bz) in JINSHEN_PAIRS:
        rels.append("化退神")
    if "六合" in C.branch_relations(bz, hz):
        rels.append("回头合")
    if MUKU.get(b_el) == hz:
        rels.append("化墓")
    return {"relations": rels}


def build_hexagram(lines: list) -> dict:
    """由六爻数值（6/7/8/9，自下而上）装出完整卦象。"""
    if len(lines) != 6:
        raise ValueError("需要恰好六爻")
    for v in lines:
        if int(v) not in (6, 7, 8, 9):
            raise ValueError("爻值只能是 6/7/8/9")
    vals = [int(v) for v in lines]
    bits = tuple(1 if v in (7, 9) else 0 for v in vals)
    moving = [v in (6, 9) for v in vals]
    meta = _hex_meta(bits)
    palace_el = meta["palace_element"]

    # -------- 变卦 --------
    changed_bits = tuple(1 - b if moving[i] else b for i, b in enumerate(bits))
    has_change = any(moving)
    bian_meta = _hex_meta(changed_bits) if has_change else None

    # -------- 伏神：本宫纯卦中缺失的六亲 --------
    present = {_raw_line(i, bits, palace_el)["liuqin"] for i in range(6)}
    missing = [q for q in LIUQIN_LIST if q not in present]
    pure_bits = TRIGRAMS[meta["palace"]]["lines"] * 2
    fushen_map = {}
    for q in missing:
        for i in range(6):
            pl = _raw_line(i, pure_bits, palace_el)
            if pl["liuqin"] == q:
                fushen_map.setdefault(i, []).append({
                    "liuqin": pl["liuqin"], "gan": pl["gan"], "zhi": pl["zhi"],
                    "element": pl["element"], "pos": i + 1,
                })

    # -------- 组装六爻 --------
    out_lines = []
    for i in range(6):
        raw = _raw_line(i, bits, palace_el)
        item = {
            "pos": i + 1,
            "yinyang": raw["yinyang"],
            "moving": moving[i],
            "liushen": None,
            "liuqin": raw["liuqin"],
            "gan": raw["gan"],
            "zhi": raw["zhi"],
            "element": raw["element"],
            "shiying": "世" if meta["shi"] == i + 1 else ("应" if meta["ying"] == i + 1 else ""),
            "fushen": fushen_map.get(i, []),
            "change": None,
        }
        if moving[i] and bian_meta is not None:
            bl = _raw_line(i, changed_bits, palace_el)
            rel = _change_relation(raw, bl)
            item["change"] = {
                "liuqin": bl["liuqin"], "gan": bl["gan"], "zhi": bl["zhi"],
                "element": bl["element"], "relations": rel["relations"],
            }
        out_lines.append(item)

    return {"meta": meta, "lines": out_lines, "bian_meta": bian_meta,
            "bian_bits": changed_bits if has_change else None,
            "missing_liuqin": missing}


def attach_time(hexa: dict, ti: dict) -> None:
    """把六神、旬空等时间相关信息挂到卦上（原地修改）。"""
    for ln in hexa["lines"]:
        ln["liushen"] = LIUSHEN[(ti["liushen_start"] + ln["pos"] - 1) % 6]
        ln["is_kong"] = ln["zhi"] in ti["xunkong"]
        if ln["change"]:
            ln["change"]["is_kong"] = ln["change"]["zhi"] in ti["xunkong"]


# ==========================================================================
# 断卦：爻的旺衰评估
# ==========================================================================
STATE_ORDER = ["旺", "相", "休", "囚", "死"]


def _day_relation(day_el: str, el: str) -> tuple:
    if day_el == el:
        return ("日扶", 0.5)
    if C.ELEMENT_GENERATES[day_el] == el:
        return ("日生", 1.5)
    if C.ELEMENT_GENERATES[el] == day_el:
        return ("泄气", -0.3)
    if C.ELEMENT_CONTROLS[day_el] == el:
        return ("日克", -1.5)
    return ("克日", -0.5)


def _strength_label(score: float) -> str:
    if score >= 2.5:
        return "旺"
    if score >= 0.8:
        return "偏旺"
    if score > -0.8:
        return "中和"
    if score > -2.2:
        return "偏弱"
    return "衰弱"


def eval_line(zhi: str, el: str, moving: bool, ti: dict) -> dict:
    """按 月建、日辰、冲合、旬空、动静 评估一爻的力量。"""
    state = C.season_state(el, ti["month_zhi"])
    score = C.STATE_SCORE[state]
    tags = ["月建" + state]
    notes = []

    mrels = C.branch_relations(zhi, ti["month_zhi"])
    if "六冲" in mrels:
        score -= 2.0
        tags.append("月破")
        notes.append("被月建所冲，为月破，力量大减")
    if "六合" in mrels:
        score += 0.5
        tags.append("月合")

    drel, dscore = _day_relation(ti["day_element"], el)
    score += dscore
    tags.append(drel)

    drels = C.branch_relations(zhi, ti["day_zhi"])
    if "六合" in drels:
        score += 1.0
        tags.append("日合")
    if "六冲" in drels:
        if moving:
            score -= 0.5
            tags.append("日冲")
        else:
            score -= 1.5
            tags.append("日破")
            notes.append("静爻被日辰所冲，为日破，根基受损")
    if "相刑" in drels or "自刑" in drels:
        score -= 0.3
        tags.append("日刑")

    is_kong = zhi in ti["xunkong"]
    if is_kong:
        if moving or state in ("旺", "相"):
            score -= 0.3
            tags.append("旬空(不空)")
            notes.append("虽逢旬空，但旺相或发动，不作真空论，出空之时即可应事")
        else:
            score -= 1.5
            tags.append("旬空(真空)")
            notes.append("休囚静爻又逢旬空，为真空无力")

    if moving:
        score += 1.0
        tags.append("发动")

    score = round(score, 2)
    return {
        "score": score, "state": state, "label": _strength_label(score),
        "tags": tags, "notes": notes, "is_kong": is_kong,
    }


# ==========================================================================
# 断卦主流程
# ==========================================================================
def _choose_yongshen(category: str, gender: str | None) -> tuple:
    """返回 (用神六亲 or None 表示取世爻, 取用说明)。"""
    if category == "wealth":
        return "妻财", "求财以「妻财」为用神"
    if category == "career":
        return "官鬼", "事业功名以「官鬼」为用神"
    if category == "study":
        return "父母", "学业文书以「父母」为用神，兼看官鬼"
    if category == "lost":
        return "妻财", "失物以「妻财」为用神"
    if category == "love":
        if gender == "male":
            return "妻财", "男测感情以「妻财」为用神（应爻代表对方）"
        if gender == "female":
            return "官鬼", "女测感情以「官鬼」为用神（应爻代表对方）"
        return None, "未指定性别，感情以世应关系为主：世为自己，应为对方"
    if category == "health":
        return None, "健康以「世爻」为用神，兼看子孙（医药）与官鬼（病源）"
    if category == "travel":
        return None, "出行以「世爻」为自己，兼看应爻与父母（舟车、文书）"
    return None, "综合占问以「世爻」为用神"


def _verdict_from_score(score: float) -> str:
    if score >= 4.0:
        return "大吉"
    if score >= 1.5:
        return "吉"
    if score > -1.5:
        return "中平"
    if score > -4.0:
        return "凶"
    return "大凶"


def analyze(lines: list, dt: datetime | None = None, category: str = "general",
            gender: str | None = None, question: str = "") -> dict:
    """完整断卦。lines 为六爻数值（6/7/8/9，自下而上）。"""
    dt = dt or datetime.now()
    ti = get_time_info(dt)
    hexa = build_hexagram(lines)
    attach_time(hexa, ti)
    meta = hexa["meta"]
    hlines = hexa["lines"]
    palace_el = meta["palace_element"]
    lq_el = _liuqin_elements(palace_el)
    el_lq = {v: k for k, v in lq_el.items()}
    cat = category if category in T.CATEGORY_INFO else "general"

    signals = []  # {"type": "吉"/"凶"/"中", "title": ..., "text": ..., "impact": float}

    def add_signal(kind, title, text, impact):
        signals.append({"type": kind, "title": title, "text": text, "impact": round(impact, 2)})

    # ---------------- 用神 ----------------
    target_lq, yong_reason = _choose_yongshen(cat, gender)
    shi_line = hlines[meta["shi"] - 1]
    ying_line = hlines[meta["ying"] - 1]

    yong_el = lq_el[target_lq] if target_lq else shi_line["element"]
    candidates = []  # 各用神候选（含伏神）
    if target_lq:
        for ln in hlines:
            if ln["liuqin"] == target_lq:
                ev = eval_line(ln["zhi"], ln["element"], ln["moving"], ti)
                candidates.append({
                    "pos": ln["pos"], "zhi": ln["zhi"], "gan": ln["gan"],
                    "element": ln["element"], "liuqin": ln["liuqin"],
                    "is_fushen": False, "moving": ln["moving"],
                    "shiying": ln["shiying"], "eval": ev,
                })
        if not candidates:
            # 用神不上卦 → 取伏神
            for ln in hlines:
                for fz in ln["fushen"]:
                    if fz["liuqin"] == target_lq:
                        ev = eval_line(fz["zhi"], fz["element"], False, ti)
                        fly_ev = eval_line(ln["zhi"], ln["element"], ln["moving"], ti)
                        candidates.append({
                            "pos": ln["pos"], "zhi": fz["zhi"], "gan": fz["gan"],
                            "element": fz["element"], "liuqin": fz["liuqin"],
                            "is_fushen": True, "moving": False, "shiying": ln["shiying"],
                            "eval": ev, "fly": {"pos": ln["pos"], "zhi": ln["zhi"],
                                                 "liuqin": ln["liuqin"], "element": ln["element"],
                                                 "eval": fly_ev},
                        })
    else:
        ev = eval_line(shi_line["zhi"], shi_line["element"], shi_line["moving"], ti)
        candidates.append({
            "pos": shi_line["pos"], "zhi": shi_line["zhi"], "gan": shi_line["gan"],
            "element": shi_line["element"], "liuqin": shi_line["liuqin"],
            "is_fushen": False, "moving": shi_line["moving"], "shiying": "世", "eval": ev,
        })

    if not candidates:
        raise RuntimeError("未能确定用神")

    def _cand_rank(c):
        bonus = 0.0
        if c["shiying"] == "世":
            bonus += 0.2
        if c["moving"]:
            bonus += 0.2
        return c["eval"]["score"] + bonus

    candidates.sort(key=_cand_rank, reverse=True)
    yong = candidates[0]
    yong_score = yong["eval"]["score"]
    yong_is_shi = (not target_lq)
    verdict_score = yong_score

    # ---------------- 用神状态与特殊信号 ----------------
    if target_lq:
        if yong["is_fushen"]:
            add_signal("中", "用神伏藏", "用神「%s」不上卦，伏于第%d爻%s之下；须待冲去飞神或伏神值时方得出头。" % (
                target_lq, yong["pos"], yong["fly"]["liuqin"]), 0.0)
            fly_el, fz_el = yong["fly"]["element"], yong["element"]
            if C.ELEMENT_GENERATES[fly_el] == fz_el:
                add_signal("吉", "飞神生伏神", "飞神「%s」（%s）生伏神「%s」，伏神得助，事有转机。" % (
                    yong["fly"]["zhi"], fly_el, yong["zhi"]), 0.4)
                verdict_score += 0.4
            elif C.ELEMENT_CONTROLS[fly_el] == fz_el:
                add_signal("凶", "飞神克伏神", "飞神「%s」（%s）克伏神「%s」，用神受制，出头不易。" % (
                    yong["fly"]["zhi"], fly_el, yong["zhi"]), -0.6)
                verdict_score -= 0.6
            if yong["eval"]["score"] >= 0.8:
                add_signal("中", "伏神有气", "伏神得月日生扶，力量尚可，逢冲飞、值日之时可应。", 0.2)
                verdict_score += 0.2
            else:
                add_signal("凶", "伏神无力", "伏神休囚衰弱，又受飞神压制，所求之事短期难成。", -0.8)
                verdict_score -= 0.8
        else:
            if yong["shiying"] == "世":
                add_signal("吉", "用神持世", "用神临世爻，所求之物/事与己贴身，得之较易。", 0.5)
                verdict_score += 0.5
            elif yong["shiying"] == "应":
                add_signal("中", "用神临应", "用神临应爻，所求在对方或外部，需主动争取。", 0.0)
            if len([c for c in candidates if not c["is_fushen"]]) > 1:
                add_signal("中", "用神两现", "卦中「%s」两现，取其中旺相有力的一爻（第%d爻）为用。" % (target_lq, yong["pos"]), 0.0)

    # 用神月破 / 旬空 提示
    if "月破" in yong["eval"]["tags"]:
        add_signal("凶", "用神月破", "用神被月建所冲，为月破，当下力量涣散，事难速成。", -0.6)
        verdict_score -= 0.6
    if yong["eval"]["is_kong"] and "旬空(真空)" in yong["eval"]["tags"]:
        add_signal("凶", "用神真空", "用神休囚静爻又逢旬空，为真空，所求之事恐落空。", -0.6)
        verdict_score -= 0.6
    elif yong["eval"]["is_kong"]:
        add_signal("中", "用神旬空", "用神逢旬空但旺相/发动，不为真空，出空或冲空之时可成。", 0.0)

    # ---------------- 原神 / 忌神 / 仇神 ----------------
    def _god(lq: str) -> dict:
        gx = [ln for ln in hlines if ln["liuqin"] == lq]
        if not gx:
            return {"liuqin": lq, "element": lq_el[lq], "present": False, "positions": [],
                    "score": None, "label": "不现", "moving": False}
        evs = [(ln, eval_line(ln["zhi"], ln["element"], ln["moving"], ti)) for ln in gx]
        best_ln, best_ev = max(evs, key=lambda x: x[1]["score"])
        return {
            "liuqin": lq, "element": lq_el[lq], "present": True,
            "positions": [ln["pos"] for ln in gx],
            "score": best_ev["score"], "label": best_ev["label"],
            "moving": any(ln["moving"] for ln in gx),
            "zhi": best_ln["zhi"], "tags": best_ev["tags"],
            "moving_positions": [ln["pos"] for ln in gx if ln["moving"]],
        }

    ys_lq = el_lq[C.generated_by(yong_el)]
    js_lq = el_lq[C.controlled_by(yong_el)]
    cs_lq = el_lq[C.generated_by(lq_el[js_lq])]
    yuanshen = _god(ys_lq)
    jishen = _god(js_lq)
    choushen = _god(cs_lq)

    # 原神
    if yuanshen["present"]:
        ys = yuanshen["score"]
        if yuanshen["moving"] and ys >= 0:
            add_signal("吉", "原神发动", "原神「%s」发动且有力，生扶用神，助力明显。" % ys_lq, 1.2)
            verdict_score += 1.2
        elif ys >= 1.5:
            add_signal("吉", "原神旺相", "原神「%s」旺相，生扶用神有力，事有支撑。" % ys_lq, 1.0)
            verdict_score += 1.0
        elif ys >= 0.5:
            add_signal("吉", "原神有气", "原神「%s」尚有余气，能给予一定助力。" % ys_lq, 0.4)
            verdict_score += 0.4
        else:
            add_signal("中", "原神衰弱", "原神「%s」休囚受制，生用之力不足。" % ys_lq, -0.3)
            verdict_score -= 0.3
    else:
        add_signal("中", "原神不现", "卦中不见原神「%s」，用神少人生扶，须靠自身旺相。" % ys_lq, 0.0)

    # 忌神
    if jishen["present"]:
        js = jishen["score"]
        if (jishen["moving"] and js >= 0) or js >= 2.5:
            add_signal("凶", "忌神旺动", "忌神「%s」旺相发动，克制用神，阻力较大。" % js_lq, -1.5)
            verdict_score -= 1.5
        elif js >= 1.2:
            add_signal("凶", "忌神有力", "忌神「%s」得月日生扶，虎视眈眈，需防阻碍。" % js_lq, -0.7)
            verdict_score -= 0.7
        elif js <= -0.8:
            add_signal("吉", "忌神受制", "忌神「%s」衰弱受制，为害有限。" % js_lq, 0.3)
            verdict_score += 0.3
        else:
            add_signal("中", "忌神静而平", "忌神「%s」安静平和，暂无大碍。" % js_lq, -0.2)
            verdict_score -= 0.2
    else:
        add_signal("吉", "忌神不现", "卦中不见忌神「%s」，阻力较小。" % js_lq, 0.3)
        verdict_score += 0.3

    if choushen["present"] and choushen["moving"]:
        add_signal("凶", "仇神发动", "仇神「%s」发动，克原神、生忌神，间接损用。" % cs_lq, -0.5)
        verdict_score -= 0.5

    # ---------------- 动爻分析 ----------------
    moving_lines = [ln for ln in hlines if ln["moving"]]
    for ln in moving_lines:
        el = ln["element"]
        chg = ln["change"]
        rels = chg["relations"] if chg else []
        change_desc = ""
        if chg:
            change_desc = "，化%s%s%s" % (chg["zhi"], chg["element"], ("（" + "、".join(rels) + "）") if rels else "")
            if chg["is_kong"]:
                change_desc += "（化空）"
        # 动爻对用神的作用
        if ln["liuqin"] == target_lq or (not target_lq and ln["pos"] == shi_line["pos"]):
            pass  # 用神自身发动，已在用神旺衰中计入
        elif C.ELEMENT_GENERATES[el] == yong_el:
            power = 0.8
            text_tail = "生扶用神，为助力"
            if "回头克" in rels or "化退神" in rels or (chg and chg["is_kong"]):
                power *= 0.4
                text_tail += "；但动爻自身化%s，生用之力打折" % ("空" if (chg and chg["is_kong"]) else "退" if "化退神" in rels else "回头克")
            elif "化进神" in rels or "回头生" in rels:
                power *= 1.25
                text_tail += "；动爻化进/回头生，力量更足"
            add_signal("吉", "动爻生用", "第%d爻%s「%s」（%s）发动%s，%s。" % (
                ln["pos"], ln["liushen"], ln["liuqin"], ln["zhi"], change_desc, text_tail), power)
            verdict_score += power
        elif C.ELEMENT_CONTROLS[el] == yong_el:
            power = -1.0
            text_tail = "克制用神，为阻力"
            if "回头克" in rels or "化退神" in rels or (chg and chg["is_kong"]):
                power *= 0.4
                text_tail += "；但动爻自身化%s，为害减弱" % ("空" if (chg and chg["is_kong"]) else "退" if "化退神" in rels else "回头克")
            add_signal("凶", "动爻克用", "第%d爻%s「%s」（%s）发动%s，%s。" % (
                ln["pos"], ln["liushen"], ln["liuqin"], ln["zhi"], change_desc, text_tail), power)
            verdict_score += power
        elif C.ELEMENT_GENERATES[yong_el] == el:
            add_signal("中", "用神生动爻", "用神之气被第%d爻「%s」泄耗，需付出较多精力。" % (ln["pos"], ln["liuqin"]), -0.15)
            verdict_score -= 0.15
        else:
            add_signal("中", "动爻比和", "第%d爻「%s」与用神比和，同气相求。" % (ln["pos"], ln["liuqin"]), 0.2)
            verdict_score += 0.2
        # 若不直接作用于用神，看其对世爻的影响
        if not yong_is_shi and ln["pos"] != shi_line["pos"] and ln["element"] != yong_el:
            shi_el = shi_line["element"]
            if C.ELEMENT_CONTROLS[el] == shi_el:
                add_signal("凶", "动爻克世", "第%d爻「%s」（%s）发动克世，自身易感压力。" % (ln["pos"], ln["liuqin"], ln["zhi"]), -0.4)
                verdict_score -= 0.4
            elif C.ELEMENT_GENERATES[el] == shi_el:
                add_signal("吉", "动爻生世", "第%d爻「%s」（%s）发动生世，自身得助。" % (ln["pos"], ln["liuqin"], ln["zhi"]), 0.3)
                verdict_score += 0.3

    # ---------------- 世应分析 ----------------
    shi_ev = eval_line(shi_line["zhi"], shi_line["element"], shi_line["moving"], ti)
    ying_ev = eval_line(ying_line["zhi"], ying_line["element"], ying_line["moving"], ti)
    shi_el, ying_el = shi_line["element"], ying_line["element"]
    shiying_relations = []
    if C.ELEMENT_GENERATES[ying_el] == shi_el:
        shiying_relations.append({"type": "吉", "text": "应爻生世：对方/外部环境对己有利"})
    elif C.ELEMENT_GENERATES[shi_el] == ying_el:
        shiying_relations.append({"type": "中", "text": "世生应：自己付出较多，主动迁就对方"})
    elif C.ELEMENT_CONTROLS[shi_el] == ying_el:
        shiying_relations.append({"type": "吉", "text": "世克应：事情在掌控之中，自己能占主动"})
    elif C.ELEMENT_CONTROLS[ying_el] == shi_el:
        shiying_relations.append({"type": "凶", "text": "应克世：对方/外部环境对己不利，易受压制"})
    else:
        shiying_relations.append({"type": "吉", "text": "世应比和：双方立场相近，相处和谐"})
    b_rels = C.branch_relations(shi_line["zhi"], ying_line["zhi"])
    if "六合" in b_rels:
        shiying_relations.append({"type": "吉", "text": "世应地支六合：彼此投缘，事情易成"})
    if "三合" in b_rels:
        shiying_relations.append({"type": "吉", "text": "世应地支三合：关系紧密，易达成一致"})
    if "六冲" in b_rels:
        shiying_relations.append({"type": "凶", "text": "世应地支六冲：双方易起冲突，事情反复不定"})

    if not yong_is_shi:
        if shi_ev["score"] >= 0.8:
            add_signal("吉", "世爻旺相", "世爻有气（%s），自身状态佳、有底气。" % shi_ev["label"], 0.4)
            verdict_score += 0.4
        elif shi_ev["score"] <= -0.8:
            add_signal("凶", "世爻衰弱", "世爻休囚受制（%s），自身力量不足，宜量力而行。" % shi_ev["label"], -0.5)
            verdict_score -= 0.5
        for r in shiying_relations:
            impact = {"吉": 0.4, "中": -0.1, "凶": -0.5}[r["type"]]
            if "六合" in r["text"] or "三合" in r["text"]:
                impact = 0.6
            if "六冲" in r["text"]:
                impact = -0.8
            add_signal(r["type"], "世应关系", r["text"], impact)
            verdict_score += impact
    else:
        for r in shiying_relations:
            add_signal(r["type"], "世应关系", r["text"], 0.0)

    # ---------------- 卦体：六合 / 六冲 ----------------
    if meta["is_liuhe"]:
        add_signal("吉", "六合卦", "本卦为六合卦，主和合、团聚，成事较稳而略缓。", 0.5)
        verdict_score += 0.5
    if meta["is_liuchong"]:
        if cat in ("health",):
            add_signal("中", "六冲卦", "本卦为六冲卦，占病主病散、亦主反复，需持续观察。", -0.3)
            verdict_score -= 0.3
        else:
            add_signal("凶", "六冲卦", "本卦为六冲卦，主散、主快，诸事易反复变动，难持久。", -0.7)
            verdict_score -= 0.7

    # ---------------- 分类专属补充 ----------------
    if cat == "health":
        gd = _god("官鬼")
        sz = _god("子孙")
        if gd["present"] and gd["moving"] and gd["score"] >= 0:
            add_signal("凶", "官鬼旺动", "官鬼为病源，旺相发动，病势较重，须及时就医。", -0.8)
            verdict_score -= 0.8
        if sz["present"] and (sz["moving"] or sz["score"] >= 1.2):
            add_signal("吉", "子孙得力", "子孙为医药、解忧之神，旺相发动，医得力、康复有望。", 0.8)
            verdict_score += 0.8
    if cat == "study" and target_lq == "父母":
        gd = _god("官鬼")
        if gd["present"] and (gd["moving"] or gd["score"] >= 1.2):
            add_signal("吉", "官星有力", "官鬼为功名，旺相有气，功名有望。", 0.5)
            verdict_score += 0.5
    if cat == "love" and target_lq is None:
        add_signal("中", "世应定感情", "世爻代表自己，应爻代表对方：世应相生相合则情投意合，相冲相克则易生隔阂。", 0.0)

    # ---------------- 结论 ----------------
    level = _verdict_from_score(verdict_score)
    verdict_text = T.LIUYAO_VERDICT_TEXT[cat][level]
    advice_bucket = "吉" if level in ("大吉", "吉") else ("平" if level == "中平" else "凶")
    advice = list(T.LIUYAO_ADVICE[advice_bucket])
    if cat == "love" and target_lq:
        if gender == "male":
            advice.append("男测感情：妻财为用神，财爻旺相主缘分佳；同时留意应爻（对方）是否生合世爻。")
        else:
            advice.append("女测感情：官鬼为用神，官爻旺相主夫缘佳；同时留意应爻（对方）是否生合世爻。")

    # ---------------- 应期提示 ----------------
    yingqi = []
    yong_zhi = yong["zhi"]
    if yong["eval"]["is_kong"]:
        chong_kong = []
        for k in ti["xunkong"]:
            for pair in C.BRANCH_LIUCHONG:
                if k in pair:
                    chong_kong.append(next(iter(pair - {k})))
        yingqi.append("用神逢旬空（%s空），待出空（%s值日/月）或冲空（%s日/月）之时应事。" % (
            ti["xunkong_text"], yong_zhi, "、".join(chong_kong)))
    if "月破" in yong["eval"]["tags"]:
        he = [next(iter(pair - {yong_zhi})) for pair in C.BRANCH_LIUHE if yong_zhi in pair]
        yingqi.append("用神月破，待填实（%s月/日）或合破（%s日）之时方能应事。" % (yong_zhi, "、".join(he)))
    if yong.get("is_fushen"):
        fly_zhi = yong["fly"]["zhi"]
        chong_fly = [next(iter(pair - {fly_zhi})) for pair in C.BRANCH_LIUCHONG if fly_zhi in pair]
        yingqi.append("用神伏藏，待冲去飞神（%s日/月）或伏神%s值日之时应事。" % ("、".join(chong_fly), yong_zhi))
    if "日合" in yong["eval"]["tags"] or "月合" in yong["eval"]["tags"]:
        he = [next(iter(pair - {yong_zhi})) for pair in C.BRANCH_LIUHE if yong_zhi in pair]
        yingqi.append("用神逢合，主成事稍缓或需人牵线，待冲开（%s日）或合期到来之时应事。" % "、".join(he))
    if yong["eval"]["state"] in ("旺", "相"):
        yingqi.append("用神得月令（%s），近事应期较快：以日计，多用神值日或逢生扶之日。" % yong["eval"]["state"])
    else:
        yingqi.append("用神失令，应期偏缓：近事以日计，远事以月计，可留意用神值日、得生扶之期。")
    if not yingqi:
        yingqi.append("以用神值日或得月日生扶之时为应期；近事以日计，远事以月计。")

    # ---------------- 组装返回 ----------------
    def _line_view(ln, hex_meta, with_liushen=True, is_bian=False):
        ev = eval_line(ln["zhi"], ln["element"], ln["moving"] if not is_bian else False, ti)
        return {
            "pos": ln["pos"], "yinyang": ln["yinyang"], "moving": ln.get("moving", False),
            "liushen": ln.get("liushen") if with_liushen else None,
            "liuqin": ln["liuqin"], "gan": ln["gan"], "zhi": ln["zhi"], "element": ln["element"],
            "shiying": ln.get("shiying", "") if not is_bian else "",
            "fushen": ln.get("fushen", []) if not is_bian else [],
            "change": ln.get("change") if not is_bian else None,
            "is_kong": ln["zhi"] in ti["xunkong"],
            "eval": ev if not is_bian else None,
        }

    ben_lines = [_line_view(ln, meta) for ln in hlines]
    bian_lines = None
    if hexa["bian_meta"] is not None:
        bian_bits = hexa["bian_bits"]
        bian_lines = []
        for ln in hexa["lines"]:
            # 变卦每一爻都按变卦自身的上下卦重新纳甲，六亲仍以本卦宫五行为准
            bl = _raw_line(ln["pos"] - 1, bian_bits, palace_el)
            if ln["change"]:
                bian_lines.append({
                    "pos": ln["pos"], "moving": True, "yinyang": bl["yinyang"],
                    "liuqin": bl["liuqin"], "gan": bl["gan"],
                    "zhi": bl["zhi"], "element": bl["element"],
                    "relations": ln["change"]["relations"], "is_kong": bl["zhi"] in ti["xunkong"],
                })
            else:
                bian_lines.append({
                    "pos": ln["pos"], "moving": False, "yinyang": bl["yinyang"],
                    "liuqin": bl["liuqin"], "gan": bl["gan"], "zhi": bl["zhi"],
                    "element": bl["element"], "relations": [],
                    "is_kong": bl["zhi"] in ti["xunkong"],
                })

    yong_view = {
        "liuqin": target_lq or "世爻",
        "actual_liuqin": yong["liuqin"],
        "element": yong["element"],
        "reason": yong_reason,
        "positions": [yong["pos"]],
        "all_positions": [c["pos"] for c in candidates],
        "zhi": yong["zhi"], "gan": yong["gan"],
        "is_fushen": yong.get("is_fushen", False),
        "is_shi": yong_is_shi,
        "shiying": yong["shiying"],
        "state": yong["eval"]["state"], "strength": yong["eval"]["label"],
        "score": yong["eval"]["score"], "tags": yong["eval"]["tags"], "notes": yong["eval"]["notes"],
    }

    return {
        "question": (question or "").strip(),
        "category": cat,
        "category_label": T.CATEGORY_INFO[cat]["label"],
        "gender": gender,
        "gender_label": {"male": "男", "female": "女"}.get(gender or "", ""),
        "time": ti,
        "ben": {
            "name": meta["name"], "upper": meta["upper"], "lower": meta["lower"],
            "upper_symbol": meta["upper_symbol"], "lower_symbol": meta["lower_symbol"],
            "upper_nature": meta["upper_nature"], "lower_nature": meta["lower_nature"],
            "guaci": meta["guaci"], "xiangyi": meta["xiangyi"],
            "palace": meta["palace"], "palace_label": meta["palace_label"],
            "palace_element": meta["palace_element"], "stage": meta["stage"],
            "shi": meta["shi"], "ying": meta["ying"],
            "is_liuhe": meta["is_liuhe"], "is_liuchong": meta["is_liuchong"],
            "lines": ben_lines,
            "missing_liuqin": hexa["missing_liuqin"],
        },
        "bian": None if bian_lines is None else {
            "name": hexa["bian_meta"]["name"],
            "upper": hexa["bian_meta"]["upper"], "lower": hexa["bian_meta"]["lower"],
            "upper_symbol": hexa["bian_meta"]["upper_symbol"],
            "lower_symbol": hexa["bian_meta"]["lower_symbol"],
            "palace_label": hexa["bian_meta"]["palace_label"],
            "stage": hexa["bian_meta"]["stage"],
            "is_liuhe": hexa["bian_meta"]["is_liuhe"],
            "is_liuchong": hexa["bian_meta"]["is_liuchong"],
            "guaci": hexa["bian_meta"]["guaci"],
            "xiangyi": hexa["bian_meta"]["xiangyi"],
            "lines": bian_lines,
        },
        "yongshen": yong_view,
        "yuanshen": yuanshen,
        "jishen": jishen,
        "choushen": choushen,
        "shi": dict(shi_line, eval=shi_ev, liushen=shi_line["liushen"]),
        "ying": dict(ying_line, eval=ying_ev, liushen=ying_line["liushen"]),
        "shiying_relations": shiying_relations,
        "signals": signals,
        "verdict": {
            "level": level,
            "score": round(verdict_score, 2),
            "text": verdict_text,
            "advice": advice,
            "bucket": advice_bucket,
        },
        "yingqi": yingqi,
        "liuyao_note": "断卦规则为传统纳甲筮法的简化实现，仅作文化娱乐参考。",
    }
