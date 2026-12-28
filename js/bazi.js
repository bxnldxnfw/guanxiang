/* ==========================================================================
   观象 · 八字排盘与规则解读引擎（与 app/core/bazi.py 一一对应）
   ========================================================================== */
(function (GX) {
  'use strict';

  const C = GX.C, T = GX.TEXTS, Astro = GX.Astro;
  const STEMS = C.STEMS, BRANCHES = C.BRANCHES;

  const PILLAR_KEYS = ['year', 'month', 'day', 'time'];
  const PILLAR_LABELS = { year: '年柱', month: '月柱', day: '日柱', time: '时柱' };
  // 地支力量权重：月令最重，日支次之
  const BRANCH_WEIGHTS = { year: 1.0, month: 1.6, day: 1.2, time: 1.0 };
  const STEM_WEIGHT = 1.0;

  const SHISHEN_ORDER = ['比肩', '劫财', '食神', '伤官', '正财', '偏财', '正官', '七杀', '正印', '偏印'];
  const TEN_GOD_GROUPS = {
    比劫: ['比肩', '劫财'],
    食伤: ['食神', '伤官'],
    财星: ['正财', '偏财'],
    官杀: ['正官', '七杀'],
    印星: ['正印', '偏印'],
  };

  // Python 数值语义工具（见 constants.js）
  const pyRound = GX.pyRound, pySum = GX.pySum, fmtFixed0 = GX.fmtFixed0;

  // --------------------------------------------------------------------------
  // 出生信息 → 公历/农历
  // --------------------------------------------------------------------------
  function parseProfile(p) {
    const gender = p.gender || 'male';
    if (gender !== 'male' && gender !== 'female') throw new Error('gender 必须是 male 或 female');
    const calendar = p.calendar || 'solar';
    const year = parseInt(p.year, 10), month = parseInt(p.month, 10), day = parseInt(p.day, 10);
    const hour = (p.hour === undefined || p.hour === null || p.hour === '') ? 12 : parseInt(p.hour, 10);
    const minute = (p.minute === undefined || p.minute === null || p.minute === '') ? 30 : parseInt(p.minute, 10); // 与接口模型默认值一致
    if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31 && hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) {
      throw new Error('出生日期或时间超出范围');
    }
    const name = String(p.name == null ? '' : p.name).trim() || '无名氏';
    let sy, sm, sd;
    if (calendar === 'lunar') {
      const s = Astro.lunarToSolar(year, month, day, !!p.is_leap); // 非法时抛出「无效的农历日期…」
      sy = s.y; sm = s.mo; sd = s.d;
    } else {
      if (!(year >= 1900 && year <= 2100)) throw new Error('出生年份需在 1900–2100 之间');
      if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= Astro.daysInMonth(year, month))) {
        throw new Error('无效的公历日期：wrong day ' + day); // 与后端（lunar_python）报错文案一致
      }
      sy = year; sm = month; sd = day;
    }
    return { name: name, gender: gender, calendar: calendar, y: sy, mo: sm, d: sd, hour: hour, minute: minute };
  }

  // --------------------------------------------------------------------------
  // 四柱
  // --------------------------------------------------------------------------
  function buildPillars(ch, dayGan) {
    const p4 = ch.pillars;
    return PILLAR_KEYS.map((key, i) => {
      const p = p4[i];
      const gan = p.gan, zhi = p.zhi;
      const hidden = C.HIDDEN_STEMS[zhi].map((hw) => ({
        gan: hw[0],
        element: C.STEM_ELEMENT[hw[0]],
        shishen: C.tenGod(dayGan, hw[0]),
        weight: hw[1],
      }));
      return {
        key: key,
        label: PILLAR_LABELS[key],
        gan: gan,
        zhi: zhi,
        gan_element: C.STEM_ELEMENT[gan],
        zhi_element: C.BRANCH_ELEMENT[zhi],
        gan_yinyang: C.STEM_YINYANG[gan],
        zhi_yinyang: C.BRANCH_YINYANG[zhi],
        shishen: key === 'day' ? '日主' : C.tenGod(dayGan, gan),
        hidden: hidden,
        nayin: p.nayin,
        dishi: p.dishi,
        xunkong: p.xunkong,
      };
    });
  }

  function calcElements(pillars) {
    const scores = {};
    C.ELEMENTS.forEach((el) => { scores[el] = 0.0; });
    for (const p of pillars) {
      scores[p.gan_element] += STEM_WEIGHT;
      const bw = BRANCH_WEIGHTS[p.key];
      for (const h of p.hidden) scores[h.element] += bw * h.weight;
    }
    let total = pySum(C.ELEMENTS.map((el) => scores[el]));
    if (!total) total = 1.0;
    const outScores = {};
    C.ELEMENTS.forEach((el) => { outScores[el] = pyRound(scores[el], 2); });
    const percents = {};
    C.ELEMENTS.forEach((el) => { percents[el] = pyRound(outScores[el] / total * 100, 1); });
    const ranked = C.ELEMENTS.slice().sort((a, b) => outScores[b] - outScores[a]);
    return {
      scores: outScores,
      percents: percents,
      total: pyRound(total, 2),
      strongest: ranked[0],
      weakest: ranked[ranked.length - 1],
      missing: C.ELEMENTS.filter((e) => outScores[e] === 0),
      ranked: ranked,
    };
  }

  function calcShishen(pillars, dayEl) {
    const scores = {};
    SHISHEN_ORDER.forEach((g) => { scores[g] = 0.0; });
    for (const p of pillars) {
      if (p.key !== 'day') scores[p.shishen] += 1.0;
      const bw = BRANCH_WEIGHTS[p.key];
      for (const h of p.hidden) scores[h.shishen] += bw * h.weight;
    }
    SHISHEN_ORDER.forEach((g) => { scores[g] = pyRound(scores[g], 2); });
    const groups = {};
    Object.keys(TEN_GOD_GROUPS).forEach((name) => {
      groups[name] = pyRound(pySum(TEN_GOD_GROUPS[name].map((g) => scores[g])), 2);
    });
    const ranked = SHISHEN_ORDER.slice().sort((a, b) => scores[b] - scores[a]);
    const rankedGroups = Object.keys(TEN_GOD_GROUPS).sort((a, b) => groups[b] - groups[a]);
    return {
      scores: scores,
      groups: groups,
      dominant: ranked[0],
      dominant_group: rankedGroups[0],
      geju: null,
      note: groupNote(groups),
    };
  }

  function groupNote(groups) {
    let total = pySum(Object.keys(groups).map((g) => groups[g]));
    if (!total) total = 1.0;
    const parts = [];
    const order = Object.keys(groups).sort((a, b) => groups[b] - groups[a]);
    for (const g of order) {
      if (groups[g] <= 0) continue;
      const pct = groups[g] / total * 100;
      if (pct >= 22) parts.push('「' + g + '」' + fmtFixed0(pct) + '%');
    }
    return parts.length ? '力量主要集中在 ' + parts.join('、') : '十神分布较为均衡';
  }

  function calcGeju(monthZhi, dayGan) {
    const mainStem = C.HIDDEN_STEMS[monthZhi][0][0];
    const god = C.tenGod(dayGan, mainStem);
    if (god === '比肩') return '建禄格';
    if (god === '劫财') return '羊刃格';
    return god + '格';
  }

  function strengthRatio(elements, dayEl) {
    const same = pySum([elements.scores[dayEl], elements.scores[C.generatedBy(dayEl)]]);
    return same / (elements.total || 1.0);
  }

  function calcFavor(dayEl, strength, elements, monthZhi) {
    const yin = C.generatedBy(dayEl);
    const bi = dayEl;
    const shi = C.ELEMENT_GENERATES[dayEl];
    const cai = C.ELEMENT_CONTROLS[dayEl];
    const guan = C.controlledBy(dayEl);
    let favorable, unfavorable, primary, logic;
    if (strength === '身强' || strength === '偏强') {
      favorable = [guan, cai, shi];
      unfavorable = [yin, bi];
      primary = favorable[0];
      for (const e of favorable) if (elements.scores[e] < elements.scores[primary]) primary = e;
      logic = '日主偏旺，宜克、泄、耗以求平衡：喜官杀、财星、食伤，忌再见印星与比劫生扶。';
    } else {
      favorable = [yin, bi];
      unfavorable = [guan, cai, shi];
      primary = favorable[0];
      for (const e of favorable) if (elements.scores[e] > elements.scores[primary]) primary = e;
      logic = '日主偏弱，宜生、扶以助其身：喜印星、比劫，忌财星、官杀、食伤耗泄。';
    }
    let tiaohou = null, tiaohouNote = null;
    if (monthZhi === '亥' || monthZhi === '子' || monthZhi === '丑') {
      tiaohou = '火';
      tiaohouNote = '生于冬月，天寒地冻，命局兼喜「火」调候暖局。';
    } else if (monthZhi === '巳' || monthZhi === '午' || monthZhi === '未') {
      tiaohou = '水';
      tiaohouNote = '生于夏月，火炎土燥，命局兼喜「水」调候润局。';
    }
    return {
      favorable: favorable,
      unfavorable: unfavorable,
      primary: primary,
      tiaohou: tiaohou,
      tiaohou_note: tiaohouNote,
      logic: logic,
    };
  }

  function rateGanzhi(gz, favorable, unfavorable) {
    const gan = gz[0], zhi = gz[1];
    const els = [C.STEM_ELEMENT[gan], C.BRANCH_ELEMENT[zhi]];
    let score = 0;
    for (const e of els) {
      if (favorable.indexOf(e) >= 0) score += 1;
      else if (unfavorable.indexOf(e) >= 0) score -= 1;
    }
    const label = score >= 1 ? '吉' : (score <= -1 ? '凶' : '平');
    return { label: label, score: score, elements: els };
  }

  function yearGanzhi(year) {
    return STEMS[((year - 4) % 10 + 10) % 10] + BRANCHES[((year - 4) % 12 + 12) % 12];
  }

  function buildLuck(ch, gender, dayGan, favor, nowYear) {
    const yun = ch.yun;
    const dayun = [];
    let currentIndex = -1;
    for (const d of yun.dayun) {
      const gz = d.gz;
      if (!gz) continue;
      const gan = gz[0], zhi = gz[1];
      const rate = rateGanzhi(gz, favor.favorable, favor.unfavorable);
      const item = {
        index: d.index,
        ganzhi: gz,
        gan: gan,
        zhi: zhi,
        gan_element: C.STEM_ELEMENT[gan],
        zhi_element: C.BRANCH_ELEMENT[zhi],
        shishen: C.tenGod(dayGan, gan),
        zhi_shishen: C.tenGod(dayGan, C.HIDDEN_STEMS[zhi][0][0]),
        start_age: d.startAge,
        end_age: d.endAge,
        start_year: d.startYear,
        end_year: d.endYear,
        rating: rate.label,
        rating_score: rate.score,
        is_current: !!(d.startYear <= nowYear && nowYear <= d.endYear),
      };
      if (item.is_current) {
        currentIndex = dayun.length;
        item.liunian = [];
        for (let i = 0; i < 10; i++) {
          const year = d.startYear + i;
          const lgz = yearGanzhi(year);
          const lgan = lgz[0];
          const lrate = rateGanzhi(lgz, favor.favorable, favor.unfavorable);
          item.liunian.push({
            year: year,
            age: d.startAge + i,
            ganzhi: lgz,
            shishen: C.tenGod(dayGan, lgan),
            rating: lrate.label,
            is_current_year: year === nowYear,
          });
        }
      }
      dayun.push(item);
    }

    let currentLiunian = null;
    for (const dy of dayun) {
      for (const ln of (dy.liunian || [])) {
        if (ln.is_current_year) currentLiunian = ln;
      }
    }
    if (currentLiunian === null) {
      const gz = yearGanzhi(nowYear);
      const lrate = rateGanzhi(gz, favor.favorable, favor.unfavorable);
      currentLiunian = {
        year: nowYear, age: null, ganzhi: gz,
        shishen: C.tenGod(dayGan, gz[0]),
        rating: lrate.label, is_current_year: true,
      };
    }
    return {
      start_desc: '出生后 ' + yun.startYear + ' 年 ' + yun.startMonth + ' 个月 ' + yun.startDay + ' 天起运',
      start_solar: yun.startSolar,
      dayun: dayun,
      current_index: currentIndex,
      current_liunian: currentLiunian,
    };
  }

  // --------------------------------------------------------------------------
  // 主入口
  // --------------------------------------------------------------------------
  function computeBazi(p, now) {
    now = now || new Date();
    const nowYear = now.getFullYear();
    const prof = parseProfile(p);
    const gender = prof.gender;
    const ch = Astro.chartOfSolar(prof.y, prof.mo, prof.d, prof.hour, prof.minute, 0, gender);
    const dayGan = ch.pillars[2].gan;
    const dayZhi = ch.pillars[2].zhi;
    const dayEl = C.STEM_ELEMENT[dayGan];
    const pillars = buildPillars(ch, dayGan);
    const elements = calcElements(pillars);
    const shishen = calcShishen(pillars, dayEl);
    shishen.geju = calcGeju(ch.pillars[1].zhi, dayGan);

    const ratio = strengthRatio(elements, dayEl);
    let strength;
    if (ratio >= 0.56) strength = '身强';
    else if (ratio >= 0.50) strength = '偏强';
    else if (ratio >= 0.42) strength = '偏弱';
    else strength = '身弱';

    const monthZhi = ch.pillars[1].zhi;
    const favor = calcFavor(dayEl, strength, elements, monthZhi);
    const luck = buildLuck(ch, gender, dayGan, favor, nowYear);

    // ---------------- 解读文案 ----------------
    const personality = [T.DAY_MASTER_TEXT[dayGan], T.STRENGTH_TEXT[strength]];
    const strongest = elements.strongest;
    if (elements.percents[strongest] >= 30) personality.push(T.ELEMENT_STRONG_TEXT[strongest]);
    for (const el of elements.ranked) {
      const pct = elements.percents[el];
      if (elements.missing.indexOf(el) < 0 && pct < 10 && el !== strongest) personality.push(T.ELEMENT_WEAK_TEXT[el]);
    }
    for (const el of elements.missing) {
      personality.push('命中缺「' + el + '」：' + T.ELEMENT_WEAK_TEXT[el]);
    }
    personality.push('十神以「' + shishen.dominant + '」为最显：' + T.SHISHEN_TEXT[shishen.dominant]);

    const primary = favor.primary;
    const adv = C.ELEMENT_ADVICE[primary];
    const others = favor.favorable.filter((e) => e !== primary);
    const career = [
      T.GEJU_TEXT[shishen.geju],
      '喜用五行为「' + primary + '」（主）、「' + (others.length ? others.join('」「') : primary) + '」；忌「' +
        favor.unfavorable.join('」「') + '」。' + (favor.tiaohou_note || ''),
      '发展建议：宜从事与「' + primary + '」相关的行业，如' + adv.industries + '；有利方位为' + adv.direction + '，幸运色为' + adv.color + '。',
    ];

    const summary = '日主' + dayGan + dayEl + '，生于' + monthZhi + '月，' + strength +
      '（同类力量约 ' + fmtFixed0(ratio * 100) + '%）；喜用' + favor.favorable.join('、') +
      '，忌' + favor.unfavorable.join('、') + '。';

    const genderLabel = gender === 'male' ? '男' : '女';
    const lunar = ch.lunar;
    const lunarDesc = lunar.yearGZ + '年 ' + lunar.monthCN + '月' + lunar.dayCN + ' ' + ch.timeZhi + '时';
    const P = Astro.pad2;

    return {
      profile: {
        name: prof.name,
        gender: gender,
        gender_label: genderLabel,
        calendar: prof.calendar,
        solar: prof.y + '-' + P(prof.mo) + '-' + P(prof.d) + ' ' + P(prof.hour) + ':' + P(prof.minute),
        lunar: lunarDesc,
        lunar_year: lunar.lunarYear,
        lunar_month: lunar.lunarMonth,
        lunar_day: lunar.lunarDay,
        zodiac: lunar.zodiac,
      },
      pillars: pillars,
      day_master: {
        gan: dayGan,
        element: dayEl,
        yinyang: C.STEM_YINYANG[dayGan],
        zhi: dayZhi,
        zhi_element: C.BRANCH_ELEMENT[dayZhi],
        strength: strength,
        ratio: pyRound(ratio * 100, 1),
      },
      elements: elements,
      shishen: shishen,
      favor: favor,
      luck: luck,
      reading: {
        summary: summary,
        personality: personality,
        career: career,
        advice: {
          color: adv.color,
          direction: adv.direction,
          numbers: adv.numbers,
          industries: adv.industries,
          favorable: favor.favorable,
          unfavorable: favor.unfavorable,
        },
      },
      extras: {
        taiyuan: ch.taiYuan,
        minggong: ch.mingGong,
        shengong: ch.shengGong,
      },
    };
  }

  GX.parseProfile = parseProfile;
  GX.computeBazi = computeBazi;
})(globalThis.GX = globalThis.GX || {});
