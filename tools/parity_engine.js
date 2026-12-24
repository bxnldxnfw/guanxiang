/* 引擎对拍（JS 侧）：批量执行前端引擎，输出 JSON 供 Python 比对
   用法：node tools/parity_engine.js <cases.json> <out.json> */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
['data.js', 'constants.js', 'astro.js', 'bazi.js', 'liuyao.js', 'marriage.js'].forEach((f) => {
  const p = path.join(ROOT, 'public/js', f);
  if (fs.existsSync(p)) require(p);
});
const G = globalThis.GX;
const inp = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const nowDate = new Date(inp.nowYear, 6, 1, 12, 0, 0);

function run(fn) {
  try {
    return { ok: true, data: fn() };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

const out = {
  bazi: (inp.bazi || []).map((c) => run(() => G.computeBazi(c, nowDate))),
  liuyao: (inp.liuyao || []).map((c) => run(() => G.castLiuyao(c))),
  single: (inp.single || []).map((c) => run(() => G.analyzeSingle(c, nowDate))),
  pair: (inp.pair || []).map((c) => run(() => G.analyzePair(c.a, c.b, nowDate))),
};
fs.writeFileSync(process.argv[3], JSON.stringify(out));
