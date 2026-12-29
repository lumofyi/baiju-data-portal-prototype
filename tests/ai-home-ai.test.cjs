/* AI 主页 v2：个人看板差异、达标值 / 计算规则重算、AI 指令解析、管理范围内切换查看成员 */
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../assets/portal/ai-home-data.js");
const P = require("../assets/portal/ai-home-profile.js");

const seedOf = name => P.sanitizeProfile(P.PROFILE_SEEDS[name], P.PROFILE_SEEDS[name]);

test("每个成员有自己的关注指标与达标值，且按岗位回落到对应默认", () => {
  const names = ["曾祥竞", "黄佩贤", "林金维", "谭嘉颖", "李雨航", "刘盾"];
  const signatures = new Set();
  names.forEach(name => {
    const profile = seedOf(name);
    assert.equal(profile.followed.length, 4, name);
    const metrics = P.followedMetricsForProfile(profile);
    assert.equal(metrics.length, 4, name);
    metrics.forEach(metric => assert.ok(metric.kpiText && metric.status.text, name + " " + metric.id));
    signatures.add(profile.followed.join(","));
  });
  assert.ok(signatures.size >= 5, "成员之间的关注指标组合应有差异");
  assert.deepEqual(seedOf("曾祥竞").followed, ["spend", "roi", "orders", "cvr"]);
  assert.deepEqual(seedOf("黄佩贤").followed, ["spend", "roi", "cac", "refund"]);
  assert.deepEqual(seedOf("李雨航").followed, ["orders", "cvr", "complaint", "refund"]);
  // 同一份演示数据，不同人的达标值不同 → 状态判定也不同
  assert.equal(P.metricMapForProfile(seedOf("曾祥竞")).roi.status.text, "低于目标 13%");
  assert.equal(P.metricMapForProfile(seedOf("黄佩贤")).roi.status.text, "低于目标 11%");
  assert.equal(P.metricMapForProfile(seedOf("黄佩贤")).cac.footRight, "目标 ≤ ¥40.00");
  // 未在种子中的成员按岗位 / 权限组回落，而不是所有人同一套
  assert.deepEqual(P.profileSeedFor({ name: "新优化师", role: "优化师", group: "优化师" }).followed, ["spend", "cvr", "cac", "complaint"]);
  assert.deepEqual(P.profileSeedFor({ name: "新分析师", role: "数据分析师", group: "只读访客" }).followed, ["orders", "cvr", "complaint", "refund"]);
  assert.deepEqual(P.profileSeedFor({ name: "未知成员", role: "成员", group: "未分配" }).followed, ["spend", "roi", "orders", "cvr"]);
});

test("计算规则与达标值改变后：指标值、状态、公式、AI 解读一起重算", () => {
  const base = D.METRIC_MAP.roi;
  const gmv = D.resolveMetric("roi", { ruleId: "gmv_cost" });
  assert.equal(gmv.rule.label, "订单金额 ÷ 消耗");
  assert.equal(gmv.rule.expression, "SUM(order_amount) / SUM(cost)");
  assert.equal(gmv.kpiText, "2.04");
  assert.equal(gmv.deltaInfo.text, "-8.5%");
  assert.equal(gmv.status.tone, "warn");
  assert.equal(gmv.status.text, "低于目标 3%");
  assert.match(gmv.aiInsight, /^近 7 日 ROI 2\.04/);
  assert.match(gmv.aiInsight, /当前按「订单金额 ÷ 消耗」口径计算/);
  assert.ok(!/1\.95 以上/.test(gmv.aiAction), "改口径后不应再出现旧口径下的固定建议数值");
  assert.notEqual(gmv.value, base.value);
  assert.equal(gmv.footRight, "目标 2.10");
  // 同一规则但调整达标值：值不变，状态改变
  const relaxed = D.resolveMetric("roi", { ruleId: "revenue_cost", target: 1.7 });
  assert.equal(relaxed.kpiText, "1.82");
  assert.equal(relaxed.status.tone, "ok");
  assert.equal(relaxed.status.text, "达成目标");
  assert.equal(relaxed.footRight, "目标 1.70");
  assert.match(relaxed.aiInsight, /达成目标/);
  // 净收入口径 & 支付成功订单口径
  assert.equal(D.resolveMetric("roi", { ruleId: "net_revenue_cost" }).kpiText, "1.69");
  assert.equal(D.resolveMetric("orders", { ruleId: "success_orders" }).kpiText, "7,079");
  assert.equal(D.resolveMetric("orders", { ruleId: "success_orders" }).status.text, "低于目标 12%");
  // 非法规则 / 达标值被清洗，不会破坏默认配置
  const clean = P.sanitizeProfile({ followed: ["roi", "roi", "nope"], targets: { spend: 10, roi: -1, cvr: 3.5, orders: 0 }, rules: { roi: "nope", orders: "success_orders" } }, seedOf("曾祥竞"));
  assert.deepEqual(clean.followed, ["roi"]);
  assert.equal(clean.targets.spend, undefined);
  assert.equal(clean.targets.roi, undefined);
  assert.equal(clean.targets.cvr, undefined);
  assert.equal(clean.rules.roi, undefined);
  assert.equal(clean.rules.orders, "success_orders");
});

test("AI 发现的问题随个人看板与达标值变化", () => {
  const zeng = P.issuesForProfile(seedOf("曾祥竞"));
  assert.deepEqual(zeng.map(issue => issue.id), ["roi-xinmeiti", "report-delay", "idle-boards"]);
  const huang = P.issuesForProfile(seedOf("黄佩贤"));
  assert.ok(huang.some(issue => issue.id === "roi-xinmeiti"));
  assert.ok(huang.some(issue => issue.id === "metric-cac"));
  assert.ok(huang.some(issue => issue.id === "metric-refund"));
  assert.ok(!huang.some(issue => issue.id === "report-delay"));
  const lin = P.issuesForProfile(seedOf("林金维"));
  assert.ok(lin.some(issue => issue.id === "report-delay"));
  assert.ok(!lin.some(issue => issue.id === "roi-xinmeiti"), "没关注 ROI 的成员不应收到 ROI 问题");
  const tan = P.issuesForProfile(seedOf("谭嘉颖"));
  const cac = tan.find(issue => issue.id === "metric-cac");
  assert.ok(cac);
  assert.equal(cac.severity, "high");
  assert.equal(cac.chart.compareValue, 38);
  assert.ok(cac.evidence.length >= 2 && cac.causes.length >= 2 && cac.recommendations.length >= 2);
  // 达标值放宽后，ROI 不再是问题
  const relaxed = P.sanitizeProfile({ followed: seedOf("曾祥竞").followed, targets: { roi: 1.6 }, rules: {} }, seedOf("曾祥竞"));
  assert.ok(!P.issuesForProfile(relaxed).some(issue => issue.id === "roi-xinmeiti"));
});

test("管理范围：与 core 的 manageScope / manageScopeAll 语义一致", () => {
  const users = [
    { name: "曾祥竞", dept: "大数据部 / 数据应用组", role: "平台管理员", group: "门户管理员", status: "启用", peopleStatus: "在职" },
    { name: "黄佩贤", dept: "投放一部 / 权益一组", role: "部门管理员", group: "门户管理员", status: "启用", peopleStatus: "在职" },
    { name: "林金维", dept: "投放一部 / 权益一组", role: "投放组长", group: "投放组长", status: "启用", peopleStatus: "在职" },
    { name: "谭嘉颖", dept: "投放一部 / 存量组", role: "优化师", group: "优化师", status: "启用", peopleStatus: "在职" },
    { name: "李雨航", dept: "增长数据 / 分析组", role: "数据分析师", group: "只读访客", status: "启用", peopleStatus: "在职" },
    { name: "刘盾", dept: "商业化中心 / 投放三组", role: "优化师", group: "未分配", status: "未分配权限组", peopleStatus: "在职" },
    { name: "梁然", dept: "商业化中心 / 投放三组", role: "优化师", group: "优化师", status: "已停用", peopleStatus: "离职" }
  ];
  const founder = users.find(user => user.name === "曾祥竞");
  founder.manageScopeAll = true;
  assert.deepEqual(P.scopeMembers(founder, users).map(user => user.name), ["黄佩贤", "林金维", "谭嘉颖", "李雨航"]);
  // 按部门配置：只命中本部门及下级部门
  const deptLeader = { name: "林金维", manageScope: ["投放一部 / 权益一组"] };
  assert.deepEqual(P.scopeMembers(deptLeader, users).map(user => user.name), ["黄佩贤"]);
  // 按成员配置
  const directLeader = { name: "黄佩贤", manageScope: ["user:谭嘉颖", "user:李雨航"] };
  assert.deepEqual(P.scopeMembers(directLeader, users).map(user => user.name), ["谭嘉颖", "李雨航"]);
  // 未配置范围：不能查看别人
  assert.deepEqual(P.scopeMembers({ name: "林金维", manageScope: [] }, users), []);
  // 不能越权
  assert.equal(P.canManageUser(deptLeader, users.find(user => user.name === "谭嘉颖")), false);
  assert.equal(P.canManageUser(founder, founder), true);
});

function parse(text, profileName = "曾祥竞", extra = {}) {
  return P.parseInstruction(text, { profile: seedOf(profileName), ownerName: profileName, ...extra });
}

test("AI 改达标值：绝对值、百分比、相对调整、区间与异常拦截", () => {
  let result = parse("把 ROI 达标值调到 2.3");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kind, "target");
  assert.equal(result.proposal.changes[0].fromText, "2.10");
  assert.equal(result.proposal.changes[0].toText, "2.30");
  assert.equal(result.proposal.previewRows[0].afterStatus, "低于目标 21%");
  assert.equal(result.proposal.nextProfile.targets.roi, 2.3);

  result = parse("ROI 目标提高 10%");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.targets.roi, 2.31);

  result = parse("把首购转化率目标设成 3.6%");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.targets.cvr, 0.036);
  assert.equal(result.proposal.previewRows[0].afterTone, "warn");

  result = parse("把获客成本达标值降到 35 元");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.targets.cac, 35);
  assert.match(result.proposal.previewRows[0].afterStatus, /高于目标 20%/);

  result = parse("把有效订单的目标从 8000 调到 9000");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.targets.orders, 9000);
  assert.equal(result.proposal.previewRows[0].afterTone, "warn");

  result = parse("把 ROI 的目标从 2.1 调到 2.3");
  assert.equal(result.proposal.nextProfile.targets.roi, 2.3);

  result = parse("把 ROI 达标值调到 2.1");
  assert.equal(result.ok, false);
  assert.match(result.reply, /无需修改/);

  result = parse("把消耗的目标调到 130 万");
  assert.equal(result.ok, false);
  assert.match(result.reply, /规模指标/);

  result = parse("把 ROI 达标值调到 面议");
  assert.equal(result.ok, false);

  result = parse("把转化率目标调到 150%");
  assert.equal(result.ok, false);
  assert.match(result.reply, /百分比/);
});

test("AI 改计算规则：公式、口径短语、不可用公式", () => {
  let result = parse("ROI 改成 订单金额 ÷ 消耗");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kind, "rule");
  assert.match(result.proposal.changes[0].toText, /订单金额 ÷ 消耗/);
  assert.equal(result.proposal.nextProfile.rules.roi, "gmv_cost");
  assert.equal(result.proposal.previewRows[0].beforeText, "1.82");
  assert.equal(result.proposal.previewRows[0].afterText, "2.04");

  result = parse("把ROI的计算规则改成 订单金额除以消耗");
  assert.equal(result.proposal.nextProfile.rules.roi, "gmv_cost");

  result = parse("ROI 不含退款");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.rules.roi, "net_revenue_cost");
  assert.match(result.proposal.changes[0].toText, /净收入 ÷ 消耗/);

  result = parse("把消耗改成含返点消耗");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.rules.spend, "cost_rebate");
  assert.equal(result.proposal.previewRows[0].afterText, "¥135.0万");

  result = parse("有效订单只算支付成功");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.rules.orders, "success_orders");
  assert.equal(result.proposal.previewRows[0].afterText, "7,079");

  result = parse("把获客成本按成功用户数算");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.rules.cac, "cost_success_users");
  assert.equal(result.proposal.previewRows[0].afterStatus, "转为正常");

  result = parse("ROI 改成 收入 ÷ 激活数");
  assert.equal(result.ok, false);
  assert.match(result.reply, /暂时对不上/);
  assert.match(result.reply, /收入 ÷ 消耗/);

  result = parse("把 ROI 口径改成 收入 ÷ 消耗");
  assert.equal(result.ok, false);
  assert.match(result.reply, /目前就是「收入 ÷ 消耗」口径/);
});

test("AI 改看板指标：增加、移除、替换、上限与多句组合", () => {
  let result = parse("把首购转化率换成退单率");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kind, "metrics");
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "refund"]);
  assert.match(result.proposal.followNote, /首购转化率/);

  result = parse("加上客服投诉率");
  assert.equal(result.ok, true);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "cvr", "complaint"]);

  result = parse("加上客服投诉率");
  result = parse("把退单率加上");
  assert.equal(result.ok, true);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "cvr", "refund"]);

  result = parse("去掉首购转化率");
  assert.equal(result.ok, true);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders"]);

  result = parse("把首购转化率从看板移除");
  assert.equal(result.ok, true);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders"]);

  result = parse("去掉客服投诉率");
  assert.equal(result.ok, false);
  assert.match(result.reply, /本来就没有/);

  const almostFull = P.sanitizeProfile({ followed: ["spend", "roi", "orders", "cvr", "cac", "redeem"], targets: {}, rules: {} }, seedOf("曾祥竞"));
  result = P.parseInstruction("加上客服投诉率", { profile: almostFull, ownerName: "曾祥竞" });
  assert.equal(result.ok, false);
  assert.match(result.reply, /最多关注 6 项/);

  result = parse("去掉 ROI");
  assert.equal(result.ok, true);
  const three = result.proposal.nextProfile;
  three.followed = ["roi"];
  const onlyOne = P.sanitizeProfile({ followed: ["roi"], targets: {}, rules: {} }, seedOf("曾祥竞"));
  result = P.parseInstruction("去掉 ROI", { profile: onlyOne, ownerName: "曾祥竞" });
  assert.equal(result.ok, false);
  assert.match(result.reply, /至少保留 1 项/);

  result = parse("把 ROI 目标提高 10%，并把首购转化率换成退单率");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes.length, 2);
  assert.equal(result.proposal.nextProfile.targets.roi, 2.31);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "refund"]);

  result = parse("恢复默认");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kindLabel, "重置看板");
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "cvr"]);

  result = parse("把 ROI 恢复默认");
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kind, "resetMetric");
});

test("AI 配置助手支持指标上下文与无法理解时的引导", () => {
  let result = P.parseInstruction("达标值调到 2.2", { profile: seedOf("曾祥竞"), ownerName: "曾祥竞", contextMetricId: "roi" });
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.targets.roi, 2.2);
  result = P.parseInstruction("改成 订单金额 ÷ 消耗", { profile: seedOf("曾祥竞"), ownerName: "曾祥竞", contextMetricId: "roi" });
  assert.equal(result.ok, true);
  assert.equal(result.proposal.nextProfile.rules.roi, "gmv_cost");
  result = P.parseInstruction("从看板移除", { profile: seedOf("曾祥竞"), ownerName: "曾祥竞", contextMetricId: "roi" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "orders", "cvr"]);
  result = parse("你好");
  assert.equal(result.ok, false);
  assert.ok(result.suggestions.length >= 2);
  result = parse("看板上有哪些指标");
  assert.equal(result.ok, false);
  assert.match(result.reply, /关注 4 项指标/);
  // 处于单指标上下文时「恢复默认」只重置该指标；要整块看板重置必须明确说「整个看板」
  const modified = P.sanitizeProfile({ followed: ["spend", "roi", "orders", "refund"], targets: { roi: 2.3, orders: 9000 }, rules: { roi: "gmv_cost" } }, seedOf("曾祥竞"));
  result = P.parseInstruction("恢复默认", { profile: modified, ownerName: "曾祥竞", contextMetricId: "roi" });
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kind, "resetMetric");
  assert.equal(result.proposal.nextProfile.targets.roi, undefined);
  assert.equal(result.proposal.nextProfile.rules.roi, undefined);
  assert.equal(result.proposal.nextProfile.targets.orders, 9000);
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "refund"]);
  result = P.parseInstruction("恢复整个看板默认", { profile: modified, ownerName: "曾祥竞", contextMetricId: "roi" });
  assert.equal(result.ok, true);
  assert.equal(result.proposal.changes[0].kindLabel, "重置看板");
  assert.deepEqual(result.proposal.nextProfile.followed, ["spend", "roi", "orders", "cvr"]);
  assert.equal(result.proposal.nextProfile.targets.orders, undefined);
});
