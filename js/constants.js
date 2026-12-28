/* ==========================================================================
   观象 · 基础常量与关系（与 app/core/constants.py 一一对应）
   ========================================================================== */
(function (GX) {
  'use strict';

  // --------------------------------------------------------------------------
  // 数值工具：与 Python 的 round() / sum() / "%.0f" 行为对齐
  // --------------------------------------------------------------------------
  const F64 = new DataView(new ArrayBuffer(8));
  /** 等价于 Python round(x, nd)：按二进制精确值做十进制舍入，恰好 .5 时向偶数舍入 */
  function pyRound(x, nd) {
    if (!isFinite(x) || x === 0) return x;
    const neg = x < 0;
    const ax = Math.abs(x);
    F64.setFloat64(0, ax);
    const hi = F64.getUint32(0), lo = F64.getUint32(4);
    const exp = (hi >>> 20) & 0x7ff;
    let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let e;
    if (exp === 0) { e = -1074; } else { m |= (1n << 52n); e = exp - 1075; }
    let num = m * (10n ** BigInt(nd));
    let den = 1n;
    if (e >= 0) num <<= BigInt(e); else den <<= BigInt(-e);
    let q = num / den;
    const rem = num % den;
    const twice = rem * 2n;
    if (twice > den || (twice === den && (q & 1n) === 1n)) q += 1n;
    const res = Number(q) / Math.pow(10, nd);
    return neg ? -res : res;
  }
  /** 等价于 Python 3.12+ 的 sum()：浮点补偿求和（Neumaier） */
  function pySum(arr) {
    let sum = 0.0, c = 0.0;
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      const t = sum + x;
      if (Math.abs(sum) >= Math.abs(x)) c += (sum - t) + x;
      else c += (x - t) + sum;
      sum = t;
      if (!isFinite(sum)) return sum;
    }
    return sum + c;
  }
  /** 等价于 Python "%.0f"：按精确值舍入，恰好 .5 时向偶数舍入 */
  function fmtFixed0(x) {
    const fl = Math.floor(x);
    const frac = x - fl;
    if (frac > 0.5) return String(fl + 1);
    if (frac < 0.5) return String(fl);
    return String(fl % 2 === 0 ? fl : fl + 1);
  }
  GX.pyRound = pyRound;
  GX.pySum = pySum;
  GX.fmtFixed0 = fmtFixed0;

  const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const ELEMENTS = ['木', '火', '土', '金', '水'];

  const STEM_ELEMENT = {
    甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
    己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
  };
  const STEM_YINYANG = {};
  STEMS.forEach((s, i) => { STEM_YINYANG[s] = i % 2 === 0 ? '阳' : '阴'; });

  const BRANCH_ELEMENT = {
    子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
    午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
  };
  const BRANCH_YINYANG = {};
  BRANCHES.forEach((b, i) => { BRANCH_YINYANG[b] = i % 2 === 0 ? '阳' : '阴'; });
  const BRANCH_ANIMAL = {
    子: '鼠', 丑: '牛', 寅: '虎', 卯: '兔', 辰: '龙', 巳: '蛇',
    午: '马', 未: '羊', 申: '猴', 酉: '鸡', 戌: '狗', 亥: '猪',
  };

  // 地支藏干：(天干, 权重)，权重和为 1
  const HIDDEN_STEMS = {
    子: [['癸', 1.0]],
    丑: [['己', 0.6], ['癸', 0.3], ['辛', 0.1]],
    寅: [['甲', 0.6], ['丙', 0.3], ['戊', 0.1]],
    卯: [['乙', 1.0]],
    辰: [['戊', 0.6], ['乙', 0.3], ['癸', 0.1]],
    巳: [['丙', 0.6], ['庚', 0.3], ['戊', 0.1]],
    午: [['丁', 0.7], ['己', 0.3]],
    未: [['己', 0.6], ['丁', 0.3], ['乙', 0.1]],
    申: [['庚', 0.6], ['壬', 0.3], ['戊', 0.1]],
    酉: [['辛', 1.0]],
    戌: [['戊', 0.6], ['辛', 0.3], ['丁', 0.1]],
    亥: [['壬', 0.7], ['甲', 0.3]],
  };

  const ELEMENT_GENERATES = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  const ELEMENT_CONTROLS = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

  function generatedBy(el) {
    for (const k in ELEMENT_GENERATES) if (ELEMENT_GENERATES[k] === el) return k;
    throw new Error('unknown element: ' + el);
  }
  function controlledBy(el) {
    for (const k in ELEMENT_CONTROLS) if (ELEMENT_CONTROLS[k] === el) return k;
    throw new Error('unknown element: ' + el);
  }

  function tenGod(dayStem, otherStem) {
    const me = STEM_ELEMENT[dayStem];
    const other = STEM_ELEMENT[otherStem];
    const same = (STEMS.indexOf(dayStem) % 2) === (STEMS.indexOf(otherStem) % 2);
    if (other === me) return same ? '比肩' : '劫财';
    if (ELEMENT_GENERATES[me] === other) return same ? '食神' : '伤官';
    if (ELEMENT_CONTROLS[me] === other) return same ? '偏财' : '正财';
    if (ELEMENT_CONTROLS[other] === me) return same ? '七杀' : '正官';
    return same ? '偏印' : '正印';
  }

  const TEN_GOD_GROUPS = {
    比肩: '比劫', 劫财: '比劫',
    食神: '食伤', 伤官: '食伤',
    正财: '财星', 偏财: '财星',
    正官: '官杀', 七杀: '官杀',
    正印: '印星', 偏印: '印星',
  };

  const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

  // ---------------- 天干关系 ----------------
  const STEM_WUHE = {};
  [['甲', '己', '土'], ['乙', '庚', '金'], ['丙', '辛', '水'], ['丁', '壬', '木'], ['戊', '癸', '火']]
    .forEach((p) => { STEM_WUHE[pk(p[0], p[1])] = p[2]; });
  const STEM_CHONG = {};
  [['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']].forEach((p) => { STEM_CHONG[pk(p[0], p[1])] = true; });

  // ---------------- 地支关系 ----------------
  const BRANCH_LIUHE = {};
  [['子', '丑', '土'], ['寅', '亥', '木'], ['卯', '戌', '火'], ['辰', '酉', '金'], ['巳', '申', '水'], ['午', '未', '土']]
    .forEach((p) => { BRANCH_LIUHE[pk(p[0], p[1])] = p[2]; });
  const BRANCH_LIUCHONG = {};
  [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']]
    .forEach((p) => { BRANCH_LIUCHONG[pk(p[0], p[1])] = true; });
  const BRANCH_LIUHAI = {};
  [['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']]
    .forEach((p) => { BRANCH_LIUHAI[pk(p[0], p[1])] = true; });
  const SANHE = [
    ['申', '子', '辰', '水'], ['亥', '卯', '未', '木'],
    ['寅', '午', '戌', '火'], ['巳', '酉', '丑', '金'],
  ];
  const SANHUI = [
    ['寅', '卯', '辰', '木'], ['巳', '午', '未', '火'],
    ['申', '酉', '戌', '金'], ['亥', '子', '丑', '水'],
  ];
  const XING_TRIPLES = [['寅', '巳', '申'], ['丑', '戌', '未'], ['子', '卯']];
  const SELF_XING = { 辰: true, 午: true, 酉: true, 亥: true };

  function branchRelations(a, b) {
    const rels = [];
    const key = pk(a, b);
    if (a === b) {
      rels.push('比和');
      if (SELF_XING[a]) rels.push('自刑');
      return rels;
    }
    if (BRANCH_LIUHE[key]) rels.push('六合');
    for (const g of SANHE) {
      if (g.indexOf(a) >= 0 && g.indexOf(b) >= 0) { rels.push('三合'); break; }
    }
    if (BRANCH_LIUCHONG[key]) rels.push('六冲');
    if (BRANCH_LIUHAI[key]) rels.push('六害');
    for (const tri of XING_TRIPLES) {
      if (tri.indexOf(a) >= 0 && tri.indexOf(b) >= 0) { rels.push('相刑'); break; }
    }
    return rels;
  }

  function sanheGroup(branch) {
    for (const g of SANHE) if (g.indexOf(branch) >= 0) return g.slice(0, 3);
    return [];
  }

  function stemRelations(a, b) {
    const rels = [];
    const key = pk(a, b);
    if (a === b) return ['比和'];
    if (STEM_WUHE[key]) rels.push('五合');
    if (STEM_CHONG[key]) rels.push('相冲');
    const ea = STEM_ELEMENT[a], eb = STEM_ELEMENT[b];
    if (ELEMENT_GENERATES[ea] === eb || ELEMENT_GENERATES[eb] === ea) rels.push('相生');
    return rels;
  }

  const DISHI = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];

  const ELEMENT_ADVICE = {
    木: {
      color: '青、绿', direction: '东方', season: '春', numbers: '3、8',
      industries: '教育文化、出版传媒、医药健康、服装纺织、园林花木、公益慈善',
      trait: '仁厚、进取、有规划、向上生长',
    },
    火: {
      color: '红、紫、橙', direction: '南方', season: '夏', numbers: '2、7',
      industries: '能源电力、餐饮、电子科技、文化演艺、互联网、广告营销',
      trait: '热情、明朗、重礼节、表达力强',
    },
    土: {
      color: '黄、棕、咖', direction: '中央、西南、东北', season: '长夏', numbers: '5、10',
      industries: '房地产、建筑工程、农业、仓储物流、顾问咨询、陶瓷玉石',
      trait: '诚信、稳重、包容、踏实可靠',
    },
    金: {
      color: '白、金、银', direction: '西方', season: '秋', numbers: '4、9',
      industries: '金融投资、机械制造、法律司法、汽车、珠宝五金、精密硬件',
      trait: '果断、讲义气、重原则、执行力强',
    },
    水: {
      color: '黑、蓝、灰', direction: '北方', season: '冬', numbers: '1、6',
      industries: '贸易物流、旅游航运、水产饮品、传媒咨询、策划、信息技术',
      trait: '聪慧、灵活、善变通、洞察力强',
    },
  };

  function seasonState(element, monthBranch) {
    const monthEl = BRANCH_ELEMENT[monthBranch];
    if (element === monthEl) return '旺';
    if (ELEMENT_GENERATES[monthEl] === element) return '相';
    if (ELEMENT_GENERATES[element] === monthEl) return '休';
    if (ELEMENT_CONTROLS[element] === monthEl) return '囚';
    return '死';
  }

  const STATE_SCORE = { 旺: 2.0, 相: 1.0, 休: 0.0, 囚: -1.0, 死: -2.0 };

  const TAOHUA = {
    申: '酉', 子: '酉', 辰: '酉',
    寅: '卯', 午: '卯', 戌: '卯',
    巳: '午', 酉: '午', 丑: '午',
    亥: '子', 卯: '子', 未: '子',
  };
  const ELEMENT_DIRECTION = { 木: '东方', 火: '南方', 土: '中央/西南', 金: '西方', 水: '北方' };

  GX.C = {
    STEMS, BRANCHES, ELEMENTS, STEM_ELEMENT, STEM_YINYANG, BRANCH_ELEMENT, BRANCH_YINYANG,
    BRANCH_ANIMAL, HIDDEN_STEMS, ELEMENT_GENERATES, ELEMENT_CONTROLS,
    generatedBy, controlledBy, tenGod, TEN_GOD_GROUPS,
    STEM_WUHE, STEM_CHONG, BRANCH_LIUHE, BRANCH_LIUCHONG, BRANCH_LIUHAI, SANHE, SANHUI,
    XING_TRIPLES, SELF_XING, branchRelations, sanheGroup, stemRelations, DISHI,
    ELEMENT_ADVICE, seasonState, STATE_SCORE, TAOHUA, ELEMENT_DIRECTION, pk,
  };
})(globalThis.GX = globalThis.GX || {});
