/* 历法对拍（JS 侧）：读取 cases JSON，输出 astro.js 推算结果供 Python 比对
   用法：node tools/parity_astro.js <cases.json> <out.json> */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
require(path.join(ROOT, 'public/js/data.js'));
require(path.join(ROOT, 'public/js/constants.js'));
require(path.join(ROOT, 'public/js/astro.js'));

const GX = globalThis.GX;
const cases = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = cases.map((c) => {
  try {
    const ch = GX.Astro.chartOfSolar(c.y, c.mo, c.d, c.h, c.mi, c.s, c.gender);
    return {
      ok: true,
      pillars: ch.pillars.map((p) => ({ gz: p.gz, nayin: p.nayin, dishi: p.dishi, xunkong: p.xunkong })),
      taiYuan: ch.taiYuan, mingGong: ch.mingGong, shengGong: ch.shengGong,
      lunar: {
        year: ch.lunar.lunarYear, month: ch.lunar.lunarMonth, day: ch.lunar.lunarDay,
        yearGZ: ch.lunar.yearGZ, monthCN: ch.lunar.monthCN, dayCN: ch.lunar.dayCN,
        zodiac: ch.lunar.zodiac, timeZhi: ch.timeZhi,
      },
      yun: {
        forward: ch.yun.forward, startYear: ch.yun.startYear, startMonth: ch.yun.startMonth,
        startDay: ch.yun.startDay, startSolar: ch.yun.startSolar,
        dayun: ch.yun.dayun.map((x) => ({ gz: x.gz, startYear: x.startYear, endYear: x.endYear, startAge: x.startAge, endAge: x.endAge })),
      },
    };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
