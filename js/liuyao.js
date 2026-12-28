/* ==========================================================================
   观象 · 六爻（纳甲筮法）排盘与规则断卦引擎（与 app/core/liuyao.py 一一对应）
   流程：起卦（铜钱/时间/报数/手动）→ 装卦（纳甲、六亲、六神、世应、伏神、变爻）
        → 断卦（取用神、看旺衰、原神忌神、动爻、世应、旬空月破、卦体）→ 吉凶与应期
   ========================================================================== */
(function (GX) {
  'use strict';

  const C = GX.C, T = GX.TEXTS, Astro = GX.Astro;
  const BRANCHES = C.BRANCHES;

  // ==========================================================================
  // 八卦与纳甲
  // ==========================================================================
  const TRIGRAMS = {
    乾: { lines: [1, 1, 1], symbol: '☰', nature: '天', element: '金',
      inner: [['甲', '子'], ['甲', '寅'], ['甲', '辰']],
      outer: [['壬', '午'], ['壬', '申'], ['壬', '戌']] },
    兑: { lines: [1, 1, 0], symbol: '☱', nature: '泽', element: '金',
      inner: [['丁', '巳'], ['丁', '卯'], ['丁', '丑']],
      outer: [['丁', '亥'], ['丁', '酉'], ['丁', '未']] },
    离: { lines: [1, 0, 1], symbol: '☲', nature: '火', element: '火',
      inner: [['己', '卯'], ['己', '丑'], ['己', '亥']],
      outer: [['己', '酉'], ['己', '未'], ['己', '巳']] },
    震: { lines: [1, 0, 0], symbol: '☳', nature: '雷', element: '木',
      inner: [['庚', '子'], ['庚', '寅'], ['庚', '辰']],
      outer: [['庚', '午'], ['庚', '申'], ['庚', '戌']] },
    巽: { lines: [0, 1, 1], symbol: '☴', nature: '风', element: '木',
      inner: [['辛', '丑'], ['辛', '亥'], ['辛', '酉']],
      outer: [['辛', '未'], ['辛', '巳'], ['辛', '卯']] },
    坎: { lines: [0, 1, 0], symbol: '☵', nature: '水', element: '水',
      inner: [['戊', '寅'], ['戊', '辰'], ['戊', '午']],
      outer: [['戊', '申'], ['戊', '戌'], ['戊', '子']] },
    艮: { lines: [0, 0, 1], symbol: '☶', nature: '山', element: '土',
      inner: [['丙', '辰'], ['丙', '午'], ['丙', '申']],
      outer: [['丙', '戌'], ['丙', '子'], ['丙', '寅']] },
    坤: { lines: [0, 0, 0], symbol: '☷', nature: '地', element: '土',
      inner: [['乙', '未'], ['乙', '巳'], ['乙', '卯']],
      outer: [['癸', '丑'], ['癸', '亥'], ['癸', '酉']] },
  };
  const LINES_TO_TRIGRAM = {};
  Object.keys(TRIGRAMS).forEach((n) => { LINES_TO_TRIGRAM[TRIGRAMS[n].lines.join('')] = n; });
  const XIAN_TIAN_NUM = { 1: '乾', 2: '兑', 3: '离', 4: '震', 5: '巽', 6: '坎', 7: '艮', 8: '坤' };

  // 六十四卦：(上卦, 下卦) → {name, guaci, xiangyi}（数据来自 data.js，由 Python 引擎生成）
  const KING_WEN = {};
  GX.KING_WEN.forEach((row) => { KING_WEN[row[0] + '|' + row[1]] = { name: row[2], guaci: row[3], xiangyi: row[4] }; });

  const LIUHE_HEX = {};
  ['天地否', '地天泰', '泽水困', '水泽节', '山火贲', '火山旅', '地雷复', '雷地豫'].forEach((n) => { LIUHE_HEX[n] = true; });
  const LIUCHONG_HEX = {};
  ['乾为天', '兑为泽', '离为火', '震为雷', '巽为风', '坎为水', '艮为山', '坤为地',
    '天雷无妄', '雷天大壮'].forEach((n) => { LIUCHONG_HEX[n] = true; });

  const LIUSHEN = ['青龙', '朱雀', '勾陈', '腾蛇', '白虎', '玄武'];
  const LIUSHEN_START = { 甲: 0, 乙: 0, 丙: 1, 丁: 1, 戊: 2, 己: 3, 庚: 4, 辛: 4, 壬: 5, 癸: 5 };
  const LIUQIN_LIST = ['父母', '兄弟', '子孙', '妻财', '官鬼'];

  const LINE_NAMES = { 6: '老阴', 7: '少阳', 8: '少阴', 9: '老阳' };
  const JINSHEN_PAIRS = {};
  [['亥', '子'], ['寅', '卯'], ['巳', '午'], ['申', '酉'],
    ['丑', '辰'], ['辰', '未'], ['未', '戌'], ['戌', '丑']].forEach((p) => { JINSHEN_PAIRS[p[0] + p[1]] = true; });
  const MUKU = { 木: '未', 火: '戌', 金: '丑', 水: '辰', 土: '辰' };

  const LIUCHONG_PAIRS = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];
  const LIUHE_PAIRS = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']];
  function chongOf(b) {
    for (const p of LIUCHONG_PAIRS) { if (p[0] === b) return p[1]; if (p[1] === b) return p[0]; }
    return null;
  }
  function heOf(b) {
    for (const p of LIUHE_PAIRS) { if (p[0] === b) return p[1]; if (p[1] === b) return p[0]; }
    return null;
  }

  // ==========================================================================
  // 八宫与世应
  // ==========================================================================
  function flip(bits, idx) {
    const b = bits.slice();
    b[idx] = 1 - b[idx];
    return b;
  }

  const PALACES = (function () {
    const palaces = {};
    const stageNames = ['一世', '二世', '三世', '四世', '五世'];
    Object.keys(TRIGRAMS).forEach((name) => {
      const t = TRIGRAMS[name];
      const pure = t.lines.concat(t.lines); // 下卦三位 + 上卦三位
      const entries = [['本宫', pure, 6]];
      let cur = pure;
      for (let i = 0; i < 5; i++) {
        cur = flip(cur, i);
        entries.push([stageNames[i], cur, i + 1]);
      }
      const you = flip(cur, 3);
      entries.push(['游魂', you, 4]);
      const gui = flip(flip(flip(you, 0), 1), 2);
      entries.push(['归魂', gui, 3]);
      entries.forEach((e) => {
        const stage = e[0], bits = e[1], shi = e[2];
        palaces[bits.join('')] = {
          palace: name, element: t.element, stage: stage,
          shi: shi, ying: ((shi + 2) % 6) + 1,
        };
      });
    });
    return palaces;
  })();

  // ==========================================================================
  // 起卦
  // ==========================================================================
  /** 三枚铜钱摇六次（自下而上）。背=阳面，字=阴面：一背少阳、两背少阴、三背老阳、三字老阴。 */
  function castCoins(rng) {
    rng = rng || Math.random;
    const out = [];
    for (let k = 0; k < 6; k++) {
      const coins = [rng() < 0.5 ? 0 : 1, rng() < 0.5 ? 0 : 1, rng() < 0.5 ? 0 : 1];
      let backs = 0;
      for (const c of coins) backs += c;
      const value = { 0: 6, 1: 7, 2: 8, 3: 9 }[backs];
      out.push({
        value: value,
        coins: coins.map((c) => (c ? '背' : '字')),
        name: LINE_NAMES[value],
        moving: value === 6 || value === 9,
      });
    }
    return out;
  }

  /** 由上下卦生成六爻数值（moving_pos 为 1-6）。 */
  function linesFromTrigrams(lowerName, upperName, movingPos) {
    const bits = TRIGRAMS[lowerName].lines.concat(TRIGRAMS[upperName].lines);
    const vals = [];
    bits.forEach((b, i) => {
      const pos = i + 1;
      if (movingPos === pos) vals.push(b ? 9 : 6);
      else vals.push(b ? 7 : 8);
    });
    return vals;
  }

  /** 梅花易数时间起卦：年支数 + 农历月 + 农历日 取上卦，加时辰数取下卦，总数取动爻。dt: {y, mo, d, h, mi, s} */
  function castTime(dt) {
    const lunar = Astro.solarToLunar(dt.y, dt.mo, dt.d);
    const timeZhi = BRANCHES[Astro.timeZhiIndex(dt.h, dt.mi)];
    const yearZhi = lunar.yearZhi;
    const yearNum = BRANCHES.indexOf(yearZhi) + 1;
    const monthNum = Math.abs(lunar.lunarMonth);
    const dayNum = lunar.lunarDay;
    const hourNum = BRANCHES.indexOf(timeZhi) + 1;
    const total = yearNum + monthNum + dayNum + hourNum;
    const upperNum = (yearNum + monthNum + dayNum) % 8 || 8;
    const lowerNum = total % 8 || 8;
    const moving = total % 6 || 6;
    const vals = linesFromTrigrams(XIAN_TIAN_NUM[lowerNum], XIAN_TIAN_NUM[upperNum], moving);
    return {
      lines: vals,
      detail: '年支' + yearZhi + '(' + yearNum + ') + 农历' + monthNum + '月(' + monthNum + ') + ' + dayNum + '日(' + dayNum + ') → 上卦' +
        XIAN_TIAN_NUM[upperNum] + '(' + upperNum + ')；再加' + timeZhi + '时(' + hourNum + ') → 下卦' +
        XIAN_TIAN_NUM[lowerNum] + '(' + lowerNum + ')；总数' + total + ' ÷ 6 余 ' + moving + ' → 动爻第' + moving + '爻',
    };
  }

  /** 报数起卦：数一取上卦，数二取下卦，数三取动爻。 */
  function castNumbers(n1, n2, n3) {
    if (!(Number.isInteger(n1) && Number.isInteger(n2) && Number.isInteger(n3)) || n1 <= 0 || n2 <= 0 || n3 <= 0) {
      throw new Error('报数须为正整数');
    }
    const upperNum = n1 % 8 || 8;
    const lowerNum = n2 % 8 || 8;
    const moving = n3 % 6 || 6;
    const vals = linesFromTrigrams(XIAN_TIAN_NUM[lowerNum], XIAN_TIAN_NUM[upperNum], moving);
    return {
      lines: vals,
      detail: '数一 ' + n1 + ' → 上卦' + XIAN_TIAN_NUM[upperNum] + '(' + upperNum + ')；数二 ' + n2 + ' → 下卦' +
        XIAN_TIAN_NUM[lowerNum] + '(' + lowerNum + ')；数三 ' + n3 + ' ÷ 6 余 ' + moving + ' → 动爻第' + moving + '爻',
    };
  }

  function castManual(values) {
    const vals = [];
    for (const v of values) {
      const iv = parseInt(v, 10);
      if (iv !== 6 && iv !== 7 && iv !== 8 && iv !== 9) {
        throw new Error('每一爻只能是 6(老阴)、7(少阳)、8(少阴)、9(老阳)');
      }
      vals.push(iv);
    }
    if (vals.length !== 6) throw new Error('需要恰好六爻');
    return { lines: vals, detail: '手动装卦' };
  }

  // ==========================================================================
  // 时间信息（月建、日辰、旬空、六神起点）
  // ==========================================================================
  function getTimeInfo(dt) {
    const ch = Astro.chartOfSolar(dt.y, dt.mo, dt.d, dt.h, dt.mi, dt.s || 0, 'male');
    const lunar = ch.lunar;
    const p = ch.pillars;
    const dayGz = p[2].gz;
    const xunkongText = p[2].xunkong;
    const P = Astro.pad2;
    return {
      datetime: dt.y + '-' + P(dt.mo) + '-' + P(dt.d) + ' ' + P(dt.h) + ':' + P(dt.mi),
      lunar: lunar.yearGZ + '年 ' + lunar.monthCN + '月' + lunar.dayCN + ' ' + ch.timeZhi + '时',
      pillars: { year: p[0].gz, month: p[1].gz, day: p[2].gz, time: p[3].gz },
      month_zhi: p[1].zhi,
      month_element: C.BRANCH_ELEMENT[p[1].zhi],
      day_ganzhi: dayGz,
      day_gan: dayGz[0],
      day_zhi: dayGz[1],
      day_element: C.BRANCH_ELEMENT[dayGz[1]],
      xunkong: [xunkongText[0], xunkongText[1]],
      xunkong_text: xunkongText,
      liushen_start: LIUSHEN_START[dayGz[0]],
    };
  }

  // ==========================================================================
  // 装卦
  // ==========================================================================
  function liuqin(palaceEl, el) {
    if (el === palaceEl) return '兄弟';
    if (C.ELEMENT_GENERATES[palaceEl] === el) return '子孙';
    if (C.ELEMENT_GENERATES[el] === palaceEl) return '父母';
    if (C.ELEMENT_CONTROLS[palaceEl] === el) return '妻财';
    return '官鬼';
  }

  function liuqinElements(palaceEl) {
    return {
      兄弟: palaceEl,
      子孙: C.ELEMENT_GENERATES[palaceEl],
      妻财: C.ELEMENT_CONTROLS[palaceEl],
      官鬼: C.controlledBy(palaceEl),
      父母: C.generatedBy(palaceEl),
    };
  }

  function najia(trigram, isUpper, posInTri) {
    const t = TRIGRAMS[trigram];
    return (isUpper ? t.outer : t.inner)[posInTri];
  }

  function hexMeta(bits) {
    const lower = LINES_TO_TRIGRAM[bits.slice(0, 3).join('')];
    const upper = LINES_TO_TRIGRAM[bits.slice(3, 6).join('')];
    const kw = KING_WEN[upper + '|' + lower];
    const pal = PALACES[bits.join('')];
    return {
      bits: bits.slice(), lower: lower, upper: upper, name: kw.name,
      guaci: kw.guaci, xiangyi: kw.xiangyi,
      upper_symbol: TRIGRAMS[upper].symbol, lower_symbol: TRIGRAMS[lower].symbol,
      upper_nature: TRIGRAMS[upper].nature, lower_nature: TRIGRAMS[lower].nature,
      palace: pal.palace, palace_label: pal.palace + '宫',
      palace_element: pal.element, stage: pal.stage,
      shi: pal.shi, ying: pal.ying,
      is_liuhe: !!LIUHE_HEX[kw.name], is_liuchong: !!LIUCHONG_HEX[kw.name],
    };
  }

  /** 按爻位 i(0-5) 取纳甲干支与六亲。 */
  function rawLine(i, bits, palaceEl) {
    const lower = LINES_TO_TRIGRAM[bits.slice(0, 3).join('')];
    const upper = LINES_TO_TRIGRAM[bits.slice(3, 6).join('')];
    const isUpper = i >= 3;
    const tri = isUpper ? upper : lower;
    const nb = najia(tri, isUpper, isUpper ? i - 3 : i);
    const stem = nb[0], branch = nb[1];
    const el = C.BRANCH_ELEMENT[branch];
    return {
      pos: i + 1,
      yinyang: bits[i] ? '阳' : '阴',
      liuqin: liuqin(palaceEl, el),
      gan: stem, zhi: branch, element: el,
    };
  }

  /** 动爻与变爻的关系（回头生克、进退神、回头合、化墓）。 */
  function changeRelation(benLine, bianLine) {
    const bEl = benLine.element, hEl = bianLine.element;
    const bz = benLine.zhi, hz = bianLine.zhi;
    const rels = [];
    if (C.ELEMENT_GENERATES[hEl] === bEl) rels.push('回头生');
    if (C.ELEMENT_CONTROLS[hEl] === bEl) rels.push('回头克');
    if (JINSHEN_PAIRS[bz + hz]) rels.push('化进神');
    if (JINSHEN_PAIRS[hz + bz]) rels.push('化退神');
    if (C.branchRelations(bz, hz).indexOf('六合') >= 0) rels.push('回头合');
    if (MUKU[bEl] === hz) rels.push('化墓');
    return { relations: rels };
  }

  /** 由六爻数值（6/7/8/9，自下而上）装出完整卦象。 */
  function buildHexagram(lines) {
    if (lines.length !== 6) throw new Error('需要恰好六爻');
    for (const v of lines) {
      if ([6, 7, 8, 9].indexOf(parseInt(v, 10)) < 0) throw new Error('爻值只能是 6/7/8/9');
    }
    const vals = lines.map((v) => parseInt(v, 10));
    const bits = vals.map((v) => ((v === 7 || v === 9) ? 1 : 0));
    const moving = vals.map((v) => v === 6 || v === 9);
    const meta = hexMeta(bits);
    const palaceEl = meta.palace_element;

    // -------- 变卦 --------
    const changedBits = bits.map((b, i) => (moving[i] ? 1 - b : b));
    const hasChange = moving.some((m) => m);
    const bianMeta = hasChange ? hexMeta(changedBits) : null;

    // -------- 伏神：本宫纯卦中缺失的六亲 --------
    const present = {};
    for (let i = 0; i < 6; i++) present[rawLine(i, bits, palaceEl).liuqin] = true;
    const missing = LIUQIN_LIST.filter((q) => !present[q]);
    const pureBits = TRIGRAMS[meta.palace].lines.concat(TRIGRAMS[meta.palace].lines);
    const fushenMap = {};
    for (const q of missing) {
      for (let i = 0; i < 6; i++) {
        const pl = rawLine(i, pureBits, palaceEl);
        if (pl.liuqin === q) {
          if (!fushenMap[i]) fushenMap[i] = [];
          fushenMap[i].push({ liuqin: pl.liuqin, gan: pl.gan, zhi: pl.zhi, element: pl.element, pos: i + 1 });
        }
      }
    }

    // -------- 组装六爻 --------
    const outLines = [];
    for (let i = 0; i < 6; i++) {
      const raw = rawLine(i, bits, palaceEl);
      const item = {
        pos: i + 1,
        yinyang: raw.yinyang,
        moving: moving[i],
        liushen: null,
        liuqin: raw.liuqin,
        gan: raw.gan,
        zhi: raw.zhi,
        element: raw.element,
        shiying: meta.shi === i + 1 ? '世' : (meta.ying === i + 1 ? '应' : ''),
        fushen: fushenMap[i] || [],
        change: null,
      };
      if (moving[i] && bianMeta !== null) {
        const bl = rawLine(i, changedBits, palaceEl);
        const rel = changeRelation(raw, bl);
        item.change = {
          liuqin: bl.liuqin, gan: bl.gan, zhi: bl.zhi,
          element: bl.element, relations: rel.relations,
        };
      }
      outLines.push(item);
    }

    return {
      meta: meta, lines: outLines, bian_meta: bianMeta,
      bian_bits: hasChange ? changedBits : null,
      missing_liuqin: missing,
    };
  }

  /** 把六神、旬空等时间相关信息挂到卦上（原地修改）。 */
  function attachTime(hexa, ti) {
    for (const ln of hexa.lines) {
      ln.liushen = LIUSHEN[(ti.liushen_start + ln.pos - 1) % 6];
      ln.is_kong = ti.xunkong.indexOf(ln.zhi) >= 0;
      if (ln.change) ln.change.is_kong = ti.xunkong.indexOf(ln.change.zhi) >= 0;
    }
  }

  // ==========================================================================
  // 断卦：爻的旺衰评估
  // ==========================================================================
  function dayRelation(dayEl, el) {
    if (dayEl === el) return ['日扶', 0.5];
    if (C.ELEMENT_GENERATES[dayEl] === el) return ['日生', 1.5];
    if (C.ELEMENT_GENERATES[el] === dayEl) return ['泄气', -0.3];
    if (C.ELEMENT_CONTROLS[dayEl] === el) return ['日克', -1.5];
    return ['克日', -0.5];
  }

  function strengthLabel(score) {
    if (score >= 2.5) return '旺';
    if (score >= 0.8) return '偏旺';
    if (score > -0.8) return '中和';
    if (score > -2.2) return '偏弱';
    return '衰弱';
  }

  /** 按 月建、日辰、冲合、旬空、动静 评估一爻的力量。 */
  function evalLine(zhi, el, moving, ti) {
    const state = C.seasonState(el, ti.month_zhi);
    let score = C.STATE_SCORE[state];
    const tags = ['月建' + state];
    const notes = [];

    const mrels = C.branchRelations(zhi, ti.month_zhi);
    if (mrels.indexOf('六冲') >= 0) {
      score -= 2.0;
      tags.push('月破');
      notes.push('被月建所冲，为月破，力量大减');
    }
    if (mrels.indexOf('六合') >= 0) {
      score += 0.5;
      tags.push('月合');
    }

    const dr = dayRelation(ti.day_element, el);
    score += dr[1];
    tags.push(dr[0]);

    const drels = C.branchRelations(zhi, ti.day_zhi);
    if (drels.indexOf('六合') >= 0) {
      score += 1.0;
      tags.push('日合');
    }
    if (drels.indexOf('六冲') >= 0) {
      if (moving) {
        score -= 0.5;
        tags.push('日冲');
      } else {
        score -= 1.5;
        tags.push('日破');
        notes.push('静爻被日辰所冲，为日破，根基受损');
      }
    }
    if (drels.indexOf('相刑') >= 0 || drels.indexOf('自刑') >= 0) {
      score -= 0.3;
      tags.push('日刑');
    }

    const isKong = ti.xunkong.indexOf(zhi) >= 0;
    if (isKong) {
      if (moving || state === '旺' || state === '相') {
        score -= 0.3;
        tags.push('旬空(不空)');
        notes.push('虽逢旬空，但旺相或发动，不作真空论，出空之时即可应事');
      } else {
        score -= 1.5;
        tags.push('旬空(真空)');
        notes.push('休囚静爻又逢旬空，为真空无力');
      }
    }

    if (moving) {
      score += 1.0;
      tags.push('发动');
    }

    score = GX.pyRound(score, 2);
    return {
      score: score, state: state, label: strengthLabel(score),
      tags: tags, notes: notes, is_kong: isKong,
    };
  }

  // ==========================================================================
  // 断卦主流程
  // ==========================================================================
  /** 返回 [用神六亲 or null 表示取世爻, 取用说明]。 */
  function chooseYongshen(category, gender) {
    if (category === 'wealth') return ['妻财', '求财以「妻财」为用神'];
    if (category === 'career') return ['官鬼', '事业功名以「官鬼」为用神'];
    if (category === 'study') return ['父母', '学业文书以「父母」为用神，兼看官鬼'];
    if (category === 'lost') return ['妻财', '失物以「妻财」为用神'];
    if (category === 'love') {
      if (gender === 'male') return ['妻财', '男测感情以「妻财」为用神（应爻代表对方）'];
      if (gender === 'female') return ['官鬼', '女测感情以「官鬼」为用神（应爻代表对方）'];
      return [null, '未指定性别，感情以世应关系为主：世为自己，应为对方'];
    }
    if (category === 'health') return [null, '健康以「世爻」为用神，兼看子孙（医药）与官鬼（病源）'];
    if (category === 'travel') return [null, '出行以「世爻」为自己，兼看应爻与父母（舟车、文书）'];
    return [null, '综合占问以「世爻」为用神'];
  }

  function verdictFromScore(score) {
    if (score >= 4.0) return '大吉';
    if (score >= 1.5) return '吉';
    if (score > -1.5) return '中平';
    if (score > -4.0) return '凶';
    return '大凶';
  }

  /** 完整断卦。lines 为六爻数值（6/7/8/9，自下而上）。dt: {y, mo, d, h, mi, s} */
  function analyze(lines, dt, category, gender, question) {
    category = category || 'general';
    gender = gender || null;
    question = question || '';
    const ti = getTimeInfo(dt);
    const hexa = buildHexagram(lines);
    attachTime(hexa, ti);
    const meta = hexa.meta;
    const hlines = hexa.lines;
    const palaceEl = meta.palace_element;
    const lqEl = liuqinElements(palaceEl);
    const elLq = {};
    Object.keys(lqEl).forEach((k) => { elLq[lqEl[k]] = k; });
    const cat = T.CATEGORY_INFO[category] ? category : 'general';

    const signals = [];
    function addSignal(kind, title, text, impact) {
      signals.push({ type: kind, title: title, text: text, impact: GX.pyRound(impact, 2) });
    }

    // ---------------- 用神 ----------------
    const ys = chooseYongshen(cat, gender);
    const targetLq = ys[0], yongReason = ys[1];
    const shiLine = hlines[meta.shi - 1];
    const yingLine = hlines[meta.ying - 1];

    const yongEl = targetLq ? lqEl[targetLq] : shiLine.element;
    let candidates = [];
    if (targetLq) {
      for (const ln of hlines) {
        if (ln.liuqin === targetLq) {
          const ev = evalLine(ln.zhi, ln.element, ln.moving, ti);
          candidates.push({
            pos: ln.pos, zhi: ln.zhi, gan: ln.gan,
            element: ln.element, liuqin: ln.liuqin,
            is_fushen: false, moving: ln.moving,
            shiying: ln.shiying, eval: ev,
          });
        }
      }
      if (!candidates.length) {
        // 用神不上卦 → 取伏神
        for (const ln of hlines) {
          for (const fz of ln.fushen) {
            if (fz.liuqin === targetLq) {
              const ev = evalLine(fz.zhi, fz.element, false, ti);
              const flyEv = evalLine(ln.zhi, ln.element, ln.moving, ti);
              candidates.push({
                pos: ln.pos, zhi: fz.zhi, gan: fz.gan,
                element: fz.element, liuqin: fz.liuqin,
                is_fushen: true, moving: false, shiying: ln.shiying,
                eval: ev, fly: {
                  pos: ln.pos, zhi: ln.zhi, liuqin: ln.liuqin, element: ln.element, eval: flyEv,
                },
              });
            }
          }
        }
      }
    } else {
      const ev = evalLine(shiLine.zhi, shiLine.element, shiLine.moving, ti);
      candidates.push({
        pos: shiLine.pos, zhi: shiLine.zhi, gan: shiLine.gan,
        element: shiLine.element, liuqin: shiLine.liuqin,
        is_fushen: false, moving: shiLine.moving, shiying: '世', eval: ev,
      });
    }

    if (!candidates.length) throw new Error('未能确定用神');

    function candRank(c) {
      let bonus = 0.0;
      if (c.shiying === '世') bonus += 0.2;
      if (c.moving) bonus += 0.2;
      return c.eval.score + bonus;
    }
    candidates.sort((a, b) => candRank(b) - candRank(a));
    const yong = candidates[0];
    const yongScore = yong.eval.score;
    const yongIsShi = !targetLq;
    let verdictScore = yongScore;

    // ---------------- 用神状态与特殊信号 ----------------
    if (targetLq) {
      if (yong.is_fushen) {
        addSignal('中', '用神伏藏', '用神「' + targetLq + '」不上卦，伏于第' + yong.pos + '爻' + yong.fly.liuqin + '之下；须待冲去飞神或伏神值时方得出头。', 0.0);
        const flyEl = yong.fly.element, fzEl = yong.element;
        if (C.ELEMENT_GENERATES[flyEl] === fzEl) {
          addSignal('吉', '飞神生伏神', '飞神「' + yong.fly.zhi + '」（' + flyEl + '）生伏神「' + yong.zhi + '」，伏神得助，事有转机。', 0.4);
          verdictScore += 0.4;
        } else if (C.ELEMENT_CONTROLS[flyEl] === fzEl) {
          addSignal('凶', '飞神克伏神', '飞神「' + yong.fly.zhi + '」（' + flyEl + '）克伏神「' + yong.zhi + '」，用神受制，出头不易。', -0.6);
          verdictScore -= 0.6;
        }
        if (yong.eval.score >= 0.8) {
          addSignal('中', '伏神有气', '伏神得月日生扶，力量尚可，逢冲飞、值日之时可应。', 0.2);
          verdictScore += 0.2;
        } else {
          addSignal('凶', '伏神无力', '伏神休囚衰弱，又受飞神压制，所求之事短期难成。', -0.8);
          verdictScore -= 0.8;
        }
      } else {
        if (yong.shiying === '世') {
          addSignal('吉', '用神持世', '用神临世爻，所求之物/事与己贴身，得之较易。', 0.5);
          verdictScore += 0.5;
        } else if (yong.shiying === '应') {
          addSignal('中', '用神临应', '用神临应爻，所求在对方或外部，需主动争取。', 0.0);
        }
        if (candidates.filter((c) => !c.is_fushen).length > 1) {
          addSignal('中', '用神两现', '卦中「' + targetLq + '」两现，取其中旺相有力的一爻（第' + yong.pos + '爻）为用。', 0.0);
        }
      }
    }

    // 用神月破 / 旬空 提示
    if (yong.eval.tags.indexOf('月破') >= 0) {
      addSignal('凶', '用神月破', '用神被月建所冲，为月破，当下力量涣散，事难速成。', -0.6);
      verdictScore -= 0.6;
    }
    if (yong.eval.is_kong && yong.eval.tags.indexOf('旬空(真空)') >= 0) {
      addSignal('凶', '用神真空', '用神休囚静爻又逢旬空，为真空，所求之事恐落空。', -0.6);
      verdictScore -= 0.6;
    } else if (yong.eval.is_kong) {
      addSignal('中', '用神旬空', '用神逢旬空但旺相/发动，不为真空，出空或冲空之时可成。', 0.0);
    }

    // ---------------- 原神 / 忌神 / 仇神 ----------------
    function god(lq) {
      const gx = hlines.filter((ln) => ln.liuqin === lq);
      if (!gx.length) {
        return {
          liuqin: lq, element: lqEl[lq], present: false, positions: [],
          score: null, label: '不现', moving: false,
        };
      }
      const evs = gx.map((ln) => [ln, evalLine(ln.zhi, ln.element, ln.moving, ti)]);
      let best = evs[0];
      for (const e of evs) if (e[1].score > best[1].score) best = e;
      return {
        liuqin: lq, element: lqEl[lq], present: true,
        positions: gx.map((ln) => ln.pos),
        score: best[1].score, label: best[1].label,
        moving: gx.some((ln) => ln.moving),
        zhi: best[0].zhi, tags: best[1].tags,
        moving_positions: gx.filter((ln) => ln.moving).map((ln) => ln.pos),
      };
    }

    const ysLq = elLq[C.generatedBy(yongEl)];
    const jsLq = elLq[C.controlledBy(yongEl)];
    const csLq = elLq[C.generatedBy(lqEl[jsLq])];
    const yuanshen = god(ysLq);
    const jishen = god(jsLq);
    const choushen = god(csLq);

    // 原神
    if (yuanshen.present) {
      const ysc = yuanshen.score;
      if (yuanshen.moving && ysc >= 0) {
        addSignal('吉', '原神发动', '原神「' + ysLq + '」发动且有力，生扶用神，助力明显。', 1.2);
        verdictScore += 1.2;
      } else if (ysc >= 1.5) {
        addSignal('吉', '原神旺相', '原神「' + ysLq + '」旺相，生扶用神有力，事有支撑。', 1.0);
        verdictScore += 1.0;
      } else if (ysc >= 0.5) {
        addSignal('吉', '原神有气', '原神「' + ysLq + '」尚有余气，能给予一定助力。', 0.4);
        verdictScore += 0.4;
      } else {
        addSignal('中', '原神衰弱', '原神「' + ysLq + '」休囚受制，生用之力不足。', -0.3);
        verdictScore -= 0.3;
      }
    } else {
      addSignal('中', '原神不现', '卦中不见原神「' + ysLq + '」，用神少人生扶，须靠自身旺相。', 0.0);
    }

    // 忌神
    if (jishen.present) {
      const jsc = jishen.score;
      if ((jishen.moving && jsc >= 0) || jsc >= 2.5) {
        addSignal('凶', '忌神旺动', '忌神「' + jsLq + '」旺相发动，克制用神，阻力较大。', -1.5);
        verdictScore -= 1.5;
      } else if (jsc >= 1.2) {
        addSignal('凶', '忌神有力', '忌神「' + jsLq + '」得月日生扶，虎视眈眈，需防阻碍。', -0.7);
        verdictScore -= 0.7;
      } else if (jsc <= -0.8) {
        addSignal('吉', '忌神受制', '忌神「' + jsLq + '」衰弱受制，为害有限。', 0.3);
        verdictScore += 0.3;
      } else {
        addSignal('中', '忌神静而平', '忌神「' + jsLq + '」安静平和，暂无大碍。', -0.2);
        verdictScore -= 0.2;
      }
    } else {
      addSignal('吉', '忌神不现', '卦中不见忌神「' + jsLq + '」，阻力较小。', 0.3);
      verdictScore += 0.3;
    }

    if (choushen.present && choushen.moving) {
      addSignal('凶', '仇神发动', '仇神「' + csLq + '」发动，克原神、生忌神，间接损用。', -0.5);
      verdictScore -= 0.5;
    }

    // ---------------- 动爻分析 ----------------
    const movingLines = hlines.filter((ln) => ln.moving);
    for (const ln of movingLines) {
      const el = ln.element;
      const chg = ln.change;
      const rels = chg ? chg.relations : [];
      let changeDesc = '';
      if (chg) {
        changeDesc = '，化' + chg.zhi + chg.element + (rels.length ? '（' + rels.join('、') + '）' : '');
        if (chg.is_kong) changeDesc += '（化空）';
      }
      // 动爻对用神的作用
      if (ln.liuqin === targetLq || (!targetLq && ln.pos === shiLine.pos)) {
        // 用神自身发动，已在用神旺衰中计入
      } else if (C.ELEMENT_GENERATES[el] === yongEl) {
        let power = 0.8;
        let textTail = '生扶用神，为助力';
        if (rels.indexOf('回头克') >= 0 || rels.indexOf('化退神') >= 0 || (chg && chg.is_kong)) {
          power *= 0.4;
          textTail += '；但动爻自身化' + ((chg && chg.is_kong) ? '空' : (rels.indexOf('化退神') >= 0 ? '退' : '回头克')) + '，生用之力打折';
        } else if (rels.indexOf('化进神') >= 0 || rels.indexOf('回头生') >= 0) {
          power *= 1.25;
          textTail += '；动爻化进/回头生，力量更足';
        }
        addSignal('吉', '动爻生用', '第' + ln.pos + '爻' + ln.liushen + '「' + ln.liuqin + '」（' + ln.zhi + '）发动' + changeDesc + '，' + textTail + '。', power);
        verdictScore += power;
      } else if (C.ELEMENT_CONTROLS[el] === yongEl) {
        let power = -1.0;
        let textTail = '克制用神，为阻力';
        if (rels.indexOf('回头克') >= 0 || rels.indexOf('化退神') >= 0 || (chg && chg.is_kong)) {
          power *= 0.4;
          textTail += '；但动爻自身化' + ((chg && chg.is_kong) ? '空' : (rels.indexOf('化退神') >= 0 ? '退' : '回头克')) + '，为害减弱';
        }
        addSignal('凶', '动爻克用', '第' + ln.pos + '爻' + ln.liushen + '「' + ln.liuqin + '」（' + ln.zhi + '）发动' + changeDesc + '，' + textTail + '。', power);
        verdictScore += power;
      } else if (C.ELEMENT_GENERATES[yongEl] === el) {
        addSignal('中', '用神生动爻', '用神之气被第' + ln.pos + '爻「' + ln.liuqin + '」泄耗，需付出较多精力。', -0.15);
        verdictScore -= 0.15;
      } else {
        addSignal('中', '动爻比和', '第' + ln.pos + '爻「' + ln.liuqin + '」与用神比和，同气相求。', 0.2);
        verdictScore += 0.2;
      }
      // 若不直接作用于用神，看其对世爻的影响
      if (!yongIsShi && ln.pos !== shiLine.pos && ln.element !== yongEl) {
        const shiEl = shiLine.element;
        if (C.ELEMENT_CONTROLS[el] === shiEl) {
          addSignal('凶', '动爻克世', '第' + ln.pos + '爻「' + ln.liuqin + '」（' + ln.zhi + '）发动克世，自身易感压力。', -0.4);
          verdictScore -= 0.4;
        } else if (C.ELEMENT_GENERATES[el] === shiEl) {
          addSignal('吉', '动爻生世', '第' + ln.pos + '爻「' + ln.liuqin + '」（' + ln.zhi + '）发动生世，自身得助。', 0.3);
          verdictScore += 0.3;
        }
      }
    }

    // ---------------- 世应分析 ----------------
    const shiEv = evalLine(shiLine.zhi, shiLine.element, shiLine.moving, ti);
    const yingEv = evalLine(yingLine.zhi, yingLine.element, yingLine.moving, ti);
    const shiEl = shiLine.element, yingEl = yingLine.element;
    const shiyingRelations = [];
    if (C.ELEMENT_GENERATES[yingEl] === shiEl) shiyingRelations.push({ type: '吉', text: '应爻生世：对方/外部环境对己有利' });
    else if (C.ELEMENT_GENERATES[shiEl] === yingEl) shiyingRelations.push({ type: '中', text: '世生应：自己付出较多，主动迁就对方' });
    else if (C.ELEMENT_CONTROLS[shiEl] === yingEl) shiyingRelations.push({ type: '吉', text: '世克应：事情在掌控之中，自己能占主动' });
    else if (C.ELEMENT_CONTROLS[yingEl] === shiEl) shiyingRelations.push({ type: '凶', text: '应克世：对方/外部环境对己不利，易受压制' });
    else shiyingRelations.push({ type: '吉', text: '世应比和：双方立场相近，相处和谐' });
    const bRels = C.branchRelations(shiLine.zhi, yingLine.zhi);
    if (bRels.indexOf('六合') >= 0) shiyingRelations.push({ type: '吉', text: '世应地支六合：彼此投缘，事情易成' });
    if (bRels.indexOf('三合') >= 0) shiyingRelations.push({ type: '吉', text: '世应地支三合：关系紧密，易达成一致' });
    if (bRels.indexOf('六冲') >= 0) shiyingRelations.push({ type: '凶', text: '世应地支六冲：双方易起冲突，事情反复不定' });

    if (!yongIsShi) {
      if (shiEv.score >= 0.8) {
        addSignal('吉', '世爻旺相', '世爻有气（' + shiEv.label + '），自身状态佳、有底气。', 0.4);
        verdictScore += 0.4;
      } else if (shiEv.score <= -0.8) {
        addSignal('凶', '世爻衰弱', '世爻休囚受制（' + shiEv.label + '），自身力量不足，宜量力而行。', -0.5);
        verdictScore -= 0.5;
      }
      for (const r of shiyingRelations) {
        let impact = { 吉: 0.4, 中: -0.1, 凶: -0.5 }[r.type];
        if (r.text.indexOf('六合') >= 0 || r.text.indexOf('三合') >= 0) impact = 0.6;
        if (r.text.indexOf('六冲') >= 0) impact = -0.8;
        addSignal(r.type, '世应关系', r.text, impact);
        verdictScore += impact;
      }
    } else {
      for (const r of shiyingRelations) addSignal(r.type, '世应关系', r.text, 0.0);
    }

    // ---------------- 卦体：六合 / 六冲 ----------------
    if (meta.is_liuhe) {
      addSignal('吉', '六合卦', '本卦为六合卦，主和合、团聚，成事较稳而略缓。', 0.5);
      verdictScore += 0.5;
    }
    if (meta.is_liuchong) {
      if (cat === 'health') {
        addSignal('中', '六冲卦', '本卦为六冲卦，占病主病散、亦主反复，需持续观察。', -0.3);
        verdictScore -= 0.3;
      } else {
        addSignal('凶', '六冲卦', '本卦为六冲卦，主散、主快，诸事易反复变动，难持久。', -0.7);
        verdictScore -= 0.7;
      }
    }

    // ---------------- 分类专属补充 ----------------
    if (cat === 'health') {
      const gd = god('官鬼');
      const sz = god('子孙');
      if (gd.present && gd.moving && gd.score >= 0) {
        addSignal('凶', '官鬼旺动', '官鬼为病源，旺相发动，病势较重，须及时就医。', -0.8);
        verdictScore -= 0.8;
      }
      if (sz.present && (sz.moving || sz.score >= 1.2)) {
        addSignal('吉', '子孙得力', '子孙为医药、解忧之神，旺相发动，医得力、康复有望。', 0.8);
        verdictScore += 0.8;
      }
    }
    if (cat === 'study' && targetLq === '父母') {
      const gd = god('官鬼');
      if (gd.present && (gd.moving || gd.score >= 1.2)) {
        addSignal('吉', '官星有力', '官鬼为功名，旺相有气，功名有望。', 0.5);
        verdictScore += 0.5;
      }
    }
    if (cat === 'love' && targetLq === null) {
      addSignal('中', '世应定感情', '世爻代表自己，应爻代表对方：世应相生相合则情投意合，相冲相克则易生隔阂。', 0.0);
    }

    // ---------------- 结论 ----------------
    const level = verdictFromScore(verdictScore);
    const verdictText = T.LIUYAO_VERDICT_TEXT[cat][level];
    const adviceBucket = (level === '大吉' || level === '吉') ? '吉' : (level === '中平' ? '平' : '凶');
    const advice = T.LIUYAO_ADVICE[adviceBucket].slice();
    if (cat === 'love' && targetLq) {
      if (gender === 'male') advice.push('男测感情：妻财为用神，财爻旺相主缘分佳；同时留意应爻（对方）是否生合世爻。');
      else advice.push('女测感情：官鬼为用神，官爻旺相主夫缘佳；同时留意应爻（对方）是否生合世爻。');
    }

    // ---------------- 应期提示 ----------------
    const yingqi = [];
    const yongZhi = yong.zhi;
    if (yong.eval.is_kong) {
      const chongKong = ti.xunkong.map((k) => chongOf(k));
      yingqi.push('用神逢旬空（' + ti.xunkong_text + '空），待出空（' + yongZhi + '值日/月）或冲空（' + chongKong.join('、') + '日/月）之时应事。');
    }
    if (yong.eval.tags.indexOf('月破') >= 0) {
      const he = [heOf(yongZhi)];
      yingqi.push('用神月破，待填实（' + yongZhi + '月/日）或合破（' + he.join('、') + '日）之时方能应事。');
    }
    if (yong.is_fushen) {
      const flyZhi = yong.fly.zhi;
      const chongFly = [chongOf(flyZhi)];
      yingqi.push('用神伏藏，待冲去飞神（' + chongFly.join('、') + '日/月）或伏神' + yongZhi + '值日之时应事。');
    }
    if (yong.eval.tags.indexOf('日合') >= 0 || yong.eval.tags.indexOf('月合') >= 0) {
      const he = [heOf(yongZhi)];
      yingqi.push('用神逢合，主成事稍缓或需人牵线，待冲开（' + he.join('、') + '日）或合期到来之时应事。');
    }
    if (yong.eval.state === '旺' || yong.eval.state === '相') {
      yingqi.push('用神得月令（' + yong.eval.state + '），近事应期较快：以日计，多用神值日或逢生扶之日。');
    } else {
      yingqi.push('用神失令，应期偏缓：近事以日计，远事以月计，可留意用神值日、得生扶之期。');
    }
    if (!yingqi.length) {
      yingqi.push('以用神值日或得月日生扶之时为应期；近事以日计，远事以月计。');
    }

    // ---------------- 组装返回 ----------------
    function lineView(ln) {
      const ev = evalLine(ln.zhi, ln.element, ln.moving, ti);
      return {
        pos: ln.pos, yinyang: ln.yinyang, moving: ln.moving,
        liushen: ln.liushen,
        liuqin: ln.liuqin, gan: ln.gan, zhi: ln.zhi, element: ln.element,
        shiying: ln.shiying,
        fushen: ln.fushen,
        change: ln.change,
        is_kong: ti.xunkong.indexOf(ln.zhi) >= 0,
        eval: ev,
      };
    }

    const benLines = hlines.map(lineView);
    let bianLines = null;
    if (hexa.bian_meta !== null) {
      const bianBits = hexa.bian_bits;
      bianLines = [];
      for (const ln of hexa.lines) {
        // 变卦每一爻都按变卦自身的上下卦重新纳甲，六亲仍以本卦宫五行为准
        const bl = rawLine(ln.pos - 1, bianBits, palaceEl);
        if (ln.change) {
          bianLines.push({
            pos: ln.pos, moving: true, yinyang: bl.yinyang,
            liuqin: bl.liuqin, gan: bl.gan,
            zhi: bl.zhi, element: bl.element,
            relations: ln.change.relations, is_kong: ti.xunkong.indexOf(bl.zhi) >= 0,
          });
        } else {
          bianLines.push({
            pos: ln.pos, moving: false, yinyang: bl.yinyang,
            liuqin: bl.liuqin, gan: bl.gan, zhi: bl.zhi,
            element: bl.element, relations: [],
            is_kong: ti.xunkong.indexOf(bl.zhi) >= 0,
          });
        }
      }
    }

    const yongView = {
      liuqin: targetLq || '世爻',
      actual_liuqin: yong.liuqin,
      element: yong.element,
      reason: yongReason,
      positions: [yong.pos],
      all_positions: candidates.map((c) => c.pos),
      zhi: yong.zhi, gan: yong.gan,
      is_fushen: !!yong.is_fushen,
      is_shi: yongIsShi,
      shiying: yong.shiying,
      state: yong.eval.state, strength: yong.eval.label,
      score: yong.eval.score, tags: yong.eval.tags, notes: yong.eval.notes,
    };

    const bm = hexa.bian_meta;
    return {
      question: String(question || '').trim(),
      category: cat,
      category_label: T.CATEGORY_INFO[cat].label,
      gender: gender,
      gender_label: ({ male: '男', female: '女' })[gender || ''] || '',
      time: ti,
      ben: {
        name: meta.name, upper: meta.upper, lower: meta.lower,
        upper_symbol: meta.upper_symbol, lower_symbol: meta.lower_symbol,
        upper_nature: meta.upper_nature, lower_nature: meta.lower_nature,
        guaci: meta.guaci, xiangyi: meta.xiangyi,
        palace: meta.palace, palace_label: meta.palace_label,
        palace_element: meta.palace_element, stage: meta.stage,
        shi: meta.shi, ying: meta.ying,
        is_liuhe: meta.is_liuhe, is_liuchong: meta.is_liuchong,
        lines: benLines,
        missing_liuqin: hexa.missing_liuqin,
      },
      bian: bianLines === null ? null : {
        name: bm.name,
        upper: bm.upper, lower: bm.lower,
        upper_symbol: bm.upper_symbol,
        lower_symbol: bm.lower_symbol,
        palace_label: bm.palace_label,
        stage: bm.stage,
        is_liuhe: bm.is_liuhe,
        is_liuchong: bm.is_liuchong,
        guaci: bm.guaci,
        xiangyi: bm.xiangyi,
        lines: bianLines,
      },
      yongshen: yongView,
      yuanshen: yuanshen,
      jishen: jishen,
      choushen: choushen,
      shi: Object.assign({}, shiLine, { eval: shiEv, liushen: shiLine.liushen }),
      ying: Object.assign({}, yingLine, { eval: yingEv, liushen: yingLine.liushen }),
      shiying_relations: shiyingRelations,
      signals: signals,
      verdict: {
        level: level,
        score: GX.pyRound(verdictScore, 2),
        text: verdictText,
        advice: advice,
        bucket: adviceBucket,
      },
      yingqi: yingqi,
      liuyao_note: '断卦规则为传统纳甲筮法的简化实现，仅作文化娱乐参考。',
    };
  }

  // ==========================================================================
  // 接口封装：与 FastAPI /api/liuyao/cast 行为一致
  // ==========================================================================
  function parseDt(text) {
    if (!text) {
      const d = new Date();
      return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
    }
    const s = String(text).trim().replace(/T/g, ' ').replace(/\//g, '-');
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2}) (\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
    if (!m) throw new Error('时间格式应为 YYYY-MM-DD HH:MM');
    const r = {
      y: parseInt(m[1], 10), mo: parseInt(m[2], 10), d: parseInt(m[3], 10),
      h: parseInt(m[4], 10), mi: parseInt(m[5], 10), s: m[6] ? parseInt(m[6], 10) : 0,
    };
    if (!(r.mo >= 1 && r.mo <= 12) || !(r.d >= 1 && r.d <= Astro.daysInMonth(r.y, r.mo)) ||
      !(r.h >= 0 && r.h <= 23) || !(r.mi >= 0 && r.mi <= 59) || !(r.s >= 0 && r.s <= 59)) {
      throw new Error('时间格式应为 YYYY-MM-DD HH:MM');
    }
    return r;
  }

  function castLiuyao(req, rng) {
    req = req || {};
    const dt = parseDt(req.dt);
    const method = req.method || 'coin';
    let coinsInfo = null, lines, detail;
    if (method === 'coin') {
      const coins = castCoins(rng);
      lines = coins.map((c) => c.value);
      coinsInfo = coins;
      detail = '三枚铜钱摇卦：背为阳面、字为阴面；一背少阳、两背少阴、三背老阳、三字老阴。';
    } else if (method === 'time') {
      const res = castTime(dt);
      lines = res.lines; detail = res.detail;
    } else if (method === 'number') {
      const nums = (req.numbers || []).map((x) => Number(x));
      if (nums.length !== 3) throw new Error('报数起卦需要恰好三个正整数');
      const res = castNumbers(nums[0], nums[1], nums[2]);
      lines = res.lines; detail = res.detail;
    } else if (method === 'manual') {
      const res = castManual(req.manual || []);
      lines = res.lines; detail = res.detail;
    } else {
      throw new Error('不支持的起卦方式：' + method);
    }
    const g = req.gender;
    if (!(g === undefined || g === null || g === '' || g === 'male' || g === 'female')) {
      throw new Error('gender 必须是 male 或 female');
    }
    const result = analyze(lines, dt, req.category || 'general', g || null, req.question || '');
    const labels = { coin: '铜钱摇卦', time: '时间起卦', number: '报数起卦', manual: '手动装卦' };
    result.casting = {
      method: method, method_label: labels[method] || method,
      detail: detail, lines: lines, coins: coinsInfo,
    };
    return result;
  }

  GX.Liuyao = {
    TRIGRAMS, PALACES, LIUHE_HEX, LIUCHONG_HEX, LIUSHEN, LIUQIN_LIST, LINE_NAMES,
    castCoins, castTime, castNumbers, castManual, linesFromTrigrams,
    getTimeInfo, buildHexagram, attachTime, evalLine, analyze, parseDt,
  };
  GX.castLiuyao = castLiuyao;
})(globalThis.GX = globalThis.GX || {});
