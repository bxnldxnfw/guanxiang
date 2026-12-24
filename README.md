# 观象 · 命理推演

一个传统文化占卜系统：**八字排盘 · 六爻起卦 · 姻缘合婚 · 个人姻缘**。
核心引擎是纯规则、完全离线、结果确定的 JavaScript：所有排盘、起卦、合婚计算都在浏览器内直接完成，不需要任何 API Key 或后端服务；前端是宣纸墨韵风格的单页应用。仓库同时保留与之逐项对齐的 Python 规则引擎（FastAPI 接口，便于服务端调用与结果对拍）。

> 内容仅为传统文化展示与娱乐参考，不构成任何现实决策依据。

## 快速开始

```bash
# 方式一：纯静态运行（无需 Python，核心引擎全在前端）
cd public && python3 -m http.server 8770
# 打开 http://127.0.0.1:8770

# 方式二：一键脚本（FastAPI 同时提供页面与 /api/* 接口）
./run.sh

# 方式三：手动启动后端
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8770
```

打开 <http://127.0.0.1:8770> 即可使用。接口文档在 <http://127.0.0.1:8770/docs>。

运行测试与前后端引擎对拍（需要开发依赖）：

```bash
uv pip install --python .venv/bin/python -r requirements-dev.txt
.venv/bin/python -m pytest tests -q
.venv/bin/python tools/parity_astro.py 600     # 历法核心 vs lunar_python
.venv/bin/python tools/parity_engine.py 200    # JS 引擎 vs Python 引擎（四模块）
```

## 部署上线（妙搭 HTML 托管）

`public/` 是完整可独立运行的静态站点（`index.html`、`styles.css`、`app.js`、`favicon.svg`、`js/*.js`），页面全部使用相对路径引用资源，所有计算都在浏览器内完成，因此可以直接发布到飞书**妙搭**的 HTML 托管：

```bash
# 首次：创建 HTML 类型应用，拿到 app_id
lark-cli apps +create --name "观象" --app-type html --description "八字排盘 · 六爻起卦 · 姻缘推演（纯前端离线规则引擎）"

# 发布 / 更新：上传 public 目录，返回公网访问链接（data.url）
lark-cli apps +html-publish --app-id <app_id> --path ./public --jq '.data.url'
```

重新发布只需复用同一个 `app_id` 再执行 `+html-publish`。

### GitHub Pages（公开免登录）

仓库 [bxnldxnfw/guanxiang](https://github.com/bxnldxnfw/guanxiang) 的 `gh-pages` 分支存放的是 `public/` 的静态产物，已开启 GitHub Pages：

**https://bxnldxnfw.github.io/guanxiang/**

更新部署：改动并通过测试后，把 `public/` 的内容强制推送到 `gh-pages` 分支即可（`main` 分支保留完整源码）：

```bash
git subtree push --prefix public origin gh-pages   # 若本机有 git subtree
# 或：把 public/ 内容复制到临时目录，git init -b gh-pages 后 push 到同一仓库的 gh-pages 分支
```

> 仓库保留了 `api/` + `vercel.json` 的 Vercel Serverless 适配（后端接口版：`api/` 下每个文件复用 `app.main:app`），需要 HTTP 接口时仍可使用；妙搭与 GitHub Pages 的纯静态发布不依赖它们。

## 功能

### 使用教程（顶部导航「使用教程」）
- 三步快速上手
- 四个模块各自的操作步骤、输入说明与「结果怎么看」读图指南
- 五行生克速览 + 术语速查（八字 / 六爻 / 姻缘三组）
- 常见问题 FAQ（时辰不确定、农历闰月、报错处理、能否反复起卦、结果是否一致等）
- 每个模块标题右侧都有「不会用？看教程 →」入口

### 壹 · 八字排盘
- 输入公历/农历出生年月日时（支持闰月）与性别，排出四柱八字、十神、藏干、纳音、地势
- 五行力量统计（天干各 1.0；地支按藏干权重 × 柱位，月令 1.6、日支 1.2、年时 1.0）
- 日主旺衰（印星 + 比劫 占比）与喜用/忌神、调候提示
- 十神格局（月令本气定格）与规则解读：心性、格局事业、开运参考
- 大运（按年干阴阳与性别顺逆排，含起运时间）与当前大运流年，标注吉/平/凶

### 贰 · 六爻起卦
- 四种起卦方式：**铜钱摇卦**（三枚铜钱摇六次，带动画）、**时间起卦**（梅花易数法）、**报数起卦**、**手动装卦**
- 自动装卦：京房八宫、纳甲、六亲、六神、世应、伏神、变卦（变爻独立纳甲）
- 断卦规则：
  - 按占问类别与性别取用神（男测感情取妻财，女测感情取官鬼，事业取官鬼，学业取父母，健康/出行/综合取世爻……），用神不上卦时自动取伏神
  - 旺衰：月建旺相休囚死、日辰生克冲合、月破、日破、旬空（真空/不空）、发动
  - 原神 / 忌神 / 仇神 的强弱与发动
  - 动爻生克用神与世爻、化回头生/克、化进/退神、化空、化墓
  - 世应生克合冲与世爻旺衰、六合卦/六冲卦
  - 输出吉凶评级、断卦要点、应期参考与行动建议

### 叁 · 姻缘合婚
两人合盘，五维加权 100 分：
| 维度 | 满分 | 依据 |
| --- | --- | --- |
| 日柱天干 | 25 | 五合 / 相生 / 比和 / 相冲 |
| 夫妻宫（日支） | 25 | 六合 / 三合 / 比和 / 六冲 / 六害 / 相刑 |
| 生肖年支 | 15 | 六合 / 三合 / 六冲 / 六害 / 相刑 |
| 五行互补 | 25 | 双方喜用五行的互相覆盖程度 |
| 配偶星 | 10 | 男命财星、女命官杀是否显现 |

输出评级、五维得分条、双方命盘要点、契合点、磨合点与相处建议。

### 肆 · 个人姻缘
- 配偶星（男命正偏财 / 女命正官七杀）的强弱与出现位置
- 夫妻宫（日支）十神与配偶画像
- 桃花（咸池）、红鸾、天喜
- 正缘特征（配偶星五行 + 夫妻宫十神）
- 未来十年流年扫描：红鸾/天喜/桃花、合冲夫妻宫、配偶星透干或藏支 → 标注「正缘大年 / 正缘年 / 桃花年」

## 技术栈与目录

- 前端引擎：原生 JavaScript（无依赖、无构建步骤），在浏览器内完成历法与四柱、六爻装卦断卦、姻缘合婚全部计算
- 历法：Python 侧用 `lunar_python`；前端用其预计算的数据表（1899–2101 年十二节交接时刻、1899–2100 年农历年表、六十甲子纳音）自行推算，误差经 3000+ 样本对拍为零
- 后端（可选）：Python + FastAPI + uvicorn
- 测试：pytest + httpx（TestClient）；`tools/parity_*.py` 做 Python ↔ JS 引擎对拍

```
public/                可直接发布的静态站点（妙搭 HTML 托管产物）
  index.html / styles.css / app.js / favicon.svg
  js/
    data.js            自动生成：文案、六十四卦卦辞、节气/农历/纳音数据表
    constants.js       干支五行、藏干、刑冲合害、十神、Python 数值语义工具
    astro.js           农历↔公历、四柱、大运起运、纳音地势、胎元命宫身宫
    bazi.js            八字排盘与解读（对应 app/core/bazi.py）
    liuyao.js          起卦、装卦与断卦（对应 app/core/liuyao.py）
    marriage.js        个人姻缘与合婚（对应 app/core/marriage.py）
app/
  main.py              FastAPI 入口与接口（本地开发 / 后端调用）
  core/                与 public/js/* 一一对应的 Python 规则引擎
api/                   Vercel Serverless Functions（可选，每个接口一个文件）
tools/
  build_js_data.py     生成 public/js/data.js（改文案后重新运行）
  parity_astro.py      历法核心对拍（JS vs lunar_python）
  parity_engine.py     四模块引擎对拍（JS vs Python）
tests/test_engine.py   引擎与接口测试
vercel.json / .vercelignore   Vercel 配置（可选）
run.sh                 一键启动脚本
```

## HTTP 接口（Python 后端，可选）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/meta` | 占问类别、起卦方式等静态选项 |
| POST | `/api/bazi` | 八字排盘 |
| POST | `/api/liuyao/cast` | 六爻起卦并断卦（`method`: `coin` / `time` / `number` / `manual`） |
| POST | `/api/marriage/pair` | 双人合婚 |
| POST | `/api/marriage/single` | 个人姻缘 |

出生信息统一格式：

```json
{"name": "小雅", "gender": "female", "calendar": "solar",
 "year": 1996, "month": 5, "day": 20, "hour": 10, "minute": 30, "is_leap": false}
```

`calendar` 为 `lunar` 时 `month` 取 1–12，`is_leap` 表示闰月；`hour` 为 0–23。

## 规则说明与边界

- 四柱以**节气**定月柱，23:00 后的晚子时沿用 lunar_python 默认流派处理。
- 五行力量、旺衰、喜用神、六爻断语均为**简化规则**（透明可解释、结果确定），不等同于专业命理师的人工综合判断。
- 断卦只使用本卦、变卦的纳甲六亲与月日旺衰，不涉及梅花易数外应、卦辞爻辞细断等流派。
