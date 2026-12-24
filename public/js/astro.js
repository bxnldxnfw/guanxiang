/* ==========================================================================
   观象 · 历法核心（纯前端离线推算，不依赖任何外部库）
   - 农历 ↔ 公历：基于 data.js 中由 lunar_python 预计算的农历年表（1900–2100）
   - 四柱：以节气交接时刻定年月柱（与子平八字一致），日柱按公历日推算；
     晚子时（23 点）日柱仍算当天、时干按次日日干起（八字流派 2）
   - 大运 / 起运 / 流年、纳音、地势、胎元、命宫、身宫、旬空
   数据：data.js（GX.JIE / GX.LUNAR / GX.NAYIN / GX.MONTH_CN / GX.DAY_CN / GX.ZODIAC）
   ========================================================================== */
(function (GX) {
  'use strict';

  const C = GX.C;
  const STEMS = C.STEMS, BRANCHES = C.BRANCHES;
  const DAY_MS = 86400000;
  const EPOCH_JDN = 2440588; // 1970-01-01 的儒略日数

  const JIAZI = [];
  for (let i = 0; i < 60; i++) JIAZI.push(STEMS[i % 10] + BRANCHES[i % 12]);

  const INVALID_LUNAR = '无效的农历日期：该月可能没有三十日，或该年该月并无闰月';
  const INVALID_SOLAR = '无效的公历日期：请检查年月日是否正确';

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) {
    return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  /** 公历日 → 日序数（1970-01-01 为 0） */
  function dayNum(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); }
  /** 日序数 → 公历 {y, mo, d} */
  function dayFromNum(n) {
    const dt = new Date(n * DAY_MS);
    return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  /** 民用钟表时间 → 自 1970-01-01 00:00 起的秒数 */
  function secs(y, mo, d, h, mi, s) {
    return dayNum(y, mo, d) * 86400 + h * 3600 + mi * 60 + s;
  }
  /** 秒数 → {y, mo, d, h, mi, s, dn} */
  function decodeSecs(total) {
    const dn = Math.floor(total / 86400);
    let rem = total - dn * 86400;
    const h = Math.floor(rem / 3600); rem -= h * 3600;
    const mi = Math.floor(rem / 60); rem -= mi * 60;
    const dd = dayFromNum(dn);
    return { y: dd.y, mo: dd.mo, d: dd.d, h: h, mi: mi, s: rem, dn: dn };
  }

  function gzIndexOf(ganIdx, zhiIdx) {
    for (let i = 0; i < 60; i++) if (i % 10 === ganIdx && i % 12 === zhiIdx) return i;
    return -1;
  }
  function xunKongOf(gzIdx) {
    const start = Math.floor(gzIdx / 10) * 10;
    return BRANCHES[(start + 10) % 12] + BRANCHES[(start + 11) % 12];
  }

  // --------------------------------------------------------------------------
  // 节令交接时刻
  // --------------------------------------------------------------------------
  // JIE 列顺序：0 小寒(1月) 1 立春(2月) 2 惊蛰 3 清明 4 立夏 5 芒种 6 小暑 7 立秋 8 白露 9 寒露 10 立冬 11 大雪(12月)
  function jieSec(y, k) {
    const row = GX.JIE[y - GX.JIE_BASE_YEAR];
    if (!row) throw new Error('年份超出历法数据支持范围（1899–2101）');
    return row[k];
  }

  // --------------------------------------------------------------------------
  // 农历年表
  // --------------------------------------------------------------------------
  function lunarEntry(ly) {
    const e = GX.LUNAR[ly - GX.LUNAR_BASE_YEAR];
    if (!e) throw new Error('年份超出农历数据支持范围（1899–2100）');
    return e;
  }
  const LUNAR_MIN = GX.LUNAR_BASE_YEAR;                                   // 1899
  const LUNAR_MAX = GX.LUNAR_BASE_YEAR + GX.LUNAR.length - 1;             // 2100

  /** 公历 → 农历（以正月初一为岁首） */
  function solarToLunar(y, mo, d) {
    const dn = dayNum(y, mo, d);
    // 先估计农历年：正月总在公历 1–2 月
    let ly = Math.max(LUNAR_MIN, Math.min(LUNAR_MAX, y));
    while (ly > LUNAR_MIN && dn < lunarEntry(ly)[0]) ly--;
    while (ly < LUNAR_MAX && dn >= lunarEntry(ly + 1)[0]) ly++;
    const entry = lunarEntry(ly);
    const startDay = entry[0], leap = entry[1], lengths = entry[2];
    let off = dn - startDay;
    let k = 0;
    for (let mm = 1; mm <= 12; mm++) {
      if (off < lengths[k]) {
        return lunarResult(ly, mm, false, off + 1);
      }
      off -= lengths[k]; k++;
      if (leap === mm) {
        if (off < lengths[k]) {
          return lunarResult(ly, mm, true, off + 1);
        }
        off -= lengths[k]; k++;
      }
    }
    throw new Error('农历年表数据异常');
  }

  function lunarResult(ly, mm, isLeap, day) {
    const yGan = mod(ly - 4, 10), yZhi = mod(ly - 4, 12);
    return {
      lunarYear: ly,
      lunarMonth: isLeap ? -mm : mm,
      lunarMonthAbs: mm,
      lunarDay: day,
      isLeap: isLeap,
      yearGanIdx: yGan,
      yearZhiIdx: yZhi,
      yearGZ: STEMS[yGan] + BRANCHES[yZhi],
      yearZhi: BRANCHES[yZhi],
      monthCN: (isLeap ? '闰' : '') + GX.MONTH_CN[mm - 1],
      dayCN: GX.DAY_CN[day - 1],
      zodiac: GX.ZODIAC[yZhi],
    };
  }

  /** 农历 → 公历 {y, mo, d}；非法日期抛出错误 */
  function lunarToSolar(ly, m, d, isLeap) {
    if (ly < LUNAR_MIN || ly > LUNAR_MAX) throw new Error(INVALID_LUNAR);
    const entry = GX.LUNAR[ly - GX.LUNAR_BASE_YEAR];
    const startDay = entry[0], leap = entry[1], lengths = entry[2];
    if (!(m >= 1 && m <= 12)) throw new Error(INVALID_LUNAR);
    if (isLeap && leap !== m) throw new Error(INVALID_LUNAR);
    let cum = 0, k = 0;
    for (let mm = 1; mm <= 12; mm++) {
      if (mm === m && !isLeap) {
        if (!(d >= 1 && d <= lengths[k])) throw new Error(INVALID_LUNAR);
        return dayFromNum(startDay + cum + d - 1);
      }
      cum += lengths[k]; k++;
      if (leap === mm) {
        if (mm === m && isLeap) {
          if (!(d >= 1 && d <= lengths[k])) throw new Error(INVALID_LUNAR);
          return dayFromNum(startDay + cum + d - 1);
        }
        cum += lengths[k]; k++;
      }
    }
    throw new Error(INVALID_LUNAR);
  }

  /** 时刻 → 时辰地支序号（23:00–00:59 为子时 0） */
  function timeZhiIndex(hour, minute) {
    const hm = pad2(hour) + ':' + pad2(minute || 0);
    if (hour === 23) return 0;
    if (hm < '01:00' || hour === 0) return 0;
    return Math.min(11, Math.floor((hour + 1) / 2));
  }

  // --------------------------------------------------------------------------
  // 四柱、大运
  // --------------------------------------------------------------------------
  const CS_OFFSET = { 甲: 1, 丙: 10, 戊: 10, 庚: 7, 壬: 4, 乙: 6, 丁: 9, 己: 9, 辛: 0, 癸: 3 };
  const MONTH_ZHI = ['', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];
  function dishiOf(dayGan, dayGanIdx, zhiIdx) {
    let idx = CS_OFFSET[dayGan] + (dayGanIdx % 2 === 0 ? zhiIdx : -zhiIdx);
    idx = mod(idx, 12);
    return C.DISHI[idx];
  }

  /** 由公历时刻推算：四柱、纳音、地势、旬空、胎元、命宫、身宫、大运 */
  function chartOfSolar(y, mo, d, hour, minute, second, gender) {
    const total = secs(y, mo, d, hour, minute, second || 0);

    // -------- 年柱：以立春交接时刻为界 --------
    const lichun = jieSec(y, 1);
    const bzYear = total >= lichun ? y : y - 1;
    const yGan = mod(bzYear - 4, 10);
    const yZhi = mod(bzYear - 4, 12);

    // -------- 月柱：以十二节交接时刻为界 --------
    // mfl: 距寅月的月序（0=寅月 … 10=子月 11=丑月）
    let mfl;
    if (total >= lichun) {
      mfl = 0;
      for (let k = 2; k <= 11; k++) if (total >= jieSec(y, k)) mfl = k - 1;
    } else {
      mfl = total >= jieSec(y, 0) ? 11 : 10;
    }
    const mZhi = (mfl + 2) % 12;
    const mGan = (mfl + (yGan % 5) * 2 + 2) % 10;

    // -------- 日柱：公历日序推算（晚子时日柱仍算当天） --------
    const jdn = dayNum(y, mo, d) + EPOCH_JDN;
    const dOff = jdn - 11;
    const dayGanIdx = mod(dOff, 10);
    const dayZhiIdx = mod(dOff, 12);

    // -------- 时柱：晚子时（23 点）时干按次日日干起 --------
    const tZhiIdx = timeZhiIndex(hour, minute);
    const hourGanIdx = (dayGanIdx + (hour === 23 ? 1 : 0)) % 10;
    const tGan = (hourGanIdx % 5 * 2 + tZhiIdx) % 10;

    const dayGan = STEMS[dayGanIdx];
    const defs = [
      ['year', yGan, yZhi],
      ['month', mGan, mZhi],
      ['day', dayGanIdx, dayZhiIdx],
      ['time', tGan, tZhiIdx],
    ];
    const pillars = defs.map((it) => {
      const key = it[0], ganIdx = it[1], zhiIdx = it[2];
      const gzIdx = gzIndexOf(ganIdx, zhiIdx);
      return {
        key: key,
        ganIdx: ganIdx, zhiIdx: zhiIdx, gzIdx: gzIdx,
        gan: STEMS[ganIdx], zhi: BRANCHES[zhiIdx],
        gz: STEMS[ganIdx] + BRANCHES[zhiIdx],
        nayin: GX.NAYIN[gzIdx], // data.js 中为 60 甲子逐项纳音表
        dishi: dishiOf(dayGan, dayGanIdx, zhiIdx),
        xunkong: xunKongOf(gzIdx),
      };
    });

    // -------- 胎元 / 命宫 / 身宫 --------
    const taiYuan = STEMS[(mGan + 1) % 10] + BRANCHES[(mZhi + 3) % 12];
    const mZi = MONTH_ZHI.indexOf(BRANCHES[mZhi]);          // 1..12
    const tZiMonth = MONTH_ZHI.indexOf(BRANCHES[tZhiIdx]);  // 1..12
    let mgOff = mZi + tZiMonth;
    mgOff = mgOff >= 14 ? 26 - mgOff : 14 - mgOff;
    let mgGan = (yGan + 1) * 2 + mgOff;
    while (mgGan > 10) mgGan -= 10;
    const mingGong = STEMS[mgGan - 1] + MONTH_ZHI[mgOff];

    const tZiZhi = tZhiIdx + 1; // 子=1 … 亥=12
    let sgOff = mZi + tZiZhi;
    if (sgOff > 12) sgOff -= 12;
    let sgGan = (yGan + 1) * 2 + sgOff;
    while (sgGan > 10) sgGan -= 10;
    const shengGong = STEMS[sgGan - 1] + MONTH_ZHI[sgOff];

    // -------- 起运与大运（顺逆、时辰折算） --------
    const lunar = solarToLunar(y, mo, d);
    const birthSol = { y: y, mo: mo, d: d, h: hour, mi: minute, s: second || 0, dn: dayNum(y, mo, d) };
    const cands = [jieSec(y - 1, 11)];
    for (let k = 0; k < 12; k++) cands.push(jieSec(y, k));
    cands.push(jieSec(y + 1, 0));
    let prevJie = null, nextJie = null;
    for (const c of cands) {
      if (c <= total && (prevJie === null || c > prevJie)) prevJie = c;
      if (c > total && (nextJie === null || c < nextJie)) nextJie = c;
    }
    if (prevJie === null || nextJie === null) throw new Error('节气数据不足，无法起运');
    let prevJieD = null, nextJieD = null;
    for (const c of cands) {
      if (c === prevJie) prevJieD = decodeSecs(c);
      if (c === nextJie) nextJieD = decodeSecs(c);
    }

    const forward = ((yGan % 2 === 0) && gender === 'male') || ((yGan % 2 !== 0) && gender === 'female');
    const startSol = forward ? birthSol : prevJieD;
    const endSol = forward ? nextJieD : birthSol;
    const zhiIdxSp = (s) => (s.h === 23 ? 11 : timeZhiIndex(s.h, s.mi));
    let hourDiff = zhiIdxSp(endSol) - zhiIdxSp(startSol);
    let dayDiff = endSol.dn - startSol.dn;
    if (hourDiff < 0) { hourDiff += 12; dayDiff -= 1; }
    const monthDiff = Math.floor(hourDiff * 10 / 30);
    let yunMonth = dayDiff * 4 + monthDiff;
    const yunDay = hourDiff * 10 - monthDiff * 30;
    const yunYear = Math.floor(yunMonth / 12);
    yunMonth -= yunYear * 12;

    // 起运的阳历日期：出生时刻依次后推 N 年 N 月 N 天
    function addYears(s, n) {
      const yy = s.y + n;
      let dd = s.d;
      if (s.mo === 2 && dd > 28 && !isLeapYear(yy)) dd = 28;
      return { y: yy, mo: s.mo, d: dd, h: s.h, mi: s.mi, s: s.s };
    }
    function addMonths(s, n) {
      const t = s.y * 12 + (s.mo - 1) + n;
      const yy = Math.floor(t / 12);
      const mm = (t - yy * 12) + 1;
      const dd = Math.min(s.d, daysInMonth(yy, mm));
      return { y: yy, mo: mm, d: dd, h: s.h, mi: s.mi, s: s.s };
    }
    function addDays(s, n) {
      const dd = dayFromNum(dayNum(s.y, s.mo, s.d) + n);
      return { y: dd.y, mo: dd.mo, d: dd.d, h: s.h, mi: s.mi, s: s.s };
    }
    const yunStart = addDays(addMonths(addYears(birthSol, yunYear), yunMonth), yunDay);
    const startY = yunStart.y;
    const mGzIdx = gzIndexOf(mGan, mZhi);
    const dayun = [];
    for (let k = 1; k <= 9; k++) {
      const idx = mod(mGzIdx + (forward ? k : -k), 60);
      const startYear = startY + (k - 1) * 10;
      const startAge = startYear - y + 1;
      dayun.push({
        index: k,
        gzIdx: idx,
        gz: JIAZI[idx],
        gan: STEMS[idx % 10],
        zhi: BRANCHES[idx % 12],
        startYear: startYear,
        endYear: startYear + 9,
        startAge: startAge,
        endAge: startAge + 9,
      });
    }

    return {
      lunar: lunar,
      timeZhiIdx: tZhiIdx,
      timeZhi: BRANCHES[tZhiIdx],
      pillars: pillars,
      bzYear: bzYear,
      yearGanIdxExact: yGan,
      monthZhiIdx: mZhi,
      taiYuan: taiYuan,
      mingGong: mingGong,
      shengGong: shengGong,
      yun: {
        forward: forward,
        startYear: yunYear,
        startMonth: yunMonth,
        startDay: yunDay,
        startSolar: yunStart.y + '-' + pad2(yunStart.mo) + '-' + pad2(yunStart.d),
        dayun: dayun,
      },
    };
  }

  GX.Astro = {
    pad2, mod, isLeapYear, daysInMonth, dayNum, dayFromNum, secs, decodeSecs,
    jieSec, solarToLunar, lunarToSolar, timeZhiIndex, chartOfSolar,
    gzIndexOf, xunKongOf, JIAZI, INVALID_LUNAR, INVALID_SOLAR,
  };
})(globalThis.GX = globalThis.GX || {});
