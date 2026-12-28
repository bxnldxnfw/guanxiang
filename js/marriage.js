/* ==========================================================================
   观象 · 姻缘模块：个人姻缘分析 + 双人合婚（与 app/core/marriage.py 一一对应）
   ========================================================================== */
(function (GX) {
  'use strict';

  const C = GX.C, T = GX.TEXTS;
  const BRANCHES = C.BRANCHES;

  function yearGanzhi(year) {
    return C.STEMS[((year - 4) % 10 + 10) % 10] + BRANCHES[((year - 4) % 12 + 12) % 12];
  }

  /** 某地支出现在四柱的哪些位置。 */
  function pillarHas(bazi, branch) {
    const hits = [];
    for (const p of bazi.pillars) if (p.zhi === branch) hits.push(p.label);
    return hits;
  }

  // ==========================================================================
  // 个人姻缘
  // ==========================================================================
  function analyzeSingle(p, now) {
    now = now || new Date();
    const nowYear = now.getFullYear();
    const bz = GX.computeBazi(p, now);
    const gender = bz.profile.gender;
    const pillars = bz.pillars;
    const yearP = pillars[0], dayP = pillars[2];
    const dayGan = dayP.gan, dayZhi = dayP.zhi;
    const dayEl = C.STEM_ELEMENT[dayGan];

    // ---------- 配偶星 ----------
    let starNames, starEl;
    if (gender === 'male') {
      starNames = ['正财', '偏财'];
      starEl = C.ELEMENT_CONTROLS[dayEl];
    } else {
      starNames = ['正官', '七杀'];
      starEl = C.controlledBy(dayEl);
    }
    const ss = bz.shishen.scores;
    const starScore = GX.pyRound(GX.pySum(starNames.map((n) => ss[n])), 2);
    let starLevel;
    if (starScore >= 2.0) starLevel = '旺';
    else if (starScore >= 1.0) starLevel = '中';
    else if (starScore > 0) starLevel = '弱';
    else starLevel = '不显';

    const positions = [];
    for (const p_ of pillars) {
      if (starNames.indexOf(p_.shishen) >= 0 && p_.key !== 'day') {
        positions.push(p_.label + '天干（' + p_.shishen + '）');
      }
      for (const h of p_.hidden) {
        if (starNames.indexOf(h.shishen) >= 0) {
          positions.push(p_.label + '地支藏干（' + h.shishen + '）');
        }
      }
    }

    const present = starNames.filter((n) => ss[n] > 0);
    let starTextKey;
    if (starLevel === '不显') starTextKey = '无';
    else if (present.length === 2) starTextKey = gender === 'male' ? '正财偏财' : '正官七杀';
    else starTextKey = present[0];

    const spouseStarObj = {
      names: starNames,
      element: starEl,
      score: starScore,
      level: starLevel,
      label: starNames.join('、'),
      positions: positions,
      text: T.SPOUSE_STAR_TEXT[starTextKey],
    };

    // ---------- 夫妻宫（日支） ----------
    const mainHidden = dayP.hidden[0];
    const palaceShishen = mainHidden.shishen;
    const spousePalace = {
      zhi: dayZhi,
      element: C.BRANCH_ELEMENT[dayZhi],
      main_stem: mainHidden.gan,
      shishen: palaceShishen,
      text: T.SPOUSE_PALACE_TEXT[palaceShishen],
      nayin: dayP.nayin,
    };

    // ---------- 桃花 / 红鸾 / 天喜 ----------
    const yIdx = BRANCHES.indexOf(yearP.zhi);
    const peachBranches = [];
    for (const b of [C.TAOHUA[yearP.zhi], C.TAOHUA[dayZhi]]) {
      if (peachBranches.indexOf(b) < 0) peachBranches.push(b);
    }
    const peachHits = [];
    for (const b of peachBranches) {
      for (const pos of pillarHas(bz, b)) peachHits.push({ branch: b, where: pos });
    }
    const peachPrimary = peachBranches[0];
    const peachEl = C.BRANCH_ELEMENT[peachPrimary];
    const peach = {
      branches: peachBranches,
      in_chart: peachHits.length > 0,
      hits: peachHits,
      element: peachEl,
      direction: C.ELEMENT_DIRECTION[peachEl],
      text: (peachHits.length
        ? '命带桃花（' + peachHits.map((h) => h.branch + '（' + h.where + '）').join('、') + '），异性缘佳、气质吸引人；'
        : '命中桃花不显（桃花位在' + peachPrimary + '），感情多靠主动经营；') +
        '桃花五行属' + peachEl + '，对应方位' + C.ELEMENT_DIRECTION[peachEl] + '。',
    };

    const hongluanIdx = GX.Astro.mod(3 - yIdx, 12);
    const tianxiIdx = (hongluanIdx + 6) % 12;
    const hongluanBranch = BRANCHES[hongluanIdx], tianxiBranch = BRANCHES[tianxiIdx];
    const hlWhere = pillarHas(bz, hongluanBranch);
    const hongluan = { branch: hongluanBranch, in_chart: hlWhere.length > 0, where: hlWhere };
    const txWhere = pillarHas(bz, tianxiBranch);
    const tianxi = { branch: tianxiBranch, in_chart: txWhere.length > 0, where: txWhere };

    // ---------- 正缘特征 ----------
    const traits = [
      '夫妻宫（日支' + dayZhi + '）坐「' + palaceShishen + '」：' + T.SPOUSE_PALACE_TEXT[palaceShishen],
      '配偶星为' + starNames.join('、') + '（五行属' + starEl + '）：正缘' + T.ELEMENT_PARTNER_TRAIT[starEl] +
        '；有利方位在' + C.ELEMENT_DIRECTION[starEl] + '。',
    ];
    if (starLevel === '不显') {
      traits.push('配偶星不显：正缘多来自后天圈子，宜经长辈朋友介绍、多参加社交活动，晚婚更容易遇到合适的人。');
    } else if (starLevel === '旺') {
      traits.push('配偶星偏旺：异性缘与感情机会较多，宜专一守诺、明辨真心，避免选择过多而摇摆。');
    }
    if (peachHits.length) {
      traits.push('命带桃花：人缘与异性缘较好，注意把握分寸、分清正缘与烂桃花。');
    }

    // ---------- 未来十年流年 ----------
    const years = [];
    const startYear = nowYear;
    for (let year = startYear; year < startYear + 10; year++) {
      const gz = yearGanzhi(year);
      const gan = gz[0], zhi = gz[1];
      const stemGod = C.tenGod(dayGan, gan);
      const sigs = [];
      let score = 0;
      if (zhi === hongluanBranch) {
        sigs.push({ text: '红鸾星动，喜庆婚恋之象', weight: 2, kind: 'romance' });
        score += 2;
      }
      if (zhi === tianxiBranch) {
        sigs.push({ text: '天喜星动，喜事临门之象', weight: 2, kind: 'romance' });
        score += 2;
      }
      if (peachBranches.indexOf(zhi) >= 0) {
        sigs.push({ text: '流年逢桃花，异性缘旺', weight: 1, kind: 'romance' });
        score += 1;
      }
      const brels = C.branchRelations(zhi, dayZhi);
      if (brels.indexOf('六合') >= 0) {
        sigs.push({ text: '流年合动夫妻宫，感情易有实质进展', weight: 2, kind: 'union' });
        score += 2;
      } else if (brels.indexOf('三合') >= 0) {
        sigs.push({ text: '流年三合夫妻宫，利于谈婚论嫁', weight: 1, kind: 'union' });
        score += 1;
      }
      if (brels.indexOf('六冲') >= 0) {
        sigs.push({ text: '流年冲动夫妻宫，感情易有变动或迎来婚期', weight: 1, kind: 'change' });
        score += 1;
      }
      if (starNames.indexOf(stemGod) >= 0) {
        sigs.push({ text: '配偶星透干（' + stemGod + '），正缘信号明显', weight: 2, kind: 'star' });
        score += 2;
      } else if (C.HIDDEN_STEMS[zhi].some((hw) => starNames.indexOf(C.tenGod(dayGan, hw[0])) >= 0)) {
        sigs.push({ text: '流年支中藏配偶星，有结识机会', weight: 1, kind: 'star' });
        score += 1;
      }
      let level;
      if (score >= 3) level = '正缘大年';
      else if (score === 2) level = '正缘年';
      else if (score === 1) level = '桃花年';
      else level = '';
      years.push({
        year: year, age: year - parseInt(bz.profile.solar.slice(0, 4), 10) + 1,
        ganzhi: gz, shishen: stemGod,
        signals: sigs, score: score, level: level,
      });
    }

    const highlights = years.filter((y) => y.level === '正缘大年' || y.level === '正缘年');
    const summary = '日主' + dayGan + dayEl + '，配偶星为' + starNames.join('、') + '且力量「' + starLevel + '」；夫妻宫坐' +
      dayZhi + '（' + palaceShishen + '）。' +
      (highlights.length
        ? '未来十年中 ' + highlights.slice(0, 3).map((y) => String(y.year)).join('、') + ' 正缘信号最强。'
        : '未来十年配偶星与婚姻宫的引动相对平缓，感情宜主动经营、细水长流。');

    return {
      profile: bz.profile,
      day_master: bz.day_master,
      day_pillar: {
        gan: dayGan, zhi: dayZhi, gan_element: dayEl,
        zhi_element: C.BRANCH_ELEMENT[dayZhi], nayin: dayP.nayin,
      },
      spouse_star: spouseStarObj,
      spouse_palace: spousePalace,
      peach: peach,
      hongluan: hongluan,
      tianxi: tianxi,
      traits: traits,
      years: years,
      summary: summary,
    };
  }

  // ==========================================================================
  // 双人合婚
  // ==========================================================================
  function pickRelation(rels, order, dflt) {
    for (const r of order) if (rels.indexOf(r) >= 0) return r;
    return dflt;
  }

  function dim(name, key, score, maxScore, label, text) {
    score = GX.pyRound(Math.max(0.0, Math.min(maxScore, score)), 1);
    return {
      key: key, name: name, score: score, max: maxScore,
      percent: GX.pyRound(score / maxScore * 100, 1),
      label: label, text: text,
    };
  }

  function analyzePair(pa, pb, now) {
    now = now || new Date();
    const A = GX.computeBazi(pa, now);
    const B = GX.computeBazi(pb, now);

    function brief(bz) {
      const day = bz.pillars[2];
      const year = bz.pillars[0];
      const gender = bz.profile.gender;
      const dayEl = C.STEM_ELEMENT[day.gan];
      const starNames = gender === 'male' ? ['正财', '偏财'] : ['正官', '七杀'];
      const starScore = GX.pySum(starNames.map((n) => bz.shishen.scores[n]));
      return {
        name: bz.profile.name,
        gender_label: bz.profile.gender_label,
        solar: bz.profile.solar,
        day_master: day.gan + dayEl,
        strength: bz.day_master.strength,
        day_pillar: day.gan + day.zhi,
        year_pillar: year.gan + year.zhi,
        zodiac: bz.profile.zodiac,
        day_branch_shishen: day.hidden[0].shishen,
        spouse_palace_text: T.SPOUSE_PALACE_TEXT[day.hidden[0].shishen],
        spouse_star: starNames.join('、'),
        spouse_star_score: GX.pyRound(starScore, 2),
        favorable: bz.favor.favorable,
        unfavorable: bz.favor.unfavorable,
        percents: bz.elements.percents,
        strongest: bz.elements.strongest,
      };
    }

    const a = brief(A), b = brief(B);
    const aDay = A.pillars[2], bDay = B.pillars[2];
    const aYear = A.pillars[0], bYear = B.pillars[0];
    const dims = [];
    const strengths = [], cautions = [], advice = [];

    // -------- 1. 日柱天干（25 分）--------
    const srels = C.stemRelations(aDay.gan, bDay.gan);
    const pairTxt = aDay.gan + C.STEM_ELEMENT[aDay.gan] + ' × ' + bDay.gan + C.STEM_ELEMENT[bDay.gan];
    let d1;
    if (srels.indexOf('五合') >= 0) {
      const el = C.STEM_WUHE[C.pk(aDay.gan, bDay.gan)];
      d1 = dim('日柱天干', 'day_stem', 25, 25, '天干五合',
        pairTxt + ' 构成天干五合（合化' + el + '）：两人心意相通、互相吸引，是命理中难得的“天作之合”之象。');
      strengths.push('日主天干五合：心意相通、彼此吸引，是合婚中最难得的缘分信号。');
    } else if (srels.indexOf('相冲') >= 0) {
      d1 = dim('日柱天干', 'day_stem', 8, 25, '天干相冲',
        pairTxt + ' 天干相冲：两人核心观念与处事方式差异较大，容易各执己见，需要刻意磨合。');
      cautions.push('日主天干相冲：遇事容易针锋相对，建议重大决定先各自冷静再商量，学会“对事不对人”。');
    } else if (srels.indexOf('相生') >= 0) {
      d1 = dim('日柱天干', 'day_stem', 20, 25, '天干相生',
        pairTxt + ' 天干相生：一方生助另一方，相处中自然形成照顾与被照顾的默契。');
    } else if (srels.indexOf('比和') >= 0) {
      d1 = dim('日柱天干', 'day_stem', 16, 25, '天干比和',
        pairTxt + ' 同气相求：性格与三观相近，容易成为知己型伴侣，但也需避免想法过于雷同而缺乏互补。');
    } else {
      d1 = dim('日柱天干', 'day_stem', 12, 25, '天干平和',
        pairTxt + ' 五行无直接生克：两人相处平和，关系走向更多取决于后天经营。');
    }
    dims.push(d1);

    // -------- 2. 夫妻宫 / 日支（25 分）--------
    const brels = C.branchRelations(aDay.zhi, bDay.zhi);
    const rel = pickRelation(brels, ['六合', '三合', '六冲', '六害', '相刑', '比和'], '无');
    const pairZhi = '夫妻宫 ' + aDay.zhi + ' × ' + bDay.zhi;
    let d2;
    if (rel === '六合') {
      d2 = dim('夫妻宫', 'palace', 25, 25, '六合',
        pairZhi + ' 地支六合：夫妻宫相合，是合婚中最吉之象，婚后彼此体谅、家庭和睦。');
      strengths.push('夫妻宫六合：婚姻宫相合，彼此体谅、家庭和睦。');
    } else if (rel === '三合') {
      d2 = dim('夫妻宫', 'palace', 21, 25, '三合',
        pairZhi + ' 地支三合：夫妻宫同属三合局，价值观与生活节奏契合度高，易共同奋斗。');
      strengths.push('夫妻宫三合：生活节奏契合，适合一起打拼经营。');
    } else if (rel === '比和') {
      const extra = brels.indexOf('自刑') >= 0 ? -3 : 0;
      d2 = dim('夫妻宫', 'palace', 17 + extra, 25, '比和',
        pairZhi + ' 同支比和：夫妻宫同气，两人生活习惯相近、相处自在；但也需保持各自空间。');
      if (brels.indexOf('自刑') >= 0) {
        cautions.push('夫妻宫同为自刑之地支：两人都容易对自己/对方要求过高、钻牛角尖，宜多些松弛感。');
      }
    } else if (rel === '六冲') {
      d2 = dim('夫妻宫', 'palace', 7, 25, '六冲',
        pairZhi + ' 地支六冲：夫妻宫相冲，代表两人脾气、节奏或家庭观念差异大，易有争执与聚少离多。');
      cautions.push('夫妻宫相冲：相处易起摩擦，建议明确分工、保持定期沟通，给彼此留出冷静空间。');
    } else if (rel === '六害') {
      d2 = dim('夫妻宫', 'palace', 11, 25, '六害',
        pairZhi + ' 地支六害：夫妻宫相害，多为琐事心结与言语误会，需多些耐心与坦诚。');
      cautions.push('夫妻宫相害：容易因小事积累不满，建议有情绪及时表达，不让误会过夜。');
    } else if (rel === '相刑') {
      d2 = dim('夫妻宫', 'palace', 10, 25, '相刑',
        pairZhi + ' 地支相刑：夫妻宫相刑，相处中易互相消耗、彼此挑剔，需学会换位思考。');
      cautions.push('夫妻宫相刑：避免用“为你好”的方式施压，多尊重对方的选择与边界。');
    } else {
      d2 = dim('夫妻宫', 'palace', 14, 25, '平和',
        pairZhi + ' 无直接刑冲合害：夫妻宫平和，婚姻基础稳定，幸福与否更多在于共同经营。');
    }
    dims.push(d2);

    // -------- 3. 年柱生肖（15 分）--------
    const yrels = C.branchRelations(aYear.zhi, bYear.zhi);
    const yrel = pickRelation(yrels, ['六合', '三合', '六冲', '六害', '相刑', '比和'], '无');
    const pairY = '生肖 ' + aYear.zhi + '(' + a.zodiac + ') × ' + bYear.zhi + '(' + b.zodiac + ')';
    const ymap = {
      六合: [15, '六合', pairY + ' 生肖六合：根基相合，长辈与家庭层面易得祝福。'],
      三合: [13, '三合', pairY + ' 生肖三合：三观与家庭背景契合，利于共同经营家庭。'],
      比和: [10, '同气', pairY + ' 生肖同支：性情相近、容易理解彼此，但需防争执时互不相让。'],
      无: [8, '平和', pairY + ' 生肖无冲合：根基平和，无先天的生肖冲突。'],
      相刑: [5, '相刑', pairY + ' 生肖相刑：家庭层面可能有些口舌心结，宜多沟通化解。'],
      六害: [5, '六害', pairY + ' 生肖相害：传统上认为易有外人挑拨或小误会，双方需坚定信任。'],
      六冲: [4, '六冲', pairY + ' 生肖相冲：传统合婚视为根基不稳，彼此家庭观念可能差异较大，需要更多包容。'],
    };
    const ym = ymap[yrel];
    const d3 = dim('生肖年支', 'zodiac', ym[0], 15, ym[1], ym[2]);
    if (yrel === '六合') strengths.push('生肖六合：根基相合，易得双方家庭与长辈祝福。');
    else if (yrel === '三合') strengths.push('生肖三合：家庭观念契合，利于共同经营生活。');
    if (yrel === '六冲' || yrel === '六害' || yrel === '相刑') {
      cautions.push('生肖' + yrel + '：传统合婚较忌，但仅看年支较片面，可把重点放在日柱与五行互补上，用后天相处化解。');
    }
    dims.push(d3);

    // -------- 4. 五行互补（25 分）--------
    function share(src, dst) {
      return GX.pySum(dst.favorable.map((e) => src.percents[e] || 0.0)) / 100.0;
    }
    const a2b = share(a, b); // B 的五行中有多少是 A 的喜用（A 从 B 处受益）
    const b2a = share(b, a);
    const comp = (a2b + b2a) / 2.0;
    const compScore = Math.min(25.0, 25.0 * comp * 1.25);
    let d4;
    if (compScore >= 19) {
      d4 = dim('五行互补', 'elements', compScore, 25, '高度互补',
        b.name + '的命局中约 ' + GX.fmtFixed0(b2a * 100) + '% 的力量是' + a.name + '的喜用五行，' + a.name + '的命局中约 ' +
        GX.fmtFixed0(a2b * 100) + '% 是' + b.name + '的喜用——双方五行高度互补，在一起能彼此成就。');
      strengths.push('五行高度互补：对方命局恰好补足你的喜用，久处能彼此滋养、运势互助。');
    } else if (compScore >= 13) {
      d4 = dim('五行互补', 'elements', compScore, 25, '较好互补',
        b.name + '约 ' + GX.fmtFixed0(b2a * 100) + '% 的力量是' + a.name + '的喜用，' + a.name + '约 ' + GX.fmtFixed0(a2b * 100) +
        '% 为' + b.name + '的喜用——五行互补较好，相处中能互相补位。');
    } else if (compScore >= 8) {
      d4 = dim('五行互补', 'elements', compScore, 25, '一般互补',
        b.name + '约 ' + GX.fmtFixed0(b2a * 100) + '% 的力量为' + a.name + '的喜用，' + a.name + '约 ' + GX.fmtFixed0(a2b * 100) +
        '% 为' + b.name + '的喜用——五行互补一般，更多需要性格上的理解与迁就。');
    } else {
      d4 = dim('五行互补', 'elements', compScore, 25, '互补较弱',
        a.name + '与' + b.name + '的喜用五行重合度较低（约 ' + GX.fmtFixed0(comp * 100) + '%），双方偏旺的五行未必是对方所需，相处需多些包容与独立空间。');
      cautions.push('五行互补偏弱：与其勉强改变对方，不如各自保留兴趣爱好与成长空间，反而更长久。');
    }
    if (a.strongest === b.strongest) {
      d4.text += '两人同为「' + a.strongest + '」最旺，气息相投，但也容易在同一问题上一起钻牛角尖。';
      cautions.push('两人五行同旺「' + a.strongest + '」：优点相似、短板也相似，宜刻意互补分工。');
    }
    dims.push(d4);

    // -------- 5. 配偶星（10 分）--------
    function spousePts(br) {
      const s = br.spouse_star_score;
      if (s <= 0) return [2.0, '不显'];
      return [Math.min(5.0, 2.5 + s * 1.0), '显现'];
    }
    const ptsA = spousePts(a), ptsB = spousePts(b);
    const bothStar = ptsA[1] === '显现' && ptsB[1] === '显现';
    const d5 = dim('配偶星', 'spouse_star', ptsA[0] + ptsB[0], 10, bothStar ? '双方皆显' : '一方不显',
      a.name + '（' + a.gender_label + '）以「' + a.spouse_star + '」为配偶星，力量' + (ptsA[1] === '显现' ? '显现' : '不显') + '；' +
      b.name + '（' + b.gender_label + '）以「' + b.spouse_star + '」为配偶星，力量' + (ptsB[1] === '显现' ? '显现' : '不显') + '。' +
      (bothStar
        ? '双方配偶星皆现，重感情、有责任感，对婚姻的期待清晰。'
        : '一方或双方配偶星不显，缘分更要靠主动争取与经营。'));
    if (bothStar) {
      strengths.push('双方配偶星皆现：重感情、有责任感，对婚姻的期待清晰。');
    }
    dims.push(d5);

    const total = GX.pyRound(GX.pySum(dims.map((d) => d.score)), 1);
    let rating = null, ratingText = null;
    for (const row of T.MATCH_RATINGS) {
      if (total >= row[0]) { rating = row[1]; ratingText = row[2]; break; }
    }

    if (!strengths.length) {
      strengths.push('两人之间没有明显硬伤，整体属于平稳相处的组合，感情靠日常点滴积累。');
    }

    if (total >= 58 && !advice.length) {
      advice.push('多创造共同回忆（旅行、共同爱好），让感情在柴米油盐之外保持新鲜感。');
      advice.push('尊重彼此的原生家庭与生活习惯，重大规划（购房、育儿、财务）提前商量。');
    } else if (total < 58) {
      advice.push('先深入了解彼此的三观与生活节奏，不急于做重大决定，时间会给出答案。');
      advice.push('把分歧摊开来说，建立“不翻旧账、不冷战”的沟通规则。');
    }
    if (total >= 45 && total < 85) {
      advice.push('可多与双方长辈朋友相处，获得身边人的祝福与支持会让关系更稳固。');
    }

    const good = dims.filter((d) => d.percent >= 80).map((d) => d.name + '·' + d.label);
    const weak = dims.filter((d) => d.percent < 50).map((d) => d.name + '·' + d.label);
    const summary = a.name + ' 与 ' + b.name + ' 合婚得分 ' + total.toFixed(1) + ' 分，评级「' + rating + '」。核心契合点为' +
      (good.length ? good.join('、') : '整体平稳') + '，主要磨合点在' + (weak.length ? weak.join('、') : '无明显硬伤') + '。';

    return {
      a: a,
      b: b,
      score: total,
      rating: rating,
      rating_text: ratingText,
      dimensions: dims,
      strengths: strengths,
      cautions: cautions,
      advice: advice,
      summary: summary,
    };
  }

  GX.analyzeSingle = analyzeSingle;
  GX.analyzePair = analyzePair;
})(globalThis.GX = globalThis.GX || {});
