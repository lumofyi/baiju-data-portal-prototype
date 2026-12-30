/* AI 主页：默认入口、指标口径、趋势/证据图数据、页面结构与关键交互 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const D = require("../assets/portal/ai-home-data.js");
const R = require("../assets/portal-routes.js");

test("AI 主页是默认入口，工作台与灵犀智析仍保留", () => {
  assert.equal(R.DEFAULT_PAGE, "AI 主页");
  assert.equal(R.toHash("AI 主页"), "#/ai-home");
  assert.equal(R.toHash("工作台"), "#/home");
  assert.deepEqual(R.parsePath("#/ai-home"), { page: "AI 主页", params: {} });
  const bridge = read("assets/portal-bridge.js");
  const nav = bridge.slice(bridge.indexOf("const simpleNav"), bridge.indexOf("];", bridge.indexOf("const simpleNav")));
  assert.ok(nav.indexOf('group: "AI 主页"') >= 0 && nav.indexOf('group: "AI 主页"') < nav.indexOf('group: "工作台"'), "AI 主页应排在侧栏第一位");
  assert.match(bridge, /const source = rawHash \|\| "#\/ai-home";/);
  assert.match(bridge, /getElementById\("aiHomeView"\)\?\.classList\.toggle\("hidden", page !== "AI 主页"\)/);
  assert.match(read("assets/portal/core.js"), /"AI 主页": "ai-home"/);
  const core = read("assets/portal/core.js");
  assert.match(core, /if \(menu === "工作台"\) return true;/, "工作台对所有人开放");
  assert.match(core, /if \(menu === "AI 主页"\) return homeConfigSync\.ready \? homeConfigSync\.enabledFor\(me\) : true;/, "AI 主页按管理员配置的权限组启用范围显示");
  assert.match(core, /if \(menu === "AI 看板配置"\) return homeConfigSync\.ready && homeConfigSync\.canManage;/, "AI 看板配置仅管理员可见");
  assert.match(read("assets/portal/page-head.js"), /"灵犀智析", "AI 主页", "工作台"/);
});

test("关注指标口径：末 7 日聚合、上周期对比、目标状态与展示格式一致", () => {
  assert.equal(D.METRICS.length, 8);
  assert.deepEqual(D.DEFAULT_FOLLOWED, ["spend", "roi", "orders", "cvr"]);
  D.METRICS.forEach(metric => {
    assert.equal(metric.series.length, D.SERIES_DAYS, metric.id + " 应有 60 天序列");
    const last7 = metric.series.slice(-7);
    const value = metric.agg === "sum" ? last7.reduce((a, b) => a + b, 0) : last7.reduce((a, b) => a + b, 0) / 7;
    assert.ok(Math.abs(metric.value - value) < 1e-9, metric.id + " 卡片值应等于末 7 日聚合");
    assert.ok(metric.spark.line.startsWith("M") && metric.spark.area.endsWith("Z"), metric.id + " 应有迷你趋势 path");
    assert.ok(!/NaN|undefined/.test(metric.spark.line + metric.spark.area), metric.id + " 的 path 不应含 NaN");
  });
  const spend = D.METRIC_MAP.spend;
  assert.equal(spend.kpiText, "¥128.6万");
  assert.equal(spend.deltaInfo.text, "+6.2%");
  assert.equal(spend.deltaInfo.tone, "good");
  assert.equal(spend.status.text, "正常");
  const roi = D.METRIC_MAP.roi;
  assert.equal(roi.kpiText, "1.82");
  assert.equal(roi.deltaInfo.text, "-8.5%");
  assert.equal(roi.deltaInfo.tone, "bad");
  assert.equal(roi.status.tone, "danger");
  assert.match(roi.status.text, /低于目标 13%/);
  assert.match(roi.aiInsight, /1\.82/);
  assert.match(roi.aiInsight, /-8\.5%/);
  assert.equal(D.METRIC_MAP.orders.kpiText, "8,426");
  assert.equal(D.METRIC_MAP.orders.deltaInfo.text, "+3.4%");
  assert.equal(D.METRIC_MAP.cvr.kpiText, "3.42%");
  assert.equal(D.METRIC_MAP.cvr.deltaInfo.text, "+0.18pt");
  assert.equal(D.METRIC_MAP.cac.kpiText, "¥42.16");
  assert.equal(D.METRIC_MAP.cac.deltaInfo.text, "+11.2%");
  assert.equal(D.METRIC_MAP.cac.deltaInfo.tone, "bad");
  assert.equal(D.METRIC_MAP.redeem.kpiText, "68.4%");
  assert.equal(D.METRIC_MAP.redeem.deltaInfo.text, "+2.13pt");
  assert.equal(D.METRIC_MAP.complaint.deltaInfo.tone, "good");
  assert.equal(D.METRIC_MAP.redemption, undefined);
  assert.equal(D.METRIC_MAP.refund.deltaInfo.tone, "bad");
});

test("趋势图：本期 vs 上期、时间范围与日期标签", () => {
  const trend = D.buildTrend(D.METRIC_MAP.roi, 7);
  assert.equal(trend.labels.length, 7);
  assert.equal(trend.data.length, 14);
  assert.deepEqual([...new Set(trend.data.map(point => point.group))], ["本期", "上期"]);
  assert.equal(trend.data.filter(point => point.group === "本期").length, 7);
  assert.equal(trend.current[6], 1.79);
  assert.equal(trend.previous[6], 1.98);
  const thirty = D.buildTrend(D.METRIC_MAP.spend, 30);
  assert.equal(thirty.data.length, 60);
  assert.equal(thirty.labels.length, 30);
  const labels = D.dateLabels(7, new Date(2026, 11, 29));
  assert.deepEqual(labels, ["12-23", "12-24", "12-25", "12-26", "12-27", "12-28", "12-29"]);
  assert.equal(D.todayMeta(new Date(2026, 11, 29)).dateText, "12 月 29 日 · 周二");
});

test("渠道 ROI 分组：与目标线口径一致，存量经营达标、其余低于目标", () => {
  const below = D.CHANNEL_ROI.filter(item => item.value < D.CHANNEL_ROI_TARGET);
  const ok = D.CHANNEL_ROI.filter(item => item.value >= D.CHANNEL_ROI_TARGET);
  assert.equal(D.CHANNEL_ROI_TARGET, 2.1);
  assert.ok(below.length > 0 && ok.length > 0);
  assert.ok(below.every(item => item.below && item.group === "低于目标"));
  assert.ok(ok.every(item => !item.below && item.group === "达标"));
  assert.deepEqual(ok.map(item => item.category), ["存量经营"]);
  assert.equal(D.ISSUE_MAP["roi-xinmeiti"].chart.compareLabel, "目标 1.80");
  assert.equal(D.ISSUE_MAP["report-delay"].chart.compareLabel, "SLA 100 分钟");
});

test("问题与告警数据：三类问题、三条告警，证据图与目标线完整", () => {
  assert.equal(D.ISSUES.length, 3);
  assert.deepEqual(D.ISSUES.map(issue => issue.severity), ["high", "medium", "low"]);
  D.ISSUES.forEach(issue => {
    assert.ok(issue.title && issue.summary && issue.finding && issue.impact, issue.id);
    assert.ok(issue.causes.length >= 2 && issue.recommendations.length >= 2, issue.id);
    assert.ok(issue.evidence.length >= 2, issue.id);
    assert.ok(issue.relatedMetrics.every(id => D.METRIC_MAP[id]), issue.id);
    assert.ok(issue.relatedAlerts.every(id => D.ALERT_MAP[id]), issue.id);
  });
  const roiChart = D.buildIssueChart(D.ISSUE_MAP["roi-xinmeiti"], new Date(2026, 11, 29));
  assert.equal(roiChart.data.length, 28);
  assert.equal(roiChart.labels.length, 14);
  assert.equal(roiChart.data.filter(point => point.group === "新媒体 ROI").pop().value, 1.42);
  assert.ok(roiChart.data.filter(point => point.group === "目标线").every(point => point.value === 1.8));
  assert.equal(D.buildIssueChart(D.ISSUE_MAP["idle-boards"]), null);

  assert.equal(D.ALERTS.length, 3);
  D.ALERTS.forEach(alert => {
    assert.ok(alert.title && alert.summary && alert.aiNote && alert.suggestion, alert.id);
    assert.ok(alert.timeline.length >= 2, alert.id);
    assert.ok(alert.relatedMetrics.every(id => D.METRIC_MAP[id]), alert.id);
    assert.ok(alert.relatedIssues.every(id => D.ISSUE_MAP[id]), alert.id);
  });
  assert.ok(D.ALERT_MAP["alert-login"].summary.includes("你的账号"), "异地登录告警只描述当前账号，不点名其他用户");
  assert.ok(D.ISSUES.every(issue => !/李雨航|黄佩贤/.test(issue.title + issue.summary)), "问题数据不暴露其他用户");
});

test("关注指标清洗：去重、最多 6 项、异常输入回退默认", () => {
  assert.deepEqual(D.sanitizeFollowed([]), D.DEFAULT_FOLLOWED);
  assert.deepEqual(D.sanitizeFollowed(["nope"]), D.DEFAULT_FOLLOWED);
  assert.deepEqual(D.sanitizeFollowed(["roi", "roi", "spend"]), ["roi", "spend"]);
  assert.equal(D.sanitizeFollowed(["spend", "roi", "orders", "cvr", "cac", "redeem", "complaint", "refund"]).length, D.MAX_FOLLOWED);
});

test("页面实现：GPT-Vis 双图、指标/问题/告警抽屉、确认关注与调整关注", () => {
  const page = read("assets/portal/page-ai-home.js");
  const css = read("assets/portal-ai-home.css");
  const index = read("index.html");
  const manifest = JSON.parse(read("assets/portal/manifest.json"));
  const build = read("scripts/build-standalone.cjs");
  assert.match(page, /window\.GPTVis && window\.GPTVis\.GPTVis/);
  assert.match(page, /type: "line"/);
  assert.match(page, /type: "area"/);
  assert.match(page, /type: "bar"/);
  assert.match(page, /annotations/);
  assert.match(page, /wrapper: false/);
  assert.match(page, /locale: "zh-CN"/);
  assert.match(page, /ResizeObserver/);
  assert.match(page, /MutationObserver/);
  assert.match(page, /destroy\(\)/);
  assert.match(page, /data-test="ai-home"/);
  assert.match(page, /ai-kpi-/);
  assert.match(page, /ai-issue-/);
  assert.match(page, /ai-alert-/);
  assert.match(page, /data-test="ai-detail-drawer"/);
  assert.match(page, /data-test="ai-follow-dialog"/);
  assert.match(page, /data-test="ai-follow-save"/);
  assert.match(page, /data-test="ai-ack-alert"/);
  assert.match(page, /writeStore\("ack"/);
  assert.match(page, /persistProfile\(\)/);
  assert.match(page, /profileStoreKey/);
  assert.match(page, /P\.scopeMembers/);
  assert.match(page, /parseInstruction/);
  assert.match(page, /data-test="ai-config-drawer"/);
  assert.match(page, /data-test="ai-config-apply"/);
  assert.match(page, /data-test="ai-view-open"/);
  assert.match(page, /data-test="ai-viewer-dialog"/);
  assert.match(page, /data-test="ai-metric-rule"/);
  assert.match(page, /data-test="ai-metric-edit"/);
  assert.match(page, /window\.PortalAiHomeProfile/);
  assert.match(page, /bridge\.setPage\("灵犀智析"\)/);
  assert.match(page, /bridge\.setPage\("数据告警"\)/);
  assert.match(page, /bridge\.setPage\("数据看板"\)/);
  assert.match(page, /bridge\.setPage\(board === "看板管理" \? "看板管理" : "数据看板"\)/);
  assert.match(page, /el-drawer/);
  assert.match(page, /onDrawerOpened/);
  assert.match(page, /onDrawerClosed/);
  assert.match(css, /html\[data-theme="dark"\]/);
  assert.match(css, /\.pv-ah-drawer/);
  assert.match(css, /@media \(max-width: 980px\)/);
  assert.match(css, /#aiHomeView\.manager-view/);

  assert.ok(index.includes('id="aiHomeView"'), "index.html 应有 aiHomeView 容器");
  assert.ok(index.includes("assets/portal-ai-home.css"), "index.html 应加载 AI 主页样式");
  assert.ok(index.indexOf("assets/vendor/gpt-vis.min.js") < index.indexOf("assets/portal/page-ai-home.js"), "GPT-Vis 应先于页面脚本加载");
  assert.ok(index.indexOf("assets/portal/ai-home-data.js") < index.indexOf("assets/portal/ai-home-profile.js"), "AI 主页数据应先于配置解析脚本加载");
  assert.ok(index.indexOf("assets/portal/ai-home-profile.js") < index.indexOf("assets/portal/page-ai-home.js"), "配置解析脚本应先于页面脚本加载");
  assert.ok(index.indexOf("assets/portal/page-ai-home.js") < index.indexOf("assets/portal/boot.js"), "AI 主页脚本应在 boot 前加载");
  assert.ok(fs.existsSync(path.join(root, "assets/vendor/gpt-vis.min.js")));
  assert.ok(manifest.indexOf("ai-home-data.js") >= 0 && manifest.indexOf("ai-home-data.js") < manifest.indexOf("page-ai-home.js"));
  assert.ok(manifest.indexOf("ai-home-data.js") < manifest.indexOf("ai-home-profile.js") && manifest.indexOf("ai-home-profile.js") < manifest.indexOf("page-ai-home.js"));
  assert.ok(manifest.indexOf("page-ai-home.js") < manifest.indexOf("boot.js"));
  assert.ok(build.includes("assets/portal-ai-home.css"), "独立版构建应内联 AI 主页样式");
  assert.ok(build.includes("assets/vendor/gpt-vis.min.js"), "独立版构建应内联 GPT-Vis");
  assert.ok(build.includes("assets/nav-aihome-default.svg") && build.includes("assets/nav-aihome-active.svg"), "独立版应内联 AI 主页导航图标");
  assert.ok(fs.existsSync(path.join(root, "assets/nav-aihome-default.svg")) && fs.existsSync(path.join(root, "assets/nav-aihome-active.svg")));
});
