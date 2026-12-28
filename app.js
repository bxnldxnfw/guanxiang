/* ==========================================================================
   观象 · 命理推演 —— 前端交互（原生 JS，无依赖）
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  const state = { meta: null };

  // ------------------------------------------------------------------------
  // 通用工具
  // ------------------------------------------------------------------------
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // 纯前端本地推演：所有排盘、起卦、合婚都在浏览器内由规则引擎即时完成，无需任何后端服务。
  // 为保持各模块调用方式统一，仍沿用 api(path, body) 的异步接口形式。
  const API_ROUTES = {
    '/api/bazi': (b) => window.GX.computeBazi(b),
    '/api/liuyao/cast': (b) => window.GX.castLiuyao(b),
    '/api/marriage/single': (b) => window.GX.analyzeSingle(b),
    '/api/marriage/pair': (b) => window.GX.analyzePair(b.a, b.b),
  };

  function api(path, body) {
    return new Promise((resolve, reject) => {
      // 让出一个事件循环，保证按钮 loading 态先渲染出来
      setTimeout(() => {
        try {
          const handler = API_ROUTES[path];
          if (!handler) throw new Error('未知接口：' + path);
          resolve(handler(body || {}));
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e && e.message ? e.message : e)));
        }
      }, 0);
    });
  }

  function showErr(id, msg) {
    const el = $('#' + id);
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }
  function hideErr(id) {
    const el = $('#' + id);
    if (el) el.hidden = true;
  }

  function setLoading(btn, text) {
    if (!btn) return;
    if (text) {
      btn.dataset.orig = btn.textContent;
      btn.textContent = text;
      btn.disabled = true;
    } else {
      btn.textContent = btn.dataset.orig || btn.textContent;
      btn.disabled = false;
    }
  }

  // ------------------------------------------------------------------------
  // 出生信息表单
  // ------------------------------------------------------------------------
  const HOURS = [
    [0, '早子时 00:00–00:59'], [2, '丑时 01:00–02:59'], [4, '寅时 03:00–04:59'],
    [6, '卯时 05:00–06:59'], [8, '辰时 07:00–08:59'], [10, '巳时 09:00–10:59'],
    [12, '午时 11:00–12:59'], [14, '未时 13:00–14:59'], [16, '申时 15:00–16:59'],
    [18, '酉时 17:00–18:59'], [20, '戌时 19:00–20:59'], [22, '亥时 21:00–22:59'],
    [23, '晚子时 23:00–23:59'],
  ];
  const MONTH_LABELS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];

  function profileFormHTML(prefix, d) {
    d = d || {};
    const gender = d.gender || 'male';
    const calendar = d.calendar || 'solar';
    const year = d.year || 1995, month = d.month || 8, day = d.day || 15, hour = d.hour == null ? 12 : d.hour;
    let yearOpts = '';
    for (let y = 2030; y >= 1920; y--) yearOpts += `<option value="${y}"${y === year ? ' selected' : ''}>${y}年</option>`;
    let dayOpts = '';
    for (let i = 1; i <= (calendar === 'lunar' ? 30 : 31); i++) dayOpts += `<option value="${i}"${i === day ? ' selected' : ''}>${i}日</option>`;
    const monthOpts = MONTH_LABELS.map((m, i) => `<option value="${i + 1}"${i + 1 === month ? ' selected' : ''}>${m}</option>`).join('');
    const hourOpts = HOURS.map(([v, l]) => `<option value="${v}"${v === hour ? ' selected' : ''}>${l}</option>`).join('');
    const sp = d.compact
      ? { name: 'span-6', gender: 'span-3', calendar: 'span-3', date: 'span-7', hour: 'span-5' }
      : { name: 'span-4', gender: 'span-4', calendar: 'span-4', date: 'span-6', hour: 'span-6' };
    return `
    <div class="profile-form ${calendar === 'lunar' ? 'lunar' : ''}" data-prefix="${prefix}">
      <div class="form-grid">
        <div class="field ${sp.name}"><label>姓名（选填）</label><input type="text" data-f="name" maxlength="12" placeholder="${d.placeholderName || '无名氏'}" value="${esc(d.name || '')}"></div>
        <div class="field ${sp.gender}"><label>性别</label><div class="seg" data-f="gender" data-value="${gender}">
          <button type="button" data-value="male" class="${gender === 'male' ? 'active' : ''}">男</button>
          <button type="button" data-value="female" class="${gender === 'female' ? 'active' : ''}">女</button></div></div>
        <div class="field ${sp.calendar}"><label>历法</label><div class="seg" data-f="calendar" data-value="${calendar}">
          <button type="button" data-value="solar" class="${calendar === 'solar' ? 'active' : ''}">公历</button>
          <button type="button" data-value="lunar" class="${calendar === 'lunar' ? 'active' : ''}">农历</button></div></div>
        <div class="field ${sp.date}"><label>出生日期</label>
          <div class="date-group">
            <select data-f="year" aria-label="年">${yearOpts}</select>
            <select data-f="month" aria-label="月">${monthOpts}</select>
            <select data-f="day" aria-label="日">${dayOpts}</select>
          </div>
          <label class="check-inline lunar-only"><input type="checkbox" data-f="is_leap"${d.is_leap ? ' checked' : ''}> 该月为闰月</label>
        </div>
        <div class="field ${sp.hour}"><label>出生时辰</label><select data-f="hour" aria-label="时辰">${hourOpts}</select></div>
      </div>
    </div>`;
  }

  function setSeg(seg, val) {
    if (!seg || !val) return;
    seg.dataset.value = val;
    $$('button', seg).forEach((b) => b.classList.toggle('active', b.dataset.value === val));
  }

  function onCalendarChange(seg) {
    const root = seg.closest('.profile-form');
    if (!root) return;
    const lunar = seg.dataset.value === 'lunar';
    root.classList.toggle('lunar', lunar);
    const daySel = $('[data-f="day"]', root);
    const cur = +daySel.value;
    const max = lunar ? 30 : 31;
    const has31 = daySel.querySelector('option[value="31"]');
    if (lunar && has31) {
      has31.remove();
    } else if (!lunar && !has31) {
      const opt = document.createElement('option');
      opt.value = '31'; opt.textContent = '31日';
      daySel.appendChild(opt);
    }
    if (cur > max) daySel.value = String(max);
  }

  function readProfile(prefix) {
    const root = $(`.profile-form[data-prefix="${prefix}"]`);
    const get = (f) => $('[data-f="' + f + '"]', root);
    const activeVal = (f) => $('button.active', get(f)).dataset.value;
    const calendar = activeVal('calendar');
    return {
      name: get('name').value.trim(),
      gender: activeVal('gender'),
      calendar,
      year: +get('year').value,
      month: +get('month').value,
      day: +get('day').value,
      hour: +get('hour').value,
      minute: 30,
      is_leap: calendar === 'lunar' && get('is_leap').checked,
    };
  }

  function fillProfile(prefix, d) {
    const root = $(`.profile-form[data-prefix="${prefix}"]`);
    if (!root) return;
    const get = (f) => $('[data-f="' + f + '"]', root);
    get('name').value = d.name || '';
    setSeg(get('gender'), d.gender || 'male');
    const calSeg = get('calendar');
    setSeg(calSeg, d.calendar || 'solar');
    onCalendarChange(calSeg);
    get('year').value = String(d.year);
    get('month').value = String(d.month);
    get('day').value = String(d.day);
    get('hour').value = String(d.hour == null ? 12 : d.hour);
    get('is_leap').checked = !!d.is_leap;
  }

  // 全局事件：分段按钮、历法切换、示例填充、标签页
  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const segBtn = e.target.closest('.seg button');
      if (segBtn) {
        const seg = segBtn.parentElement;
        $$('button', seg).forEach((b) => b.classList.toggle('active', b === segBtn));
        seg.dataset.value = segBtn.dataset.value;
        if (seg.dataset.f === 'calendar') onCalendarChange(seg);
        return;
      }
      const sample = e.target.closest('[data-sample]');
      if (sample) {
        const k = sample.dataset.sample;
        if (k === 'bazi') fillProfile('bazi', { name: '示例', gender: 'male', calendar: 'solar', year: 1995, month: 8, day: 15, hour: 14 });
        if (k === 'single') fillProfile('single', { name: '小雅', gender: 'female', calendar: 'solar', year: 1996, month: 5, day: 20, hour: 10 });
        if (k === 'pair') {
          fillProfile('a', { name: '阿明', gender: 'male', calendar: 'solar', year: 1994, month: 3, day: 8, hour: 8 });
          fillProfile('b', { name: '小雅', gender: 'female', calendar: 'solar', year: 1996, month: 5, day: 20, hour: 10 });
        }
        return;
      }
      const tab = e.target.closest('[data-tab]');
      if (tab) { switchTab(tab.dataset.tab); return; }
      const link = e.target.closest('[data-tab-link]');
      if (link) { e.preventDefault(); switchTab(link.dataset.tabLink); }
    });
  }

  function switchTab(name) {
    $$('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + name));
    try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========================================================================
  // 壹 · 八字排盘
  // ========================================================================
  function initBazi() {
    $('#bazi-form').innerHTML = profileFormHTML('bazi', { year: 1995, month: 8, day: 15, hour: 14 }) + `
      <div class="form-actions">
        <button class="btn-primary" id="bazi-submit" type="button">开始排盘</button>
        <button class="btn-ghost" type="button" data-sample="bazi">填入示例</button>
        <span class="muted small">支持公历 / 农历；四柱以节气定月柱，大运按年干阴阳与性别顺逆排定。</span>
      </div>
      <div class="form-error" id="bazi-error" hidden></div>`;
    $('#bazi-submit').addEventListener('click', submitBazi);
  }

  async function submitBazi() {
    hideErr('bazi-error');
    const btn = $('#bazi-submit');
    setLoading(btn, '排盘中…');
    const zone = $('#bazi-result');
    zone.innerHTML = `<div class="card"><div class="loading-block"><span class="spinner"></span>推演命盘</div></div>`;
    try {
      const r = await api('/api/bazi', readProfile('bazi'));
      renderBazi(r);
      zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      zone.innerHTML = '';
      showErr('bazi-error', e.message);
    } finally {
      setLoading(btn, null);
    }
  }

  function renderBazi(r) {
    const p = r.profile, dm = r.day_master, el = r.elements, ss = r.shishen, fv = r.favor, lk = r.luck;
    const EL_ORDER = ['木', '火', '土', '金', '水'];

    const banner = `
      <div class="result-banner">
        <div class="who"><span class="seal sm">命</span><strong>${esc(p.name)}</strong>
          <span>${p.gender_label} · ${p.solar} 出生 · 农历${p.lunar} · 属${p.zodiac}</span></div>
        <div class="tags">
          <span class="tag-b hot">日主 ${dm.gan}${dm.element}</span>
          <span class="tag-b">${dm.strength}</span>
          <span class="tag-b">喜 ${fv.favorable.join(' ')}</span>
        </div>
      </div>`;

    const pillarCells = (render) => r.pillars.map((x) => `<div class="pc ${x.key === 'day' ? 'day-col' : ''}">${render(x)}</div>`).join('');

    const pillars = `
      <div class="card flush pillars-wrap">
        <div class="pillars">
          <div class="pl"></div>
          ${r.pillars.map((x) => `<div class="ph ${x.key === 'day' ? 'day-col' : ''}">${x.label}${x.key === 'day' ? '<small>日主所在</small>' : ''}</div>`).join('')}
          <div class="pl">十神</div>
          ${pillarCells((x) => `<span class="shishen ${x.key === 'day' ? 'is-day' : ''}">${x.shishen}</span>`)}
          <div class="pl">天干</div>
          ${pillarCells((x) => `<div class="big-char el-${x.gan_element}">${x.gan}</div><div class="char-meta"><span class="el-${x.gan_element}">${x.gan_element}</span> · ${x.gan_yinyang}</div>`)}
          <div class="pl">地支</div>
          ${pillarCells((x) => `<div class="big-char el-${x.zhi_element}">${x.zhi}</div><div class="char-meta"><span class="el-${x.zhi_element}">${x.zhi_element}</span> · ${x.zhi_yinyang}</div>`)}
          <div class="pl">藏干</div>
          ${pillarCells((x) => x.hidden.map((h) => `<div class="hidden-item"><b class="el-${h.element}">${h.gan}</b><span class="hs-god">${h.shishen}</span></div>`).join(''))}
          <div class="pl">纳音</div>
          ${pillarCells((x) => `<span class="nayin-text">${x.nayin}</span>`)}
          <div class="pl">地势</div>
          ${pillarCells((x) => `<span class="dishi-text">${x.dishi}</span>`)}
        </div>
      </div>`;

    const bars = EL_ORDER.map((e) => `
      <div class="bar-row">
        <span class="bar-name el-${e}">${e}</span>
        <div class="bar-track"><div class="bar-fill bg-${e}" style="width:${Math.max(2, el.percents[e])}%"></div></div>
        <span class="bar-val">${el.percents[e]}%</span>
      </div>`).join('');

    const elTags = [
      `<span class="tag tag-gold">最旺 ${el.strongest} ${el.percents[el.strongest]}%</span>`,
      `<span class="tag tag-plain">最弱 ${el.weakest} ${el.percents[el.weakest]}%</span>`,
      el.missing.length
        ? el.missing.map((e) => `<span class="tag tag-bad">缺 ${e}</span>`).join('')
        : `<span class="tag tag-good">五行俱全</span>`,
    ].join('');

    const ratio = Math.min(98, Math.max(2, dm.ratio));
    const favorCard = `
      <div class="card">
        <div class="sec-title">日主旺衰与喜用</div>
        <div class="dm-head">
          <div class="dm-badge el-${dm.element}">${dm.gan}</div>
          <div>
            <div class="dm-strength">${dm.yinyang}${dm.element}日主 · ${dm.strength}</div>
            <div class="muted small">生扶日主的力量（印星 + 比劫）占比约 ${dm.ratio}%</div>
          </div>
        </div>
        <div class="gauge"><span class="gauge-pin" style="left:${ratio}%"></span></div>
        <div class="gauge-labels"><span>身弱</span><span>偏弱</span><span>偏强</span><span>身强</span></div>
        <p class="muted small" style="text-align:justify">${fv.logic}</p>
        <div class="favor-tags">
          <span class="tag tag-good">喜用：${fv.favorable.join('、')}</span>
          <span class="tag tag-bad">忌神：${fv.unfavorable.join('、')}</span>
          <span class="tag tag-gold">主喜用：${fv.primary}</span>
          ${fv.tiaohou ? `<span class="tag tag-gold">调候：${fv.tiaohou}</span>` : ''}
        </div>
        ${fv.tiaohou_note ? `<p class="muted small">${fv.tiaohou_note}</p>` : ''}
      </div>`;

    const groupOrder = ['比劫', '食伤', '财星', '官杀', '印星'];
    const maxGroup = Math.max(1, ...groupOrder.map((g) => ss.groups[g]));
    const godCells = groupOrder.map((g) => {
      const v = ss.groups[g];
      const top = g === ss.dominant_group && v > 0;
      return `<div class="god-cell ${top ? 'top' : ''}">
        <div class="g-name"><span>${g}</span>${top ? '<span class="muted small">最显</span>' : ''}</div>
        <div class="g-val">${v}</div>
        <div class="g-bar" style="width:${Math.max(4, v / maxGroup * 100)}%"></div>
      </div>`;
    }).join('');

    const godCard = `
      <div class="card">
        <div class="sec-title">十神格局 <small>天干各 1.0，地支藏干按权重累加，月令加权</small></div>
        <div class="god-grid">${godCells}</div>
        <div class="geju-line">
          <span class="geju-badge">${ss.geju}</span>
          <span class="muted small">以月令本气定格 · ${ss.note} · 最显十神「${ss.dominant}」</span>
        </div>
      </div>`;

    const readingCard = `
      <div class="card">
        <div class="sec-title">命理解读</div>
        <div class="reading-block"><h4>心性特质</h4>${r.reading.personality.map((t) => `<p>${t}</p>`).join('')}</div>
        <div class="reading-block"><h4>格局与事业</h4>${r.reading.career.map((t) => `<p>${t}</p>`).join('')}</div>
        <div class="reading-block"><h4>开运参考</h4>
          <div class="favor-tags">
            <span class="tag tag-gold">幸运色 ${r.reading.advice.color}</span>
            <span class="tag tag-gold">有利方位 ${r.reading.advice.direction}</span>
            <span class="tag tag-gold">幸运数字 ${r.reading.advice.numbers}</span>
          </div>
          <p class="muted small">以上为传统命理规则给出的参考建议，仅供文化娱乐。</p>
        </div>
      </div>`;

    const dayun = lk.dayun.map((d) => `
      <div class="dayun-card ${d.is_current ? 'current' : ''}">
        <div class="dz"><span class="el-${d.gan_element}">${d.gan}</span><span class="el-${d.zhi_element}">${d.zhi}</span></div>
        <div class="dg">${d.shishen} · ${d.zhi_shishen}</div>
        <div class="dy">${d.start_age}–${d.end_age}岁<br>${d.start_year}–${d.end_year}</div>
        <span class="rt rt-${d.rating}">${d.rating}</span>
      </div>`).join('');

    const curDayun = lk.current_index >= 0 ? lk.dayun[lk.current_index] : null;
    const liunian = (curDayun && curDayun.liunian && curDayun.liunian.length) ? curDayun.liunian : [lk.current_liunian];
    const lnChips = liunian.map((l) => `
      <span class="ln-chip ${l.is_current_year ? 'current' : ''}">
        <span class="muted">${l.year}</span><b>${l.ganzhi}</b><span class="muted">${l.shishen}</span><span class="rt rt-${l.rating}">${l.rating}</span>
      </span>`).join('');

    const luckCard = `
      <div class="card">
        <div class="sec-title">大运流年 <small>${lk.start_desc}（${lk.start_solar}）</small></div>
        <div class="luck-strip">${dayun}</div>
        <div class="liunian-block">
          <h4>${curDayun ? `当前大运「${curDayun.ganzhi}」（${curDayun.start_year}–${curDayun.end_year}）流年` : '当前流年'}</h4>
          <div class="ln-strip">${lnChips}</div>
        </div>
        <p class="muted small" style="margin-top:12px">大运/流年评级：干支五行落入喜用记为「吉」，落入忌神记为「凶」，一喜一忌为「平」。</p>
      </div>`;

    const extras = `
      <div class="card" style="padding:14px 22px">
        <div class="extras-line">
          <span>胎元 <b>${r.extras.taiyuan}</b></span>
          <span>命宫 <b>${r.extras.minggong}</b></span>
          <span>身宫 <b>${r.extras.shengong}</b></span>
          <span>日主 <b>${dm.gan}${dm.element}</b></span>
          <span>${r.reading.summary}</span>
        </div>
      </div>`;

    const elCard = `
      <div class="card">
        <div class="sec-title">五行力量 <small>天干各 1.0；地支按藏干权重 × 柱位（月令 1.6 · 日支 1.2 · 年时 1.0）</small></div>
        <div class="bars">${bars}</div>
        <div class="favor-tags" style="margin-bottom:0">${elTags}</div>
      </div>`;

    $('#bazi-result').innerHTML = `<div class="reveal">
      ${banner}
      ${pillars}
      <div class="grid-2" style="margin-bottom:18px">${elCard}${favorCard}</div>
      ${godCard}
      ${readingCard}
      ${luckCard}
      ${extras}
    </div>`;
  }

  // ========================================================================
  // 贰 · 六爻起卦
  // ========================================================================
  const LY_METHODS = [
    { v: 'coin', label: '铜钱摇卦', desc: '三枚铜钱摇六次，最经典的六爻起卦法' },
    { v: 'time', label: '时间起卦', desc: '按起卦时刻的农历年月日时推上卦、下卦与动爻' },
    { v: 'number', label: '报数起卦', desc: '心中默念所问之事，凭直觉报出三个数字' },
    { v: 'manual', label: '手动装卦', desc: '已自行摇卦？直接选择六爻的阴阳老少' },
  ];
  const LY_POS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];

  function nowLocalValue() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function initLiuyao() {
    const cats = [
      { value: 'love', label: '感情姻缘' }, { value: 'wealth', label: '财运求财' },
      { value: 'career', label: '事业工作' }, { value: 'study', label: '学业考试' },
      { value: 'health', label: '健康疾病' }, { value: 'travel', label: '出行远行' },
      { value: 'lost', label: '失物寻人' }, { value: 'general', label: '综合占问' },
    ];
    const catHTML = cats.map((c) => `<button type="button" class="cat-pill ${c.value === 'love' ? 'active' : ''}" data-cat="${c.value}">${c.label}</button>`).join('');
    const methodHTML = LY_METHODS.map((m) => `
      <button type="button" class="method-card ${m.v === 'coin' ? 'active' : ''}" data-method="${m.v}">
        <b>${m.label}</b><span>${m.desc}</span>
      </button>`).join('');
    $('#liuyao-form').innerHTML = `
      <div class="form-grid">
        <div class="field span-12"><label>所问之事（选填）</label>
          <textarea data-f="question" maxlength="120" placeholder="例：我和 TA 的感情接下来会如何发展？（一事一占，心诚则灵）"></textarea></div>
        <div class="field span-12"><label>占问类别</label><div class="cat-pills" data-f="category">${catHTML}</div></div>
        <div class="field span-4"><label>求测人性别 <span class="muted">（感情类用以定用神）</span></label>
          <div class="seg" data-f="ly-gender" data-value="female">
            <button type="button" data-value="male">男</button>
            <button type="button" data-value="female" class="active">女</button>
          </div></div>
        <div class="field span-8"><label>起卦方式</label><div class="method-grid" data-f="method">${methodHTML}</div></div>
        <div class="field span-12" data-f="method-extra"></div>
      </div>
      <div class="form-actions">
        <button class="btn-primary" id="ly-submit" type="button">起 卦</button>
        <span class="muted small" id="ly-method-hint"></span>
      </div>
      <div class="form-error" id="ly-error" hidden></div>`;

    $('#liuyao-form').addEventListener('click', (e) => {
      const pill = e.target.closest('.cat-pill');
      if (pill) {
        $$('.cat-pill', pill.parentElement).forEach((x) => x.classList.toggle('active', x === pill));
        return;
      }
      const m = e.target.closest('.method-card');
      if (m) {
        $$('.method-card', m.parentElement).forEach((x) => x.classList.toggle('active', x === m));
        updateMethodExtra();
      }
    });
    $('#ly-submit').addEventListener('click', submitLiuyao);
    updateMethodExtra();
  }

  function currentMethod() {
    const card = $('#liuyao-form .method-card.active');
    return card ? card.dataset.method : 'coin';
  }

  function updateMethodExtra() {
    const method = currentMethod();
    const box = $('#liuyao-form [data-f="method-extra"]');
    const hints = {
      coin: '点击「起卦」后，将模拟三枚铜钱自初爻至上爻连续摇六次。背为阳面、字为阴面：一背少阳，两背少阴，三背老阳（动），三字老阴（动）。',
      time: '以起卦时刻的农历年支数、月、日取上卦，加时辰数取下卦，总数除六取动爻。',
      number: '心中默念所问之事，凭第一直觉写下三个正整数（数字越大亦可，系统自动取余）。',
      manual: '按你摇出的卦，自初爻至上爻依次选择；老阳（9）、老阴（6）为动爻。',
    };
    $('#ly-method-hint').textContent = hints[method] || '';
    if (method === 'coin') {
      box.innerHTML = '';
    } else if (method === 'time') {
      box.innerHTML = `<label style="display:block;font-size:12.5px;color:var(--ink-3);letter-spacing:.12em;margin-bottom:6px">起卦时间（默认此刻）</label>
        <input type="datetime-local" data-f="ly-dt" value="${nowLocalValue()}" style="max-width:280px">`;
    } else if (method === 'number') {
      box.innerHTML = `<label style="display:block;font-size:12.5px;color:var(--ink-3);letter-spacing:.12em;margin-bottom:6px">报三个数</label>
        <div class="date-group" style="max-width:460px">
          <input type="number" min="1" max="99999" data-f="ly-n1" placeholder="数一（取上卦）">
          <input type="number" min="1" max="99999" data-f="ly-n2" placeholder="数二（取下卦）">
          <input type="number" min="1" max="99999" data-f="ly-n3" placeholder="数三（取动爻）">
        </div>`;
    } else if (method === 'manual') {
      const names = ['老阴（6）', '少阳（7）', '少阴（8）', '老阳（9）'];
      const rows = [];
      for (let pos = 6; pos >= 1; pos--) {
        rows.push(`<div style="display:flex;align-items:center;gap:10px">
          <span style="width:38px;color:var(--ink-3);font-size:13px;letter-spacing:.1em">${LY_POS[pos - 1]}</span>
          <select data-f="ly-manual" data-pos="${pos}" style="max-width:220px">
            ${[6, 7, 8, 9].map((v) => `<option value="${v}"${v === 7 ? ' selected' : ''}>${names[v - 6]}</option>`).join('')}
          </select>
        </div>`);
      }
      box.innerHTML = `<label style="display:block;font-size:12.5px;color:var(--ink-3);letter-spacing:.12em;margin-bottom:6px">六爻装卦（上爻 → 初爻）</label>
        <div class="manual-grid">${rows.join('')}</div>`;
    }
  }

  async function submitLiuyao() {
    hideErr('ly-error');
    const root = $('#liuyao-form');
    const question = $('[data-f="question"]', root).value.trim();
    const category = $('.cat-pill.active', root).dataset.cat;
    const gender = $('button.active', $('[data-f="ly-gender"]', root)).dataset.value;
    const method = currentMethod();
    const body = { question, category, gender, method };
    if (method === 'time') {
      const dtv = $('[data-f="ly-dt"]', root).value;
      if (dtv) body.dt = dtv;
    }
    if (method === 'number') {
      const nums = ['ly-n1', 'ly-n2', 'ly-n3'].map((f) => Number($(`[data-f="${f}"]`, root).value));
      if (nums.some((n) => !Number.isInteger(n) || n <= 0)) {
        showErr('ly-error', '请填写三个正整数');
        return;
      }
      body.numbers = nums;
    }
    if (method === 'manual') {
      body.manual = [1, 2, 3, 4, 5, 6].map((pos) => Number($(`[data-f="ly-manual"][data-pos="${pos}"]`, root).value));
    }
    const btn = $('#ly-submit');
    setLoading(btn, '起卦中…');
    const zone = $('#liuyao-result');
    if (method !== 'coin') {
      zone.innerHTML = `<div class="card"><div class="loading-block"><span class="spinner"></span>纳甲装卦</div></div>`;
    }
    try {
      const r = await api('/api/liuyao/cast', body);
      if (method === 'coin' && r.casting.coins) {
        await playCoins(r.casting.coins);
      }
      renderLiuyao(r);
      zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      zone.innerHTML = '';
      showErr('ly-error', e.message);
    } finally {
      setLoading(btn, null);
    }
  }

  async function playCoins(coins) {
    const zone = $('#liuyao-result');
    zone.innerHTML = `<div class="card coin-stage reveal">
      <h3>铜钱摇卦</h3>
      <div class="stage-sub">三枚铜钱，自初爻至上爻，共摇六次</div>
      <div class="coin-rows" id="coin-rows"></div>
      <div class="muted small" id="coin-step">凝神静气，心念所问之事…</div>
    </div>`;
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const rows = $('#coin-rows');
    const step = $('#coin-step');
    await sleep(480);
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      const row = document.createElement('div');
      row.className = 'coin-row';
      row.innerHTML = `<span class="cr-pos">${LY_POS[i]}</span>
        <span class="cr-coins">${c.coins.map((x) => `<span class="coin ${x === '字' ? 'zi' : ''}">${x}</span>`).join('')}</span>
        <span class="cr-name"><b>${c.name}</b>${c.moving ? ' · 动' : ''}</span>`;
      rows.appendChild(row);
      step.textContent = `第 ${i + 1} 爻 · ${LY_POS[i]}：${c.name}${c.moving ? '（动爻）' : ''}`;
      await sleep(400);
    }
    step.textContent = '六爻已成，正在纳甲装卦…';
    await sleep(420);
  }

  function yaoBox(yinyang, moving, plain) {
    const mark = moving ? `<em class="mark">${yinyang === '阳' ? '○' : '×'}</em>` : '';
    return `<span class="yao-box ${moving ? 'moving' : ''} ${plain ? 'plain' : ''}"><span class="yao ${yinyang === '阳' ? 'yang' : 'yin'}"><i></i><i></i></span>${mark}</span>`;
  }

  function renderLiuyao(r) {
    const t = r.time, b = r.ben, bn = r.bian, y = r.yongshen;
    const sealCls = (r.verdict.level === '大吉' || r.verdict.level === '吉') ? 'lv-good'
      : r.verdict.level === '中平' ? 'lv-mid' : 'lv-bad';

    const banner = `
      <div class="result-banner">
        <div class="who"><span class="seal sm">问</span><strong>${r.question ? esc(r.question) : r.category_label}</strong></div>
        <div class="tags">
          <span class="tag-b hot">${r.category_label}</span>
          ${r.gender_label ? `<span class="tag-b">${r.gender_label}测</span>` : ''}
          <span class="tag-b">${r.casting.method_label}</span>
        </div>
      </div>`;

    const strip = `
      <div class="info-strip">
        <span class="info-pill">起卦时间<b>${t.datetime}</b></span>
        <span class="info-pill">干支<b>${t.pillars.year}年 ${t.pillars.month}月 ${t.pillars.day}日 ${t.pillars.time}时</b></span>
        <span class="info-pill">月建<b>${t.month_zhi}${t.month_element}</b></span>
        <span class="info-pill">日辰<b>${t.day_ganzhi}</b></span>
        <span class="info-pill">旬空<b>${t.xunkong_text}</b></span>
      </div>`;

    const verdict = `
      <div class="card verdict-card">
        <div class="verdict-seal ${sealCls}">${r.verdict.level}</div>
        <div class="verdict-main">
          <div class="verdict-eyebrow">${r.category_label} · 卦断 <b>综合评分 ${r.verdict.score > 0 ? '+' : ''}${r.verdict.score}</b></div>
          <p class="verdict-text">${r.verdict.text}</p>
          <p class="muted small">${y.reason}</p>
        </div>
      </div>`;

    const yongPos = y.all_positions || [];
    const benRows = b.lines.slice().reverse().map((ln) => {
      const on = yongPos.indexOf(ln.pos) >= 0;
      const fu = (ln.fushen || []).map((f) => `<span class="fu-item">${f.liuqin}<br>${f.gan}${f.zhi}</span>`).join('');
      const sy = ln.shiying === '世' ? '<span class="badge-shi">世</span>' : ln.shiying === '应' ? '<span class="badge-ying">应</span>' : '';
      return `<div class="hex-row ${on ? 'on' : ''}">
        <span class="hx-shen">${ln.liushen}</span>
        <span class="hx-fu">${fu}</span>
        <span class="hx-qin">${ln.liuqin}${on ? '<span class="yong-tag">用神</span>' : ''}</span>
        <span class="hx-gz"><b>${ln.gan}${ln.zhi}</b><i class="el-${ln.element}">${ln.element}</i></span>
        <span>${yaoBox(ln.yinyang, ln.moving)}</span>
        <span class="hx-sy">${sy}</span>
      </div>`;
    }).join('');

    const benCard = `
      <div class="hex-card">
        <div class="hex-head">
          <div class="hname"><strong>${b.name}</strong><span class="hsym">${b.upper_symbol}${b.lower_symbol}</span></div>
          <div class="hmeta">
            <span>${b.palace_label} · ${b.stage}卦</span><span>世${b.shi} 应${b.ying}</span>
            ${b.is_liuhe ? '<span class="tag tag-gold">六合卦</span>' : ''}${b.is_liuchong ? '<span class="tag tag-slate">六冲卦</span>' : ''}
          </div>
        </div>
        <div class="hex-scroll"><div class="hex-grid">
          <div class="hex-colhead">六神</div><div class="hex-colhead">伏神</div><div class="hex-colhead">六亲</div>
          <div class="hex-colhead">纳甲</div><div class="hex-colhead">爻象</div><div class="hex-colhead">世应</div>
          ${benRows}
        </div></div>
      </div>`;

    let bianCard = '';
    if (bn) {
      const bianRows = bn.lines.slice().reverse().map((ln) => {
        const rels = (ln.relations || []).map((x) => {
          const cls = ['回头克', '化退神', '化墓'].indexOf(x) >= 0 ? '' : ['回头生', '化进神', '回头合'].indexOf(x) >= 0 ? 'good' : 'soft';
          return `<span class="rel-tag ${cls}">${x}</span>`;
        }).join('');
        return `<div class="hex-row ${ln.moving ? 'on' : ''}">
          <span class="hx-qin" style="flex-direction:column;gap:2px">
            <span style="${ln.moving ? '' : 'color:var(--ink-3)'}">${ln.liuqin}</span>
            ${rels ? `<span style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center">${rels}</span>` : ''}
          </span>
          <span class="hx-gz"><b style="${ln.moving ? '' : 'font-weight:400;color:var(--ink-2)'}">${ln.gan}${ln.zhi}</b><i class="el-${ln.element}">${ln.element}</i></span>
          <span>${yaoBox(ln.yinyang, false, !ln.moving)}</span>
        </div>`;
      }).join('');
      bianCard = `
        <div class="hex-card bian">
          <div class="hex-head">
            <div class="hname"><strong>${bn.name}</strong><span class="hsym">${bn.upper_symbol}${bn.lower_symbol}</span></div>
            <div class="hmeta">
              <span>${bn.palace_label} · ${bn.stage}卦</span><span>变卦</span>
              ${bn.is_liuhe ? '<span class="tag tag-gold">六合卦</span>' : ''}${bn.is_liuchong ? '<span class="tag tag-slate">六冲卦</span>' : ''}
            </div>
          </div>
          <div class="hex-scroll"><div class="hex-grid bian-grid">
            <div class="hex-colhead">六亲</div><div class="hex-colhead">纳甲</div><div class="hex-colhead">爻象</div>
            ${bianRows}
          </div></div>
        </div>`;
    } else {
      bianCard = `
        <div class="hex-card bian" style="display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:6px">
          <div class="hname"><strong style="font-size:18px;letter-spacing:.14em">静卦</strong></div>
          <p class="muted small">六爻安静，无动爻，故无变卦。<br>以本卦卦象与用神旺衰断之。</p>
        </div>`;
    }

    const guaClassic = `
      <div class="gua-classic">
        <div class="gua-line"><span class="glabel">本卦</span><span class="gname">${b.name}</span><span class="gci">「${b.guaci}」</span><span>${b.xiangyi}</span></div>
        ${bn ? `<div class="gua-line"><span class="glabel">变卦</span><span class="gname">${bn.name}</span><span>${bn.is_liuhe ? '六合卦 · ' : ''}${bn.is_liuchong ? '六冲卦 · ' : ''}${bn.xiangyi}</span></div>` : ''}
        <div class="gua-line"><span class="muted small">${r.casting.method_label}：${r.casting.detail}</span></div>
      </div>`;

    const yongCard = `
      <div class="card">
        <div class="sec-title">用神判定</div>
        <div class="kv-list">
          <div class="kv"><span class="k">用神</span><span class="v"><b>${y.liuqin}</b>${y.actual_liuqin !== y.liuqin ? `（实为${y.actual_liuqin}）` : ''}${y.is_fushen ? ' · 伏神' : ''} · 第${y.positions.join('、')}爻 ${y.gan}${y.zhi}${y.element}${y.is_shi ? ' · 临世爻' : (y.shiying === '应' ? ' · 临应爻' : '')}</span></div>
          <div class="kv"><span class="k">旺衰</span><span class="v"><b>${y.strength}</b>（月建${y.state}）&nbsp;${y.tags.map((x) => `<span class="tag tag-plain">${x}</span>`).join(' ')}</span></div>
          <div class="kv"><span class="k">取用</span><span class="v">${y.reason}</span></div>
          ${y.notes && y.notes.length ? `<div class="kv"><span class="k">说明</span><span class="v">${y.notes.join('；')}</span></div>` : ''}
        </div>
      </div>`;

    const godCell = (name, g) => `
      <div class="god3-cell">
        <div class="g3-top"><span class="g3-name">${name}</span><span class="tag ${g.present ? 'tag-gold' : 'tag-plain'}">${g.present ? g.label : '不现'}</span></div>
        <div class="g3-liuqin">${g.liuqin}<small class="el-${g.element}"> ${g.element}</small></div>
        <div class="g3-sub">${g.present ? `第${g.positions.join('、')}爻${g.zhi ? ' · ' + g.zhi : ''}${g.moving ? ' · 发动' : ''}` : '卦中不见'}</div>
      </div>`;

    const god3Card = `
      <div class="card">
        <div class="sec-title">原神 · 忌神 · 仇神</div>
        <div class="god3">
          ${godCell('原神（生用神）', r.yuanshen)}
          ${godCell('忌神（克用神）', r.jishen)}
          ${godCell('仇神（克原神）', r.choushen)}
        </div>
        <p class="muted small" style="margin-top:10px">原神旺动则生扶用神，吉；忌神旺动则克制用神，凶；仇神发动则克原神、生忌神，间接损用。</p>
      </div>`;

    const shiyingCard = `
      <div class="card">
        <div class="sec-title">世应与卦体</div>
        <div class="kv-list">
          <div class="kv"><span class="k">世爻</span><span class="v"><b>第${r.shi.pos}爻 ${r.shi.liushen} · ${r.shi.liuqin} ${r.shi.gan}${r.shi.zhi}${r.shi.element}</b> · ${r.shi.eval.label}（月建${r.shi.eval.state}）</span></div>
          <div class="kv"><span class="k">应爻</span><span class="v"><b>第${r.ying.pos}爻 ${r.ying.liushen} · ${r.ying.liuqin} ${r.ying.gan}${r.ying.zhi}${r.ying.element}</b> · ${r.ying.eval.label}（月建${r.ying.eval.state}）</span></div>
          ${r.shiying_relations.map((x) => `<div class="kv"><span class="k">关系</span><span class="v"><span class="tag ${x.type === '吉' ? 'tag-good' : x.type === '凶' ? 'tag-slate' : 'tag-plain'}">${x.type}</span> ${x.text}</span></div>`).join('')}
          <div class="kv"><span class="k">卦体</span><span class="v">${b.palace_label}${b.stage}卦${b.is_liuhe ? ' · 六合卦' : ''}${b.is_liuchong ? ' · 六冲卦' : ''} · ${b.missing_liuqin.length ? '卦中缺少：' + b.missing_liuqin.join('、') : '六亲俱全'}</span></div>
        </div>
      </div>`;

    const signalsCard = `
      <div class="card">
        <div class="sec-title">断卦要点 <small>共 ${r.signals.length} 条</small></div>
        <div class="signals">
          ${r.signals.map((s) => `<div class="signal"><span class="sig-tag sig-${s.type}">${s.type}</span>
            <div class="sig-body"><b>${s.title}</b><span>${s.text}</span></div></div>`).join('')}
        </div>
      </div>`;

    const tail = `
      <div class="grid-2" style="margin-bottom:18px">
        <div class="card"><div class="sec-title">应期参考</div><ul class="list-clean">${r.yingqi.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div class="card"><div class="sec-title">行动建议</div><ul class="list-clean good">${r.verdict.advice.map((x) => `<li>${x}</li>`).join('')}</ul></div>
      </div>`;

    $('#liuyao-result').innerHTML = `<div class="reveal">
      ${banner}${strip}${verdict}${guaClassic}
      <div class="hex-pair" style="margin-bottom:18px">${benCard}${bianCard}</div>
      <div class="grid-2" style="margin-bottom:18px">${yongCard}${god3Card}</div>
      ${shiyingCard}
      ${signalsCard}
      ${tail}
      <p class="muted small" style="text-align:center">${r.liuyao_note}</p>
    </div>`;
  }

  // ========================================================================
  // 叁 · 姻缘合婚
  // ========================================================================
  function initPair() {
    $('#pair-form').innerHTML = `
      <div class="pair-grid">
        <div class="sub-card">
          <div class="sub-title"><span class="seal sm">甲</span>甲方</div>
          ${profileFormHTML('a', { gender: 'male', year: 1994, month: 3, day: 8, hour: 8, placeholderName: '甲方姓名', compact: true })}
        </div>
        <div class="sub-card">
          <div class="sub-title"><span class="seal sm">乙</span>乙方</div>
          ${profileFormHTML('b', { gender: 'female', year: 1996, month: 5, day: 20, hour: 10, placeholderName: '乙方姓名', compact: true })}
        </div>
      </div>
      <div class="form-actions">
        <button class="btn-primary" id="pair-submit" type="button">合婚推演</button>
        <button class="btn-ghost" type="button" data-sample="pair">填入示例</button>
        <span class="muted small">默认甲方男、乙方女；同性别合盘亦可作性格与五行契合参考。</span>
      </div>
      <div class="form-error" id="pair-error" hidden></div>`;
    $('#pair-submit').addEventListener('click', submitPair);
  }

  async function submitPair() {
    hideErr('pair-error');
    const btn = $('#pair-submit');
    setLoading(btn, '合盘中…');
    const zone = $('#pair-result');
    zone.innerHTML = `<div class="card"><div class="loading-block"><span class="spinner"></span>推演合盘</div></div>`;
    try {
      const a = readProfile('a'), b = readProfile('b');
      if (!a.name) a.name = '甲方';
      if (!b.name) b.name = '乙方';
      const r = await api('/api/marriage/pair', { a, b });
      renderPair(r);
      zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      zone.innerHTML = '';
      showErr('pair-error', e.message);
    } finally {
      setLoading(btn, null);
    }
  }

  function miniProfile(m, tag) {
    return `<div class="mini-profile">
      <div class="mp-head"><span class="seal sm">${tag}</span><strong>${esc(m.name)}</strong><span>${m.gender_label} · ${m.solar} 出生 · 属${m.zodiac}</span></div>
      <div class="mp-row"><b>日柱 ${m.day_pillar}</b> · 日主 ${m.day_master} · ${m.strength}</div>
      <div class="mp-row">夫妻宫（日支）坐「${m.day_branch_shishen}」：${m.spouse_palace_text}</div>
      <div class="mp-row">喜用五行：${m.favorable.join('、')}　配偶星：${m.spouse_star}</div>
    </div>`;
  }

  function renderPair(r) {
    const ringColor = r.score >= 72 ? 'var(--red)' : r.score >= 58 ? 'var(--gold)' : 'var(--slate)';
    const C = 2 * Math.PI * 62;
    const off = C * (1 - Math.min(100, Math.max(0, r.score)) / 100);

    const hero = `
      <div class="card">
        <div class="score-hero">
          <div class="ring-wrap">
            <svg class="ring" viewBox="0 0 160 160" style="--ring:${ringColor}">
              <circle class="ring-bg" cx="80" cy="80" r="62"></circle>
              <circle class="ring-fg" cx="80" cy="80" r="62" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"></circle>
            </svg>
            <div class="ring-center"><b>${r.score}</b><span>合婚分</span></div>
          </div>
          <div class="rating-block">
            <div class="rating-title">${r.rating}<small>合婚评级</small></div>
            <p class="rating-text">${r.rating_text}</p>
            <p class="muted small" style="margin-top:8px">${esc(r.a.name)} × ${esc(r.b.name)} · 五维加权：日柱天干 25 · 夫妻宫 25 · 生肖年支 15 · 五行互补 25 · 配偶星 10</p>
          </div>
        </div>
      </div>`;

    const dims = `
      <div class="card">
        <div class="sec-title">五维合盘</div>
        ${r.dimensions.map((d) => {
          const cls = d.percent >= 80 ? 'hot' : d.percent < 55 ? 'cool' : '';
          return `<div class="dim">
            <div class="dim-top">
              <span class="dim-name">${d.name}</span>
              <span class="dim-label ${cls}">${d.label}</span>
              <span class="dim-score"><b>${d.score}</b> / ${d.max}</span>
            </div>
            <div class="dim-bar"><div class="dim-fill ${d.percent < 55 ? 'cool' : ''}" style="width:${Math.max(4, d.percent)}%"></div></div>
            <p class="dim-text">${d.text}</p>
          </div>`;
        }).join('')}
      </div>`;

    const profiles = `
      <div class="card">
        <div class="sec-title">双方命盘要点</div>
        <div class="mini-profiles">${miniProfile(r.a, '甲')}${miniProfile(r.b, '乙')}</div>
      </div>`;

    const lists = `
      <div class="grid-2" style="margin-bottom:18px">
        <div class="card">
          <div class="sec-title">契合之处</div>
          <ul class="list-clean good">${r.strengths.map((x) => `<li>${x}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <div class="sec-title">需要磨合</div>
          <ul class="list-clean warn">${r.cautions.length ? r.cautions.map((x) => `<li>${x}</li>`).join('') : '<li>两人命盘之间没有明显的刑冲克害，整体较为平顺。</li>'}</ul>
        </div>
      </div>
      <div class="card">
        <div class="sec-title">相处建议</div>
        <ul class="list-clean">${r.advice.map((x) => `<li>${x}</li>`).join('')}</ul>
      </div>`;

    $('#pair-result').innerHTML = `<div class="reveal">${hero}${dims}${profiles}${lists}
      <p class="muted small" style="text-align:center">合婚结果由传统命理规则计算，仅供文化交流与娱乐参考；感情幸福最终取决于两个人的用心经营。</p></div>`;
  }

  // ========================================================================
  // 肆 · 个人姻缘
  // ========================================================================
  function initSingle() {
    $('#single-form').innerHTML = profileFormHTML('single', { gender: 'female', year: 1996, month: 5, day: 20, hour: 10 }) + `
      <div class="form-actions">
        <button class="btn-primary" id="single-submit" type="button">看姻缘</button>
        <button class="btn-ghost" type="button" data-sample="single">填入示例</button>
        <span class="muted small">男命以财星为配偶星，女命以官杀为配偶星；以日支为夫妻宫。</span>
      </div>
      <div class="form-error" id="single-error" hidden></div>`;
    $('#single-submit').addEventListener('click', submitSingle);
  }

  async function submitSingle() {
    hideErr('single-error');
    const btn = $('#single-submit');
    setLoading(btn, '推演中…');
    const zone = $('#single-result');
    zone.innerHTML = `<div class="card"><div class="loading-block"><span class="spinner"></span>推演姻缘</div></div>`;
    try {
      const r = await api('/api/marriage/single', readProfile('single'));
      renderSingle(r);
      zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      zone.innerHTML = '';
      showErr('single-error', e.message);
    } finally {
      setLoading(btn, null);
    }
  }

  function renderSingle(r) {
    const p = r.profile, ss = r.spouse_star, sp = r.spouse_palace, pk = r.peach;
    const banner = `
      <div class="result-banner">
        <div class="who"><span class="seal sm">缘</span><strong>${esc(p.name)}</strong>
          <span>${p.gender_label} · ${p.solar} 出生 · 农历${p.lunar} · 属${p.zodiac}</span></div>
        <div class="tags">
          <span class="tag-b hot">日主 ${r.day_master.gan}${r.day_master.element}</span>
          <span class="tag-b">${r.day_master.strength}</span>
          <span class="tag-b">配偶星 · ${ss.label}</span>
        </div>
      </div>`;

    const summary = `<div class="card" style="background:linear-gradient(120deg,#fdfaf1,#f8f1e0)"><p style="font-size:15.5px;letter-spacing:.03em">${r.summary}</p></div>`;

    const starLevelCls = (ss.level === '旺' || ss.level === '中') ? 'tag-gold' : ss.level === '不显' ? 'tag-bad' : 'tag-plain';
    const cells = `
      <div class="fate-grid" style="margin-bottom:18px">
        <div class="fate-cell">
          <div class="fc-head"><span class="fc-name">配偶星</span><span class="tag ${starLevelCls}">力量${ss.level}</span></div>
          <div class="fc-big">${ss.label}<small style="font-size:13px;font-family:var(--font-serif);font-weight:400;color:var(--ink-3);margin-left:8px">五行属${ss.element}</small></div>
          <p>${ss.text}</p>
          <div class="fc-pos">${ss.positions.length ? '出现位置：' + ss.positions.join('、') : '四柱天干与藏干中均未见配偶星'}</div>
        </div>
        <div class="fate-cell">
          <div class="fc-head"><span class="fc-name">夫妻宫 · 日支</span><span class="tag tag-gold">${sp.shishen}</span></div>
          <div class="fc-big">日支 ${sp.zhi}<small style="font-size:13px;font-family:var(--font-serif);font-weight:400;color:var(--ink-3);margin-left:8px">五行属${sp.element} · 藏干 ${sp.main_stem}${sp.shishen} · 纳音${sp.nayin}</small></div>
          <p>${sp.text}</p>
        </div>
        <div class="fate-cell">
          <div class="fc-head"><span class="fc-name">桃花（咸池）</span><span class="tag ${pk.in_chart ? 'tag-bad' : 'tag-plain'}">${pk.in_chart ? '命带桃花' : '命中不显'}</span></div>
          <div class="fc-big">桃花位 ${pk.branches.join(' / ')}</div>
          <p>${pk.text}</p>
          <div class="fc-pos">流年逢桃花地支，异性缘与人气明显提升。</div>
        </div>
        <div class="fate-cell">
          <div class="fc-head"><span class="fc-name">红鸾 · 天喜</span><span class="tag tag-gold">婚恋吉星</span></div>
          <div class="fc-big">红鸾 ${r.hongluan.branch} · 天喜 ${r.tianxi.branch}</div>
          <p>红鸾在${r.hongluan.branch}${r.hongluan.in_chart ? '（命局带之，天生重感情）' : '（命局未见）'}，天喜在${r.tianxi.branch}${r.tianxi.in_chart ? '（命局带之，喜庆之星）' : '（命局未见）'}；流年逢红鸾、天喜，主婚恋喜庆、易有喜事。</p>
          <div class="fc-pos">红鸾、天喜按年支起算；流年地支逢之为“红鸾星动 / 天喜星动”。</div>
        </div>
      </div>`;

    const traits = `
      <div class="card">
        <div class="sec-title">正缘特征 <small>依据配偶星五行与夫妻宫十神推演</small></div>
        <div class="traits-list">${r.traits.map((x) => `<p>${x}</p>`).join('')}</div>
      </div>`;

    const years = r.years.map((y) => {
      let cls = '';
      if (y.level === '正缘大年') cls = 'yc-best';
      else if (y.level === '正缘年') cls = 'yc-good';
      else if (y.level === '桃花年') cls = 'yc-peach';
      else cls = 'yc-empty';
      return `<div class="year-card ${cls}">
        <div class="yc-year">${y.year}</div>
        <div class="yc-gz">${y.ganzhi}<span class="sg">${y.shishen} · ${y.age ? y.age + '岁' : ''}</span></div>
        ${y.level ? `<span class="yc-level">${y.level}</span>` : '<span class="yc-level" style="background:transparent;border:1px solid var(--line);color:var(--ink-3)">平顺</span>'}
        <div class="yc-sigs">${y.signals.length ? y.signals.map((s) => '· ' + s.text).join('<br>') : '配偶星与夫妻宫无明显引动'}</div>
      </div>`;
    }).join('');

    const yearsCard = `
      <div class="card">
        <div class="sec-title">未来十年姻缘流年 <small>朱印为正缘大年 · 金边为正缘年 · 桃色为桃花年</small></div>
        <div class="years-grid">${years}</div>
        <p class="muted small" style="margin-top:12px">判定依据：流年逢红鸾 / 天喜 / 桃花，流年地支合、冲夫妻宫，或流年天干透出、地支藏有配偶星。信号越多，姻缘引动越明显。</p>
      </div>`;

    $('#single-result').innerHTML = `<div class="reveal">
      ${banner}${summary}${cells}${traits}${yearsCard}
      <p class="muted small" style="text-align:center">姻缘推演由传统命理规则计算，仅供文化交流与娱乐参考；缘分三分天定，七分经营。</p>
    </div>`;
  }

  // ========================================================================
  // 导 · 使用教程
  // ========================================================================
  function initGuide() {
    const body = $('#guide-body');
    if (body) body.innerHTML = guideHTML();
  }

  function guideHTML() {
    const wx = (el) => `<span class="wx-pill bg-${el}">${el}</span>`;
    const chain = (els) => els.map(wx).join('<span class="wx-arrow">→</span>');

    const faqs = [
      ['不知道出生的具体时间怎么办？',
        '按出生时辰选对应的两小时区间即可（例如 7–9 点是辰时）。如果完全不知道时辰，可以随便选一个先看年、月、日三柱——时柱只影响最后两个字和起运年龄，结论框架依然成立。六爻起卦不需要出生时间。'],
      ['公历和农历怎么选？闰月怎么填？',
        '按你信息来源的历法选：身份证、出生证明上通常是公历；长辈口述多为农历。农历遇到闰月时，勾选日期下方的「该月为闰月」即可。'],
      ['提示「无效的农历日期」是怎么回事？',
        '农历有大月 30 天、小月 29 天，某个月可能没有三十日；另外不是每年都有闰月。换成廿九日，或不勾选闰月再试即可。'],
      ['铜钱摇卦是真的投硬币吗？我能自己摇吗？',
        '网页版由系统模拟三枚铜钱随机投掷六次，每次的结果与亲手投币的概率一致。如果你更想亲手摇，拿三枚硬币摇六次，把每一爻的结果用「手动装卦」录入：一背两字为少阳、两背一字为少阴、三背为老阳、三字为老阴。'],
      ['同一件事可以反复起卦吗？',
        '传统讲究「初筮告，再三渎，渎则不告」，同一件事建议只占一次。如果事态发生了重大变化，可以针对新情况重新起卦。'],
      ['为什么六爻要先选类别和性别？',
        '类别决定取哪个六亲为「用神」：财运看妻财、事业看官鬼、学业看父母、健康与综合看世爻。性别只在「感情姻缘」类中有用——男测以妻财为用神，女测以官鬼为用神；其他类别选什么都不影响结果。'],
      ['为什么每次起卦结果都不一样？',
        '八字排盘、合婚、个人姻缘只取决于出生信息，同一输入结果永远一致；六爻铜钱摇卦是随机起卦，而且月建、日辰、旬空会随起卦时间变化，所以每次结果不同。想复现某一卦时，可以用「报数起卦」或「手动装卦」固定输入。'],
      ['合婚分数不高，是不是不适合在一起？',
        '不是。合婚评分只是传统规则对命盘匹配度的量化：分数高说明先天契合点多；分数偏低时请重点看「需要磨合」和「相处建议」。生肖只占 15 分，日柱与五行互补才是重头戏，感情的走向最终取决于两个人的用心经营。'],
      ['算出来的结果会保存或上传吗？',
        '不会。系统完全在本机运行，所有计算都在本地完成，不向任何外部服务发送数据；刷新页面后结果不会保留。'],
      ['这些结果能当真吗？',
        '所有解读都由公开的传统命理规则自动生成，属于传统文化展示与娱乐参考，不构成医疗、投资、婚恋等任何现实决策依据。'],
    ].map(([q, a]) => `<details class="faq"><summary>${q}</summary><div class="faq-body">${a}</div></details>`).join('');

    return `
    <div class="reveal">
      <!-- 快速上手 -->
      <div class="card">
        <div class="sec-title">三步快速上手</div>
        <div class="guide-steps">
          <div class="step-card">
            <div class="step-num">一</div>
            <b>选模块</b>
            <p>顶部导航有四个功能：<strong>八字排盘</strong>看命盘、<strong>六爻起卦</strong>问具体事、<strong>姻缘合婚</strong>看两人匹配、<strong>个人姻缘</strong>看正缘与时机。拿不准选哪个，先看下面的模块说明。</p>
          </div>
          <div class="step-card">
            <div class="step-num">二</div>
            <b>填信息</b>
            <p>八字与姻缘类填写出生年月日时与性别，公历、农历都可以；六爻选择占问类别、性别与起卦方式。每个表单都有「填入示例」，第一次可以先点它看看效果。</p>
          </div>
          <div class="step-card">
            <div class="step-num">三</div>
            <b>读结果</b>
            <p>结果分为「盘面」和「解读」两部分：先看盘面标签与印章结论，再往下滑看逐条分析与建议。遇到不懂的词，直接翻到本页下方的「术语速查」。</p>
          </div>
        </div>
      </div>

      <!-- 四模块指南 -->
      <div class="guide-modules">
        <div class="card guide-card">
          <div class="guide-card-head">
            <div class="intro-mark sm">壹</div>
            <div><h3>八字排盘</h3><p class="muted small">用出生时间排四柱，看五行旺衰、十神格局与大运流年</p></div>
          </div>
          <h4>操作步骤</h4>
          <ol class="guide-ol">
            <li>填写姓名（选填）与性别。</li>
            <li>选择公历或农历，再选择出生的年、月、日；农历闰月勾选「该月为闰月」。</li>
            <li>选择出生时辰（两小时一个时辰，对号入座即可），点击「开始排盘」。</li>
          </ol>
          <h4>结果怎么看</h4>
          <ul class="guide-ul">
            <li><b>四柱盘</b>：年柱、月柱、日柱、时柱四列，自上而下是十神、天干、地支、藏干、纳音、地势。「日柱」一列标有「日主所在」，代表你自己。</li>
            <li><b>五行力量</b>：五条进度条展示木火土金水的占比，最长的是最旺，占比为 0 会标「缺」。</li>
            <li><b>日主旺衰</b>：指针偏左为身弱、偏右为身强；「喜用」是让命局平衡、对你有利的五行，「忌神」是火上浇油的五行。</li>
            <li><b>十神格局</b>：比劫、食伤、财星、官杀、印星五组力量，以及按出生月份定的格局（如正官格、食神格）。</li>
            <li><b>大运流年</b>：横排 9 步大运（每步管 10 年），红框是当前大运；下方列出当前大运中每一年的流年吉凶，红框为今年。</li>
          </ul>
          <div class="guide-tip"><b>小贴士</b>：出生时间越精确越好；确实不知道时辰时，可先随便选一个参考，但时柱和起运年龄会有偏差，判断以年、月、日三柱为主。</div>
        </div>

        <div class="card guide-card">
          <div class="guide-card-head">
            <div class="intro-mark sm">贰</div>
            <div><h3>六爻起卦</h3><p class="muted small">针对一件具体的事起卦，装纳甲六亲，按传统规则断卦</p></div>
          </div>
          <h4>操作步骤</h4>
          <ol class="guide-ol">
            <li>写下所问之事（选填）。传统讲究「一事一占」，问题越具体，卦越好读。</li>
            <li>选择占问类别，并选择你的性别（只影响感情类的取用神）。</li>
            <li>选择起卦方式，点击「起卦」。</li>
          </ol>
          <h4>四种起卦方式</h4>
          <ul class="guide-ul">
            <li><b>铜钱摇卦</b>：最经典。系统模拟三枚铜钱自初爻至上爻摇六次：一背两字为少阳、两背一字为少阴、三背为老阳（动爻）、三字为老阴（动爻）。</li>
            <li><b>时间起卦</b>：默认取当前时刻（也可以改）。农历年支数＋月＋日取上卦，再加时辰数取下卦，总数除以六取动爻。</li>
            <li><b>报数起卦</b>：心中默念所问，凭第一直觉写三个正整数，分别决定上卦、下卦与动爻。</li>
            <li><b>手动装卦</b>：自己用三枚硬币摇完六次后，自初爻至上爻依次选择每一爻的阴阳老少。</li>
          </ul>
          <h4>结果怎么看</h4>
          <ul class="guide-ul">
            <li><b>顶部信息条</b>：起卦时间、月建、日辰、旬空——断卦所依据的「天时」。</li>
            <li><b>吉凶印章</b>：大吉 / 吉 / 中平 / 凶 / 大凶，旁边是核心断语与所用用神。</li>
            <li><b>本卦与变卦</b>：每行一爻（自上而下为上爻到初爻）。本卦从左到右是六神、伏神、六亲、纳甲、爻象、世应；<b>红色爻为动爻</b>（○ 老阳动、× 老阴动），金色高亮行是用神所在爻。右侧变卦显示动爻变化后的六亲纳甲与「回头生 / 回头克 / 化进神」等关系。</li>
            <li><b>用神判定 · 原神忌神仇神 · 世应与卦体</b>：解释卦里谁代表所问之事、谁在帮忙、谁在阻挠。</li>
            <li><b>断卦要点 / 应期参考 / 行动建议</b>：逐条列出吉凶依据，给出时间线索和现实建议。</li>
          </ul>
          <div class="guide-tip"><b>小贴士</b>：同一件事建议只占一次（「初筮告，再三渎」）；只有情况发生重大变化时再重新起卦。占卦前先静下心，把问题想清楚。</div>
        </div>

        <div class="card guide-card">
          <div class="guide-card-head">
            <div class="intro-mark sm">叁</div>
            <div><h3>姻缘合婚</h3><p class="muted small">输入两人出生信息，五个维度合盘打分</p></div>
          </div>
          <h4>操作步骤</h4>
          <ol class="guide-ol">
            <li>分别填写甲方、乙方的姓名（选填）、性别与出生信息（默认甲男乙女，可按实际切换）。</li>
            <li>点击「合婚推演」。</li>
          </ol>
          <h4>结果怎么看</h4>
          <ul class="guide-ul">
            <li><b>合婚分环</b>：0–100 分。≥85 天作之合、≥72 佳偶天成、≥58 平稳融洽、≥45 需多磨合、45 以下缘分较浅，每种评级都附有具体说明。</li>
            <li><b>五维合盘</b>：日柱天干 25 分（五合、相生或相冲）、夫妻宫 25 分（日支六合、三合、六冲等）、生肖年支 15 分、五行互补 25 分（对方偏旺的五行是不是你的喜用）、配偶星 10 分。</li>
            <li><b>双方命盘要点</b>：各自的日柱、夫妻宫十神、喜用五行与配偶星。</li>
            <li><b>契合之处 / 需要磨合 / 相处建议</b>：把得分高低转成具体的相处提醒。</li>
          </ul>
          <div class="guide-tip"><b>小贴士</b>：生肖只看年支、权重最低，真正影响大的是日柱与五行互补。分数低不代表不能在一起，重点看「需要磨合」里的建议。</div>
        </div>

        <div class="card guide-card">
          <div class="guide-card-head">
            <div class="intro-mark sm">肆</div>
            <div><h3>个人姻缘</h3><p class="muted small">看配偶星、夫妻宫与桃花，推演正缘特征和未来十年流年</p></div>
          </div>
          <h4>操作步骤</h4>
          <ol class="guide-ol">
            <li>填写姓名（选填）、性别与出生信息。</li>
            <li>点击「看姻缘」。</li>
          </ol>
          <h4>结果怎么看</h4>
          <ul class="guide-ul">
            <li><b>配偶星</b>：男命看正财 / 偏财，女命看正官 / 七杀；力量分旺、中、弱、不显，并标出出现在哪一柱。</li>
            <li><b>夫妻宫（日支）</b>：日支所藏十神，对应未来伴侣的性格画像。</li>
            <li><b>桃花 · 红鸾 · 天喜</b>：桃花位看异性缘；流年逢红鸾、天喜主婚恋喜庆。</li>
            <li><b>正缘特征</b>：由配偶星五行与夫妻宫十神推出的气质、行业与方位参考。</li>
            <li><b>未来十年姻缘流年</b>：朱印＝正缘大年，金边＝正缘年，桃色＝桃花年，虚线＝平顺之年；每张卡片都写明了引动信号（红鸾星动、合动夫妻宫、配偶星透干等）。</li>
          </ul>
          <div class="guide-tip"><b>小贴士</b>：「正缘年」是多条信号叠加的结果，只说明那一年姻缘更容易被引动；真正遇到谁、能否长久，还要看现实中的相处与选择。</div>
        </div>
      </div>

      <!-- 五行生克 + 术语速查 -->
      <div class="card">
        <div class="sec-title">五行生克速览 <small>看懂所有解读的基础</small></div>
        <div class="wx-row"><span class="wx-label">相生</span><div class="wx-chain">${chain(['木', '火', '土', '金', '水', '木'])}</div></div>
        <div class="wx-row"><span class="wx-label">相克</span><div class="wx-chain">${chain(['木', '土', '水', '火', '金', '木'])}</div></div>
        <p class="muted small">相生：前者滋养、生助后者；相克：前者制约、克制后者。例如木生火、火生土；木克土、土克水。页面里所有汉字的颜色都对应它的五行：<span class="el-木">木</span>、<span class="el-火">火</span>、<span class="el-土">土</span>、<span class="el-金">金</span>、<span class="el-水">水</span>。</p>
      </div>

      <div class="card">
        <div class="sec-title">术语速查 <small>看结果时遇到不懂的词，来这里查</small></div>
        <div class="terms-grid">
          <div class="term-group">
            <h4>八字</h4>
            ${[
              ['四柱', '年、月、日、时对应的四组干支，共八个字，所以叫「八字」。'],
              ['日主', '日柱的天干，代表你自己；其他干支都以它为参照来定十神。'],
              ['十神', '以日主为「我」，按五行生克与阴阳异同分出的十种关系：比肩、劫财、食神、伤官、正财、偏财、正官、七杀、正印、偏印。'],
              ['藏干', '每个地支内部藏着的天干（一至三个），代表潜在、内里的力量。'],
              ['纳音', '六十甲子按音律归纳的五行意象，如「山头火」「城头土」，多作辅助参考。'],
              ['旺衰', '日主在出生季节里是有力（身强）还是无力（身弱），由生扶它的印星、比劫占比来判断。'],
              ['喜用 / 忌神', '让命局趋于平衡的五行叫「喜用神」，会加剧失衡的叫「忌神」。'],
              ['格局', '按出生月份（月令）本气十神定出的格局名，如正官格、食神格、建禄格。'],
              ['大运', '每十年一步的运势大阶段，由月柱按年干阴阳与性别顺排或逆排。'],
              ['流年', '每一年的干支，与大运合看某一年运势起伏。'],
            ].map(([k, v]) => `<div class="term-item"><span class="term-key">${k}</span><span class="term-val">${v}</span></div>`).join('')}
          </div>
          <div class="term-group">
            <h4>六爻</h4>
            ${[
              ['本卦 / 变卦', '摇出的原始卦叫本卦；有动爻时，动爻阴阳反转得到变卦，表示事情的变化方向。'],
              ['动爻', '老阳（○）或老阴（×）的爻，主变化、主动力；静爻主现状。'],
              ['世应', '世爻代表求测者自己，应爻代表对方或外部环境；看二者生克合冲判断关系。'],
              ['六亲', '以卦宫五行为「我」，把六爻分成父母、兄弟、子孙、妻财、官鬼五类，代表人物或事情。'],
              ['用神', '所问之事对应的那一类六亲：求财看妻财、事业看官鬼、学业看父母、男测感情看妻财、女测感情看官鬼。'],
              ['原神 / 忌神 / 仇神', '生用神的是原神（帮忙），克用神的是忌神（阻挠），克原神、生忌神的是仇神（间接不利）。'],
              ['六神', '青龙、朱雀、勾陈、腾蛇、白虎、玄武，按日干起，用来辅助看事物的性质与色彩。'],
              ['伏神', '用神不在本卦六爻中时，从本宫纯卦借出来伏在对应爻下，称伏神，主事情需等时机出头。'],
              ['旬空', '以日起算，十个天干配十二地支多出的两个地支轮空，称旬空；旺相或发动不为真空。'],
              ['月破 / 日破', '被月建所冲为月破，静爻被日辰所冲为日破，都主当下力量受损。'],
              ['六合卦 / 六冲卦', '六合卦主和合、成事较稳；六冲卦主散、易反复。'],
            ].map(([k, v]) => `<div class="term-item"><span class="term-key">${k}</span><span class="term-val">${v}</span></div>`).join('')}
          </div>
          <div class="term-group">
            <h4>姻缘</h4>
            ${[
              ['配偶星', '男命以财星（正财、偏财）代表妻子，女命以官杀（正官、七杀）代表丈夫；强弱与位置反映配偶缘。'],
              ['夫妻宫', '日柱的地支，反映婚姻状态与配偶的性格特征。'],
              ['五行互补', '一方偏旺的五行恰好是另一方的喜用，叫互补，主相处能彼此滋养。'],
              ['桃花（咸池）', '按年支、日支三合局推出的地支，流年逢之主异性缘旺、人气提升。'],
              ['红鸾 / 天喜', '按年支起的婚恋吉星，流年逢之主喜庆、婚恋机会。'],
              ['正缘年 / 桃花年', '流年引动红鸾天喜、合冲夫妻宫或配偶星透出时称「正缘年」；仅逢桃花称「桃花年」。'],
              ['合婚五维', '日柱天干、夫妻宫、生肖年支、五行互补、配偶星，按 25 / 25 / 15 / 25 / 10 加权成 100 分。'],
            ].map(([k, v]) => `<div class="term-item"><span class="term-key">${k}</span><span class="term-val">${v}</span></div>`).join('')}
          </div>
        </div>
      </div>

      <!-- 常见问题 -->
      <div class="card">
        <div class="sec-title">常见问题 <small>FAQ · 点击问题展开答案</small></div>
        ${faqs}
      </div>

      <p class="muted small" style="text-align:center">更多接口与规则说明见项目根目录的 README.md · 本系统所有内容仅为传统文化展示与娱乐参考</p>
    </div>`;
  }

  // ========================================================================
  // 启动
  // ========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    bindGlobalEvents();
    state.meta = {
      categories: Object.keys(GX.TEXTS.CATEGORY_INFO).map((k) => ({ value: k, label: GX.TEXTS.CATEGORY_INFO[k].label })),
    };
    initBazi();
    initLiuyao();
    initPair();
    initSingle();
    initGuide();
    const hash = (location.hash || '').replace('#', '');
    if (['bazi', 'liuyao', 'pair', 'single', 'guide'].indexOf(hash) >= 0) switchTab(hash);
  });
})();
