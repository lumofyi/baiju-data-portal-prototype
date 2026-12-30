/* AI 工作台：居中详情弹窗 + 业务线视角（数据拆分、按线问题/告警、按线看板配置） */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const D = require("../assets/portal/ai-home-data.js");
const P = require("../assets/portal/ai-home-profile.js");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const seed = P.profileSeedFor({ name: "曾祥竞" });

test("业务线视角：全部业务线是汇总，各业务线指标、渠道与问题按线拆分", () => {
  assert.deepEqual(D.BUSINESS_LINES, ["全部业务线", "权益", "存量", "保险", "号卡"]);
  assert.deepEqual(D.resolveMetric("roi"), D.METRIC_MAP.roi, "未指定业务线时必须与原有默认数据完全一致");
  assert.equal(D.normalizeLine("不存在的业务线"), D.ALL_LINES);
  assert.equal(D.normalizeLine("保险"), "保险");

  const lines = D.BUSINESS_LINES.slice(1);
  const allSpend = D.METRIC_MAP.spend.value;
  const lineSpends = lines.map(line => D.resolveMetric("spend", { line }));
  lineSpends.forEach((metric, index) => {
    assert.ok(metric.value > 0 && metric.value < allSpend);
    assert.ok(metric.aiInsight.startsWith("【" + lines[index] + "】"), "业务线解读应带上所属业务线");
  });
  const spendTotal = lineSpends.reduce((total, metric) => total + metric.value, 0);
  assert.ok(Math.abs(spendTotal - allSpend) / allSpend < 0.01, "各业务线消耗合计应约等于全部业务线");
  const orderTargets = lines.map(line => D.resolveMetric("orders", { line }).target);
  assert.equal(orderTargets.reduce((total, value) => total + value, 0), D.METRIC_MAP.orders.target, "汇总目标按权重拆分到各业务线");

  const existingChannels = D.channelsForLine("存量");
  assert.ok(existingChannels.length >= 4 && existingChannels.some(item => item.category === "老客复购"));
  assert.ok(!D.channelsForLine("保险").some(item => item.category === "权益业务"), "渠道结构应随业务线变化");
  assert.equal(D.channelsForLine(D.ALL_LINES).length, D.CHANNEL_ROI.length);
});

test("按业务线重算看板指标、问题与 AI 修改预览，默认口径不回归", () => {
  const allIssues = P.issuesForProfile(seed).map(issue => issue.id);
  const existingIssues = P.issuesForProfile(seed, "存量").map(issue => issue.id);
  assert.ok(allIssues.includes("roi-xinmeiti"));
  assert.ok(!existingIssues.includes("roi-xinmeiti"), "存量业务线 ROI 已达标，不应再出现新媒体 ROI 异常");
  assert.ok(P.issuesForProfile(seed, "权益").some(issue => issue.id === "roi-xinmeiti"));
  assert.ok(P.issuesForProfile(seed, "保险").some(issue => issue.id === "metric-cvr"));

  const allRoi = P.metricMapForProfile(seed).roi;
  const existingRoi = P.metricMapForProfile(seed, "存量").roi;
  assert.notEqual(existingRoi.value, allRoi.value);
  assert.equal(existingRoi.status.tone, "ok");
  assert.equal(P.followedMetricsForProfile(seed, "保险")[0].kpiText, D.resolveMetric("spend", { line: "保险" }).kpiText);

  const proposalAll = P.parseInstruction("把ROI达标值调到2.30", { profile: seed, ownerName: "曾祥竞", seed });
  const proposalInsurance = P.parseInstruction("把ROI达标值调到2.30", { profile: seed, ownerName: "曾祥竞", seed, line: "保险" });
  const proposalExisting = P.parseInstruction("把ROI达标值调到2.30", { profile: seed, ownerName: "曾祥竞", seed, line: "存量" });
  assert.equal(proposalInsurance.ok, true);
  assert.equal(proposalInsurance.proposal.nextProfile.targets.roi, 2.3);
  assert.equal(proposalInsurance.proposal.previewRows[0].afterStatus, "低于目标 25%");
  assert.equal(proposalExisting.proposal.previewRows[0].afterStatus, "低于目标 5%");
  assert.notEqual(proposalInsurance.proposal.previewRows[0].afterStatus, proposalAll.proposal.previewRows[0].afterStatus);
});

test("AI 主页详情为居中对话框，工作台提供业务线切换并按业务线保存配置", () => {
  const page = read("assets/portal/page-ai-home.js");
  const css = read("assets/portal-ai-home.css");

  assert.match(page, /<el-dialog\s+v-model="drawerOpen"\s+width="820px"\s+append-to-body\s+align-center[\s\S]*?class="pv-ah-drawer pv-ah-detail-dialog"[\s\S]*?data-test="ai-detail-drawer"/);
  assert.match(css, /\.el-dialog\.pv-ah-detail-dialog\s*\{/);
  assert.match(css, /\.pv-ah-detail-dialog \.el-dialog__body\s*\{/);
  assert.match(css, /\.pv-ah-detail-dialog \.pv-ah-drawer-inner\s*\{/);
  assert.match(css, /\.pv-ah-line-switch\s*\{/);

  assert.match(page, /data-test="ai-line-switch"/);
  assert.match(page, /@click="setBusinessLine\(line\)"/);
  assert.match(page, /businessLines\(\) \{ return D\.BUSINESS_LINES\.slice\(\); \},/);
  assert.match(page, /profileStoreKey\(ownerName, line\)/);
  assert.match(page, /base \+ ":line:" \+ line/);
  assert.match(page, /setBusinessLine\(line\)\s*\{[\s\S]*?D\.normalizeLine\(line\)[\s\S]*?this\.profile = loadProfileFor\(this\.ownerName, this\.ownerUser, this\.businessLine\)/);
  assert.match(page, /loadProfileFor\(self, loginUser\(\), this\.businessLine\)/);
  assert.match(page, /loadProfileFor\(target, state\.users\.find\(user => user\.name === target\) \|\| loginUser\(\), this\.businessLine\)/);
  assert.match(page, /localStorage\.setItem\(profileStoreKey\(this\.ownerName, this\.businessLine\), JSON\.stringify\(payload\)\)/);
  assert.match(page, /P\.parseInstruction\(text, \{[\s\S]*?line: this\.businessLine/);
  assert.match(page, /P\.followedMetricsForProfile\(p, this\.businessLine\)/);
});
