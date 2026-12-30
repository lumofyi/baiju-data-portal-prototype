/**
 * AI 主页 · 个人看板配置与 AI 改口径：
 *  - 每个成员有自己的关注指标 / 达标值 / 计算规则（PROFILE_SEEDS，未命中时按岗位回落）
 *  - 指标按「口径规则 + 达标值」实时重算（依赖 ai-home-data.js 的 resolveMetric）
 *  - 管理范围与 core.js 的 manageScope / manageScopeAll 口径一致，用于领导切换查看成员看板
 *  - parseInstruction 把自然语言解析成结构化变更（达标值 / 计算规则 / 关注指标），生成可确认的预览，不直接落库
 * 浏览器挂在 window.PortalAiHomeProfile，单元测试可直接 require。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./ai-home-data.js"));
  else root.PortalAiHomeProfile = factory(root.PortalAiHomeData);
})(typeof self !== "undefined" ? self : this, function (D) {
  "use strict";

  const FOLLOW_KEY = "followed";
  const PROFILE_PREFIX = "portalAiHome:profile:";

  const PROFILE_SEEDS = {
    "曾祥竞": { followed: ["spend", "roi", "orders", "cvr"], targets: {}, rules: {} },
    "黄佩贤": { followed: ["spend", "roi", "cac", "refund"], targets: { roi: 2.05, cac: 40, refund: 0.012 }, rules: {} },
    "林金维": { followed: ["spend", "orders", "cvr", "redeem"], targets: { orders: 8200, cvr: 0.033, redeem: 0.67 }, rules: {} },
    "谭嘉颖": { followed: ["spend", "cvr", "cac", "complaint"], targets: { cvr: 0.035, cac: 38, complaint: 0.01 }, rules: {} },
    "李雨航": { followed: ["orders", "cvr", "complaint", "refund"], targets: { cvr: 0.032, complaint: 0.008, refund: 0.012 }, rules: {} },
    "刘盾": { followed: ["roi", "cvr", "cac", "refund"], targets: { roi: 1.9, cac: 36 }, rules: {} }
  };

  const ROLE_FALLBACKS = {
    "平台管理员": "曾祥竞",
    "部门管理员": "黄佩贤",
    "投放组长": "林金维",
    "优化师": "谭嘉颖",
    "数据分析师": "李雨航",
    "只读访客": "李雨航"
  };

  const MAX_FOLLOWED = 6;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function round(value, digits) { const n = Number(value); const p = Math.pow(10, digits || 0); return Math.round(n * p) / p; }
  function isPercentMetric(metric) { return String(metric.format || "").indexOf("percent") === 0; }

  /** 成员默认看板：先看姓名，再看岗位 / 权限组，最后回落默认 */
  function profileSeedFor(user) {
    const name = typeof user === "string" ? user : (user && user.name) || "";
    if (PROFILE_SEEDS[name]) return clone(PROFILE_SEEDS[name]);
    if (user && typeof user === "object") {
      const role = user.role || "";
      const group = user.group || "";
      const key = ROLE_FALLBACKS[role] || ROLE_FALLBACKS[group];
      if (key && PROFILE_SEEDS[key]) return clone(PROFILE_SEEDS[key]);
    }
    return clone(PROFILE_SEEDS["曾祥竞"]);
  }

  function sanitizeFollowed(list, fallback) {
    const source = Array.isArray(list) && list.length ? list : (Array.isArray(fallback) && fallback.length ? fallback : D.DEFAULT_FOLLOWED);
    const seen = new Set();
    const result = [];
    source.forEach(id => {
      if (D.METRIC_MAP[id] && !seen.has(id)) { seen.add(id); result.push(id); }
    });
    if (!result.length) return (fallback && fallback.length ? fallback : D.DEFAULT_FOLLOWED).slice(0, MAX_FOLLOWED);
    return result.slice(0, MAX_FOLLOWED);
  }

  function sanitizeTarget(id, value) {
    const metric = D.METRIC_MAP[id];
    if (!metric || metric.targetMode === null || metric.targetMode === undefined) return undefined;
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return undefined;
    if (isPercentMetric(metric)) {
      if (num >= 1.5) return undefined;
      return round(num, 4);
    }
    if (metric.format === "int") return Math.max(1, Math.round(num));
    if (id === "roi") return num < 100 ? round(num, 2) : undefined;
    return num < 100000 ? round(num, 2) : undefined;
  }

  function sanitizeProfile(input, fallbackSeed) {
    const seed = fallbackSeed ? clone(fallbackSeed) : profileSeedFor((input && input.name) || "");
    const source = input && typeof input === "object" ? input : {};
    const followed = sanitizeFollowed(source.followed, seed.followed);
    const targets = {};
    if (source.targets && typeof source.targets === "object") {
      Object.keys(source.targets).forEach(id => {
        const value = sanitizeTarget(id, source.targets[id]);
        if (value !== undefined) targets[id] = value;
      });
    }
    const rules = {};
    if (source.rules && typeof source.rules === "object") {
      Object.keys(source.rules).forEach(id => {
        const options = D.RULE_OPTIONS[id] || [];
        const hit = options.find(item => item.id === source.rules[id]);
        if (hit) rules[id] = hit.id;
      });
    }
    return { followed, targets, rules };
  }

  function metricsForProfile(profile, line) {
    const clean = sanitizeProfile(profile || {});
    return D.METRICS.map(base => D.resolveMetric(base.id, {
      ruleId: clean.rules[base.id],
      target: Object.prototype.hasOwnProperty.call(clean.targets, base.id) ? clean.targets[base.id] : undefined,
      line: line || D.ALL_LINES
    })).filter(Boolean);
  }

  function metricMapForProfile(profile, line) {
    const map = {};
    metricsForProfile(profile, line).forEach(metric => { map[metric.id] = metric; });
    return map;
  }

  function followedMetricsForProfile(profile, line) {
    const clean = sanitizeProfile(profile || {});
    const map = metricMapForProfile(clean, line);
    return clean.followed.map(id => map[id]).filter(Boolean);
  }

  /* ===== 管理范围：与 core.js 的 manageScope / manageScopeAll 语义保持一致 ===== */

  function isUserScopeItem(item) { return typeof item === "string" && item.indexOf("user:") === 0; }

  function canManageUser(manager, member) {
    if (!manager || !member) return false;
    if (manager.name === member.name) return true;
    if (manager.manageScopeAll) return true;
    const scope = Array.isArray(manager.manageScope) ? manager.manageScope.filter(Boolean) : [];
    if (!scope.length) return false;
    return scope.some(item => {
      if (isUserScopeItem(item)) return item.slice(5) === member.name;
      const dept = member.dept || "";
      return dept === item || dept.indexOf(item + " / ") === 0;
    });
  }

  /** 管理范围内、已分配权限组且在职的成员（不含自己）；没有配置管理范围时返回空数组 */
  function scopeMembers(manager, users) {
    if (!manager || !Array.isArray(users)) return [];
    return users.filter(user => {
      if (!user || user.name === manager.name) return false;
      if (user.peopleStatus === "离职" || user.status === "已停用") return false;
      if (!user.group || user.group === "未分配") return false;
      return canManageUser(manager, user);
    });
  }

  /* ===== 由指标与告警生成 AI 问题卡片 ===== */

  function buildMetricIssue(metric) {
    if (!metric) return null;
    const danger = metric.status.tone === "danger";
    const warn = metric.status.tone === "warn";
    const severity = danger ? "high" : warn ? "medium" : "low";
    const target = metric.target;
    let chart;
    if (target !== null && target !== undefined) {
      const isPct = isPercentMetric(metric);
      chart = {
        type: "line",
        days: 14,
        values: metric.series.slice(-14),
        symbol: metric.short,
        compareName: "目标线",
        compareLabel: "目标 " + D.formatMetricValue(metric, target),
        compareValue: target,
        format: metric.tooltipFormat || (isPct ? ".2%" : ".2f"),
        axisFormat: metric.axisFormat || (isPct ? ".1%" : ".1f")
      };
    }
    const evidence = (metric.drivers || []).slice(0, 3).map(driver => ({ label: driver.name, value: driver.impact, hint: driver.detail }));
    if (evidence.length < 2) {
      evidence.push({ label: "当前值（近 7 日）", value: metric.kpiText, hint: "上周期 " + metric.prevText });
      evidence.push({ label: "较上周期", value: metric.deltaInfo.text, hint: metric.deltaInfo.tone === "bad" ? "变化方向需要关注" : "变化平稳" });
    }
    const causes = (metric.drivers || []).slice(0, 3).map(driver => driver.name + "：" + driver.detail);
    if (causes.length < 2) causes.push("目标与上周期存在差距，需要结合渠道与投放动作进一步排查");
    const recommendations = [metric.aiAction, "把「" + metric.label + "」保持为每日关注，连续观察 3 天是否回到目标区间"].filter(Boolean);
    return {
      id: "metric-" + metric.id,
      dynamic: true,
      severity,
      severityLabel: severity === "high" ? "高" : severity === "medium" ? "中" : "低",
      severityText: severity === "high" ? "建议今日处理" : severity === "medium" ? "建议今日跟进" : "本周可处理",
      tone: danger ? "danger" : warn ? "warn" : "info",
      category: "业务波动",
      title: metric.status.tone === "ok" ? (metric.label + " 环比 " + metric.deltaInfo.text) : (metric.label + " " + metric.status.text),
      summary: metric.aiInsight.split("。")[0] + "。",
      time: "今天 09:30",
      impact: target !== null && target !== undefined
        ? ("目标 " + D.formatMetricValue(metric, target) + " · 上周期 " + metric.prevText)
        : ("上周期 " + metric.prevText),
      finding: metric.aiInsight + " " + (metric.aiAction || ""),
      evidence,
      chart,
      causes: causes.slice(0, 3),
      recommendations: recommendations.slice(0, 3),
      question: metric.question,
      board: (metric.boards && metric.boards[0]) || "数据看板",
      relatedAlerts: metric.relatedAlerts || [],
      relatedMetrics: [metric.id]
    };
  }

  /** 按个人看板（关注指标 / 口径 / 达标值）生成 AI 发现的问题 */
  function issuesForProfile(profile, line) {
    const clean = sanitizeProfile(profile || {});
    const metrics = metricMapForProfile(clean, line);
    const list = [];
    const roi = metrics.roi;
    if (clean.followed.indexOf("roi") >= 0 && roi && roi.status.tone !== "ok") list.push(D.ISSUE_MAP["roi-xinmeiti"]);
    if (clean.followed.indexOf("orders") >= 0) list.push(D.ISSUE_MAP["report-delay"]);
    const attention = clean.followed
      .map(id => metrics[id])
      .filter(metric => metric && metric.id !== "roi" && metric.id !== "orders" && (metric.status.tone !== "ok" || metric.deltaInfo.tone === "bad"));
    attention.slice(0, 2).forEach(metric => { const issue = buildMetricIssue(metric); if (issue) list.push(issue); });
    if (list.length < 3) list.push(D.ISSUE_MAP["idle-boards"]);
    const rank = issue => issue.severity === "high" ? 0 : issue.severity === "medium" ? 1 : 2;
    const ranked = list.slice().sort((a, b) => rank(a) - rank(b));
    if (line && line !== D.ALL_LINES) {
      const allowed = D.lineScope(line).issues;
      return ranked.filter(item => item.dynamic || allowed.indexOf(item.id) >= 0).slice(0, 3);
    }
    return ranked.slice(0, 3);
  }

  /* ===== 自然语言解析：把「改达标值 / 改计算规则 / 增加、移除、替换指标」变成结构化变更 ===== */

  const METRIC_ALIASES = [
    ["spend", ["近7日消耗", "投放消耗", "现金消耗", "消耗", "花费", "spend"]],
    ["roi", ["近7日roi", "投入产出比", "投产比", "roi"]],
    ["orders", ["近7日有效订单", "有效订单量", "有效订单数", "有效订单", "订单量", "订单数", "订单"]],
    ["cvr", ["首购转化率", "首购转化", "新客转化率", "转化率", "cvr"]],
    ["cac", ["新客获客成本", "获客成本", "新客成本", "cac"]],
    ["redeem", ["权益核销率", "核销率", "redeem"]],
    ["complaint", ["客服投诉率", "投诉率", "complaint"]],
    ["refund", ["退单率", "退款率", "refund"]]
  ];
  const SORTED_ALIASES = [];
  METRIC_ALIASES.forEach(pair => pair[1].forEach(alias => SORTED_ALIASES.push({ id: pair[0], alias: alias.toLowerCase() })));
  SORTED_ALIASES.sort((a, b) => b.alias.length - a.alias.length);

  const METRIC_SHORT = { spend: "消耗", roi: "ROI", orders: "有效订单", cvr: "首购转化率", cac: "获客成本", redeem: "权益核销率", complaint: "客服投诉率", refund: "退单率" };
  const TARGET_KEYWORDS = /达标值|目标值|目标线|目标|阈值|预警线|标准值/;
  const RULE_KEYWORDS = /计算规则|口径|公式|算法|统计方式/;
  const FORMULA_OPERATORS = /÷|\/|除以/;
  const RULE_PHRASE_HINT = /剔除|不含|扣除退款|扣掉退款|去掉退款|去除退款|只算|只看|只统计|按点击|按激活|按发放|按金额|按账面|平台回传|账面|含返点|支付成功|成功用户|发放数|领取数|投诉用户|退款金额|实付金额|净收入|有效提单|订单金额|成交金额|gmv/;
  const RESET_RE = /恢复默认|重置看板|恢复默认指标|还原默认|恢复整个看板|重置整个看板/;

  function norm(text) { return String(text || "").replace(/\s+/g, "").replace(/％/g, "%").replace(/／/g, "/"); }

  function findMetricIds(text) {
    let work = String(text || "").toLowerCase();
    const hits = [];
    SORTED_ALIASES.forEach(item => {
      let from = 0;
      while (true) {
        const idx = work.indexOf(item.alias, from);
        if (idx < 0) break;
        hits.push({ id: item.id, index: idx });
        work = work.slice(0, idx) + "#".repeat(item.alias.length) + work.slice(idx + item.alias.length);
        from = idx + item.alias.length;
      }
    });
    hits.sort((a, b) => a.index - b.index);
    const ids = [];
    const seen = new Set();
    hits.forEach(hit => { if (!seen.has(hit.id)) { seen.add(hit.id); ids.push(hit.id); } });
    return ids;
  }

  function splitClauses(text) {
    return String(text || "")
      .replace(/[\r\n]+/g, "，")
      .split(/[，,；;。]+|(?=然后|并且|同时|另外|再把|并再|并把|并将|并改|并加|并移|并删)/)
      .map(part => part.trim())
      .filter(Boolean);
  }

  function availableRuleLabels(metricId) {
    return (D.RULE_OPTIONS[metricId] || []).map(rule => rule.label).join("、");
  }

  function formatTargetForSuggestion(metric) {
    const target = metric.target;
    if (target === null || target === undefined) return "";
    if (isPercentMetric(metric)) return ((target * 100).toFixed(isPercentMetric(metric) && metric.format === "percent1" ? 1 : 2) + "%");
    if (metric.id === "orders") return String(Math.round(target));
    return String(target);
  }

  function defaultSuggestions(ctx, metricId) {
    const id = metricId || ctx.contextMetricId || "roi";
    const metric = ctx.metricMap[id] || D.METRIC_MAP[id] || D.METRIC_MAP.roi;
    const list = [];
    if (metric.target !== null && metric.target !== undefined) {
      const pct = isPercentMetric(metric);
      const next = pct ? (metric.target * 1.05) : (metric.id === "orders" ? Math.round(metric.target * 1.08 / 100) * 100 : round(metric.target * 1.05, 2));
      const text = pct ? (next * 100).toFixed(metric.format === "percent1" ? 1 : 2) + "%" : String(next);
      list.push("把 " + METRIC_SHORT[metric.id] + " 达标值调到 " + text);
    }
    const rules = D.RULE_OPTIONS[metric.id] || [];
    if (rules.length > 1) list.push("把 " + METRIC_SHORT[metric.id] + " 改成 " + rules[1].label);
    if (ctx.profile.followed.length > 1 && ctx.profile.followed.indexOf(metric.id) >= 0) list.push("把 " + METRIC_SHORT[metric.id] + " 从看板移除");
    list.push("把首购转化率换成退单率");
    return [...new Set(list)].slice(0, 4);
  }

  function roundForMetric(metric, value) {
    if (metric.format === "int") return Math.round(value);
    if (isPercentMetric(metric)) return round(value, 4);
    return round(value, 2);
  }

  function parseTargetValue(rawToken, metric) {
    const token = String(rawToken || "").replace(/\s+/g, "");
    const hasWan = /万/.test(token);
    const hasPercent = /[%]/.test(token);
    const hasPt = /pt|个百分点/i.test(token);
    const num = Number((token.match(/\d+(?:\.\d+)?/) || [""])[0]);
    if (!Number.isFinite(num)) return { error: "没听清要调到多少，可以写成 2.30、3.5% 这样的数值。" };
    if (hasPt) return { error: "达标值请写绝对值，例如把转化率目标调到 3.60%。" };
    if (isPercentMetric(metric)) {
      if (hasPercent) return { ok: true, value: num / 100 };
      return { ok: true, value: num > 1 ? num / 100 : num };
    }
    if (hasPercent) return { error: "「" + METRIC_SHORT[metric.id] + "」的达标值请直接写数值，例如 2.30。" };
    return { ok: true, value: num * (hasWan ? 10000 : 1) };
  }

  function parseClause(clauseRaw, ctx) {
    let clause = norm(clauseRaw);
    clause = clause.replace(/^(另外|然后|并且|同时|再|并|还有|以及|麻烦|请|帮我|帮忙|想要|我想|我要)+/, "");
    if (!clause) return null;
    const rawIds = findMetricIds(clause);

    // 恢复默认（整个看板或单个指标）
    if (RESET_RE.test(clause)) {
      const wholeBoard = /整个看板|全部指标|全看板|看板全部/.test(clause);
      if (!wholeBoard && rawIds.length) {
        if (rawIds.length > 1) return { error: "恢复默认一次只支持一个指标，请分别说明。" };
        return { action: { type: "resetMetric", metricId: rawIds[0] } };
      }
      // 在「正在修改某个指标」的上下文里，直接说「恢复默认」只重置该指标；要重置整块看板需明确说「整个看板」
      if (!wholeBoard && ctx.contextMetricId) return { action: { type: "resetMetric", metricId: ctx.contextMetricId } };
      return { action: { type: "reset" } };
    }

    // 1) 达标值：目标 / 达标值 / 阈值……
    const targetHit = clause.match(TARGET_KEYWORDS);
    if (targetHit) {
      const kwIndex = targetHit.index;
      const kwLen = targetHit[0].length;
      const before = clause.slice(0, kwIndex);
      const beforeIds = findMetricIds(before);
      if (beforeIds.length > 1) return { error: "一次只能设置一个指标的达标值，请分别说明要改哪几个指标。" };
      let metricId = beforeIds.length ? beforeIds[beforeIds.length - 1] : "";
      if (!metricId && rawIds.length === 1) metricId = rawIds[0];
      if (!metricId) metricId = ctx.contextMetricId || "";
      if (!metricId) return { error: "要改哪个指标的达标值？可以带上指标名，例如「把 ROI 达标值调到 2.30」。" };
      const metric = ctx.metricMap[metricId] || D.METRIC_MAP[metricId];
      if (!metric || metric.target === null || metric.target === undefined) {
        return { error: "「" + (METRIC_SHORT[metricId] || metricId) + "」是规模指标，目前没有达标值。可以改它的计算规则，或选择 ROI、转化率、获客成本等指标设置目标。" };
      }
      const remainder = clause.slice(kwIndex + kwLen);
      const rel = remainder.match(/(提高|上调|增加|调高|拉高|提升|降低|下调|减少|调低|压降|降|减)(?!到|至|为|成|了)\s*(\d+(?:\.\d+)?)\s*%/);
      if (rel) {
        const pct = Number(rel[2]);
        if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return { error: "相对调整请用 1%–100% 之间的百分比。" };
        const up = /提高|上调|增加|调高|拉高|提升/.test(rel[1]);
        const next = roundForMetric(metric, metric.target * (1 + (up ? 1 : -1) * pct / 100));
        if (!(next > 0)) return { error: "调整后的达标值需要大于 0。" };
        return { action: { type: "target", metricId, value: next, relative: (up ? "+" : "-") + pct + "%" } };
      }
      const connectorRe = /(?:调整为|调整到|调整成|调整至|改到|改成|改为|调到|调成|降至|降到|升到|提高到|提到|设为|设成|设置成|设置到|定在|定为|调为|为|是|到)\s*([¥￥]?\s*\d+(?:\.\d+)?\s*(?:万|元|%|pt|个百分点)?)/g;
      let token = "";
      let m;
      while ((m = connectorRe.exec(remainder))) token = m[1];
      if (!token) {
        const plain = remainder.match(/([¥￥]?\s*\d+(?:\.\d+)?\s*(?:万|元|%|pt|个百分点)?)/);
        if (plain) token = plain[1];
      }
      if (!token) {
        // 带「目标」但没数字，若同时是在描述口径/公式，则继续按计算规则解析
        if (RULE_KEYWORDS.test(clause) || FORMULA_OPERATORS.test(clause) || RULE_PHRASE_HINT.test(clause)) {
          // fall through to rule section
        } else {
          return { error: "没看到要调整到多少，可以这样说：把 " + METRIC_SHORT[metricId] + " 达标值调到 " + formatTargetForSuggestion(metric) + "。" };
        }
      } else {
        const parsed = parseTargetValue(token, metric);
        if (parsed.error) return { error: parsed.error };
        let value = parsed.value;
        if (isPercentMetric(metric)) {
          if (!(value > 0 && value < 1.5)) return { error: "百分比达标值请用 3.50% 这样的格式（小于 150%）。" };
        } else if (metric.format === "int") {
          value = Math.round(value);
          if (value < 1) return { error: "达标值需要大于 0。" };
        } else if (metric.id === "roi") {
          if (!(value > 0 && value < 100)) return { error: "ROI 达标值请写 0–100 之间的数值，例如 2.30。" };
          value = round(value, 2);
        } else {
          if (!(value > 0 && value < 100000)) return { error: "达标值请写一个大于 0 的合理数值。" };
          value = round(value, 2);
        }
        if (Math.abs(value - metric.target) < 1e-9) {
          return { error: "「" + METRIC_SHORT[metricId] + "」目前的达标值就是 " + D.formatMetricValue(metric, metric.target) + "，无需修改。" };
        }
        return { action: { type: "target", metricId, value } };
      }
    }

    // 2) 计算规则 / 口径 / 公式
    const hasFormula = FORMULA_OPERATORS.test(clause);
    const ruleTrigger = RULE_KEYWORDS.test(clause) || hasFormula || (rawIds.length > 0 && RULE_PHRASE_HINT.test(clause));
    if (ruleTrigger && !(/换成|替换成|替换为/.test(clause) && rawIds.length > 1 && !RULE_KEYWORDS.test(clause) && !hasFormula)) {
      const connRe = /(?:计算规则|口径|公式|算法|统计方式)?\s*(?:调整为|调整到|调整成|调整至|改到|改成|改为|换成|替换成|替换为|改用|用|按|为|是|=|＝)\s*/;
      const conn = clause.match(connRe);
      const prefix = conn ? clause.slice(0, conn.index) : clause;
      let formulaPart = conn ? clause.slice(conn.index + conn[0].length) : "";
      const prefixIds = findMetricIds(prefix);
      let metricId = prefixIds.length ? prefixIds[prefixIds.length - 1] : "";
      if (!metricId) {
        const allIds = findMetricIds(clause);
        if (allIds.length === 1) metricId = allIds[0];
      }
      if (!metricId) metricId = ctx.contextMetricId || "";
      if (!metricId) return { error: "要改哪个指标的计算规则？可以这样说：把 ROI 改成 订单金额 ÷ 消耗。" };
      const metric = ctx.metricMap[metricId] || D.METRIC_MAP[metricId];
      const rules = (metric && metric.rules) || D.RULE_OPTIONS[metricId] || [];
      if (!rules.length) return { error: "「" + METRIC_SHORT[metricId] + "」暂时没有可切换的计算规则。" };
      let rule = null;
      // 2.1 公式：分子 ÷ 分母
      if (hasFormula) {
        formulaPart = formulaPart.replace(/(来算|计算|口径|规则|公式|呢|吧|啊)+$/g, "");
        const opMatch = formulaPart.match(/÷|\/|除以/);
        if (!opMatch) return { error: "公式没看完整，可以写成「分子 ÷ 分母」，例如 订单金额 ÷ 消耗。" };
        const opIndex = opMatch.index;
        const numText = formulaPart.slice(0, opIndex);
        const denText = formulaPart.slice(opIndex + opMatch[0].length);
        if (!numText || !denText) return { error: "公式需要分子和分母，例如 订单金额 ÷ 消耗。" };
        let best = null;
        rules.forEach(item => {
          const bestTerm = (text, terms) => (terms || []).reduce((max, term) => (text.indexOf(term) >= 0 ? Math.max(max, term.length) : max), 0);
          const ns = bestTerm(numText, item.numeratorTerms);
          const ds = bestTerm(denText, item.denominatorTerms);
          const score = ns && ds ? 1000 + ns + ds : 0;
          if (score && (!best || score > best.score)) best = { rule: item, score };
        });
        if (!best) {
          return { error: "这个公式我暂时对不上「" + METRIC_SHORT[metricId] + "」可用的口径。可选：" + availableRuleLabels(metricId) + "。例如：把 " + METRIC_SHORT[metricId] + " 改成 " + rules[0].label + "。" };
        }
        rule = best.rule;
      } else {
        // 2.2 口径短语：剔除退款、只算支付成功、按点击人数……
        const checkText = formulaPart || clause;
        let best = null;
        rules.forEach(item => {
          (item.aliases || []).forEach(alias => {
            const key = alias.toLowerCase();
            if (checkText.indexOf(key) >= 0 && (!best || key.length > best.length)) best = { rule: item, length: key.length };
          });
        });
        if (!best && formulaPart) {
          const compact = norm(formulaPart).toLowerCase();
          rules.forEach(item => {
            const label = norm(item.label).toLowerCase();
            const expr = norm(item.expression).toLowerCase();
            if (label && (compact.indexOf(label) >= 0 || label.indexOf(compact) >= 0) && (!best || label.length > best.length)) best = { rule: item, length: label.length };
            else if (expr && compact === expr && !best) best = { rule: item, length: expr.length };
          });
        }
        if (!best) {
          return { error: "没认出这个口径。可选：" + availableRuleLabels(metricId) + "。可以这样说：把 " + METRIC_SHORT[metricId] + " 改成 " + (rules[1] || rules[0]).label + "。" };
        }
        rule = best.rule;
      }
      if (metric.rule && metric.rule.id === rule.id) {
        return { error: "「" + METRIC_SHORT[metricId] + "」目前就是「" + rule.label + "」口径，无需修改。" };
      }
      return { action: { type: "rule", metricId, ruleId: rule.id } };
    }

    // 3) 替换指标：把 A 换成 B
    if (/换成|替换成|替换为|改成|改为|换成→|->/.test(clause) && !/\d/.test(clause)) {
      const rep = clause.match(/^(.*?)(?:换成|替换成|替换为|改成|改为)(.*)$/);
      if (rep) {
        const leftIds = findMetricIds(rep[1]);
        const rightIds = findMetricIds(rep[2]);
        if (rightIds.length && (leftIds.length || ctx.contextMetricId)) {
          const from = leftIds.length ? leftIds[leftIds.length - 1] : ctx.contextMetricId;
          const to = rightIds[0];
          if (from === to) return { error: "替换前后的指标是同一个，无需修改。" };
          const followed = ctx.profile.followed || [];
          if (followed.indexOf(from) < 0) {
            return { error: "当前看板没有关注「" + METRIC_SHORT[from] + "」，无法替换。可以直接说：加上 " + METRIC_SHORT[to] + "。" };
          }
          if (followed.indexOf(to) >= 0) return { action: { type: "remove", ids: [from] }, because: METRIC_SHORT[to] + " 已在看板上" };
          return { action: { type: "replace", from, to } };
        }
      }
    }

    // 4) 移除关注指标
    const rm = clause.match(/(去掉|移除|删除|删掉|取消关注|不再关注|不关注|不看|拿掉|撤下|下掉|删了|不要|别展示|别放)/);
    if (rm) {
      const after = clause.slice(rm.index + rm[0].length);
      let ids = findMetricIds(after);
      if (!ids.length) ids = findMetricIds(clause);
      if (!ids.length && ctx.contextMetricId) ids = [ctx.contextMetricId];
      if (!ids.length) return { error: "要移除哪个指标？可以这样说：把首购转化率从看板移除。" };
      const followed = ctx.profile.followed || [];
      const hit = ids.filter(id => followed.indexOf(id) >= 0);
      if (!hit.length) return { error: "看板上本来就没有关注「" + ids.map(id => METRIC_SHORT[id]).join("、") + "」。" };
      if (followed.length - hit.length < 1) return { error: "至少保留 1 项关注指标，不能全部移除。可以先加上另一个指标再移除。" };
      return { action: { type: "remove", ids: hit } };
    }

    // 5) 增加关注指标
    const add = clause.match(/(加上|添加|增加|新增|加入|纳入|关注|加个|想看|也看看|顺便看)/);
    if (add) {
      const after = clause.slice(add.index + add[0].length);
      let ids = findMetricIds(after);
      if (!ids.length) ids = findMetricIds(clause);
      if (!ids.length) return { error: "要加上哪个指标？可以这样说：加上客服投诉率。" };
      const followed = ctx.profile.followed || [];
      const already = ids.filter(id => followed.indexOf(id) >= 0);
      const fresh = ids.filter(id => followed.indexOf(id) < 0);
      if (!fresh.length) return { error: "「" + already.map(id => METRIC_SHORT[id]).join("、") + "」已经在看板上了。" };
      if (followed.length + fresh.length > MAX_FOLLOWED) {
        return { error: "最多关注 " + MAX_FOLLOWED + " 项指标，当前已有 " + followed.length + " 项，再添加 " + fresh.length + " 项会超出。可以先说「把某指标从看板移除」再添加。" };
      }
      return { action: { type: "add", ids: fresh }, note: already.length ? "已在看板上的「" + already.map(id => METRIC_SHORT[id]).join("、") + "」不重复添加" : "" };
    }

    return { error: "这句话我没太理解。可以改达标值、改计算规则，或增加 / 移除 / 替换关注指标。" };
  }

  function applyActions(profile, actions, seed) {
    const clean = sanitizeProfile(profile || {});
    const next = { followed: clean.followed.slice(), targets: Object.assign({}, clean.targets), rules: Object.assign({}, clean.rules) };
    (actions || []).forEach(action => {
      if (action.type === "target") {
        next.targets[action.metricId] = action.value;
      } else if (action.type === "rule") {
        next.rules[action.metricId] = action.ruleId;
      } else if (action.type === "add") {
        action.ids.forEach(id => {
          if (next.followed.indexOf(id) < 0 && next.followed.length < MAX_FOLLOWED) next.followed.push(id);
        });
      } else if (action.type === "remove") {
        next.followed = next.followed.filter(id => action.ids.indexOf(id) < 0);
      } else if (action.type === "replace") {
        const index = next.followed.indexOf(action.from);
        if (index >= 0) {
          if (next.followed.indexOf(action.to) >= 0) next.followed.splice(index, 1);
          else next.followed.splice(index, 1, action.to);
        }
      } else if (action.type === "reset") {
        const base = seed || profileSeedFor("");
        next.followed = base.followed.slice();
        next.targets = Object.assign({}, base.targets || {});
        next.rules = Object.assign({}, base.rules || {});
      } else if (action.type === "resetMetric") {
        delete next.targets[action.metricId];
        delete next.rules[action.metricId];
      }
    });
    if (!next.followed.length) next.followed = clean.followed.slice();
    return sanitizeProfile(next, seed || clean);
  }

  function timeTag(now) {
    const date = now ? new Date(now) : new Date();
    return "今天 " + String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
  }

  function buildProposal(actions, profileBefore, profileAfter, ownerName, errors, now, line) {
    const beforeMap = metricMapForProfile(profileBefore, line);
    const afterMap = metricMapForProfile(profileAfter, line);
    const changes = [];
    actions.forEach(action => {
      if (action.type === "target") {
        const before = beforeMap[action.metricId];
        const after = afterMap[action.metricId];
        changes.push({
          kind: "target", kindLabel: "达标值", metricId: action.metricId,
          title: before.label + " 的达标值",
          fromText: before.target === null || before.target === undefined ? "未设置" : D.formatMetricValue(before, before.target),
          toText: after.target === null || after.target === undefined ? "未设置" : D.formatMetricValue(after, after.target),
          note: action.relative ? ("在原目标基础上相对调整 " + action.relative) : "应用后达标状态会按新目标重新判定"
        });
      } else if (action.type === "rule") {
        const before = beforeMap[action.metricId];
        const after = afterMap[action.metricId];
        changes.push({
          kind: "rule", kindLabel: "计算规则", metricId: action.metricId,
          title: before.label + " 的计算规则",
          fromText: before.rule.label + "（" + before.rule.expression + "）",
          toText: after.rule.label + "（" + after.rule.expression + "）",
          note: after.rule.description
        });
      } else if (action.type === "replace") {
        changes.push({
          kind: "metrics", kindLabel: "看板指标", metricId: "",
          title: "替换关注指标",
          fromText: "移除 " + METRIC_SHORT[action.from],
          toText: "加入 " + METRIC_SHORT[action.to],
          note: "沿用「" + METRIC_SHORT[action.to] + "」的当前口径与达标值"
        });
      } else if (action.type === "add") {
        changes.push({
          kind: "metrics", kindLabel: "看板指标", metricId: "",
          title: "新增关注指标",
          fromText: "—",
          toText: action.ids.map(id => METRIC_SHORT[id]).join("、"),
          note: action.note || "新指标会出现在指标卡与趋势图切换中"
        });
      } else if (action.type === "remove") {
        changes.push({
          kind: "metrics", kindLabel: "看板指标", metricId: "",
          title: "移除关注指标",
          fromText: action.ids.map(id => METRIC_SHORT[id]).join("、"),
          toText: "不再展示",
          note: action.because ? (action.because + "，因此只移除前者") : "历史达标值与计算规则会保留，重新关注后恢复"
        });
      } else if (action.type === "reset") {
        changes.push({
          kind: "metrics", kindLabel: "重置看板", metricId: "",
          title: "恢复默认看板配置",
          fromText: profileBefore.followed.map(id => METRIC_SHORT[id]).join("、"),
          toText: profileAfter.followed.map(id => METRIC_SHORT[id]).join("、"),
          note: "同时恢复默认达标值与计算规则"
        });
      } else if (action.type === "resetMetric") {
        const before = beforeMap[action.metricId];
        const after = afterMap[action.metricId];
        changes.push({
          kind: "resetMetric", kindLabel: "恢复默认", metricId: action.metricId,
          title: before.label + " 恢复默认口径与达标值",
          fromText: before.rule.label + " · " + (before.target === null || before.target === undefined ? "未设置" : D.formatMetricValue(before, before.target)),
          toText: after.rule.label + " · " + (after.target === null || after.target === undefined ? "未设置" : D.formatMetricValue(after, after.target)),
          note: ""
        });
      }
    });
    // 预览：只列数值、口径或目标会发生变化的指标
    const previewIds = [];
    actions.forEach(action => {
      if (action.type === "reset") return;
      const id = action.type === "replace" ? action.to : (action.metricId || (action.ids && action.ids[0]));
      if (id && previewIds.indexOf(id) < 0 && beforeMap[id] && afterMap[id]) previewIds.push(id);
    });
    if (actions.some(action => action.type === "reset")) {
      profileAfter.followed.forEach(id => { if (previewIds.indexOf(id) < 0) previewIds.push(id); });
    }
    const previewRows = [];
    previewIds.slice(0, 3).forEach(id => {
      const before = beforeMap[id];
      const after = afterMap[id];
      if (!before || !after) return;
      const valueChanged = Math.abs(before.value - after.value) > 1e-9;
      const targetChanged = Math.abs((before.target === null || before.target === undefined ? -1 : before.target) - (after.target === null || after.target === undefined ? -1 : after.target)) > 1e-9;
      const ruleChanged = before.rule.id !== after.rule.id;
      if (!valueChanged && !targetChanged && !ruleChanged) return;
      const beforeText = valueChanged || ruleChanged
        ? before.kpiText
        : "目标 " + (before.target === null || before.target === undefined ? "未设置" : D.formatMetricValue(before, before.target));
      const afterText = valueChanged || ruleChanged
        ? after.kpiText
        : "目标 " + (after.target === null || after.target === undefined ? "未设置" : D.formatMetricValue(after, after.target));
      previewRows.push({
        metricId: id,
        label: after.label,
        beforeText,
        afterText,
        afterStatus: after.status.tone === "ok" ? (before.status.tone !== "ok" ? "转为正常" : after.status.text) : after.status.text,
        afterTone: after.status.tone
      });
    });
    const followChanged = profileBefore.followed.join(",") !== profileAfter.followed.join(",");
    const followNote = followChanged
      ? "看板指标：" + profileBefore.followed.map(id => METRIC_SHORT[id]).join("、") + " → " + profileAfter.followed.map(id => METRIC_SHORT[id]).join("、")
      : "";
    return {
      status: "pending",
      at: timeTag(now),
      ownerName: ownerName || "",
      changes,
      previewRows,
      followNote,
      warnings: [],
      nextProfile: sanitizeProfile(profileAfter, profileBefore),
      errors: errors || []
    };
  }

  function parseInstruction(text, options = {}) {
    const raw = String(text || "").trim();
    if (!raw) return { ok: false, reply: "可以告诉我想怎么改看板，比如：把 ROI 达标值调到 2.30。", suggestions: [] };
    const seed = options.seed || profileSeedFor(options.ownerName ? { name: options.ownerName } : "");
    const profile = sanitizeProfile(options.profile || {}, seed);
    const ctx = {
      profile,
      ownerName: options.ownerName || "",
      contextMetricId: options.contextMetricId || "",
      metricMap: metricMapForProfile(profile, options.line)
    };
    if (/(能做什么|怎么改|可以改什么|帮助|示例|怎么说)/.test(raw) && !TARGET_KEYWORDS.test(raw) && !RESET_RE.test(raw) && !/加上|添加|去掉|移除|换成|改成|改为/.test(raw)) {
      return {
        ok: false,
        reply: "我可以帮你改三件事：① 达标值，例如「把 ROI 达标值调到 2.30」；② 计算规则 / 口径，例如「把 ROI 改成 订单金额 ÷ 消耗」；③ 看板指标，例如「把首购转化率换成退单率」或「加上客服投诉率」。每次修改都会先给你看变更和影响预览。",
        suggestions: defaultSuggestions(ctx)
      };
    }
    if (/(看板上有哪些|关注了哪些|现在关注什么|我的指标|当前指标)/.test(raw) && !/改|调|换|加|减|去掉|移除|恢复/.test(raw)) {
      const labels = profile.followed.map(id => METRIC_SHORT[id]).join("、");
      return { ok: false, reply: "「" + (ctx.ownerName || "当前") + "」的看板关注 " + profile.followed.length + " 项指标：" + labels + "。你可以直接说想改哪一项的达标值或计算规则。", suggestions: defaultSuggestions(ctx) };
    }
    const actions = [];
    const errors = [];
    splitClauses(raw).forEach(clause => {
      const result = parseClause(clause, ctx);
      if (!result) return;
      if (result.error) { errors.push(result.error); return; }
      if (result.action) {
        if (result.because) result.action.because = result.because;
        if (result.note) result.action.note = result.note;
        actions.push(result.action);
      }
    });
    if (!actions.length) {
      return { ok: false, reply: errors[0] || "我没太理解这句话，可以换一种说法再试一次。", suggestions: defaultSuggestions(ctx) };
    }
    const nextProfile = applyActions(profile, actions, seed);
    const proposal = buildProposal(actions, profile, nextProfile, ctx.ownerName, errors, options.now, options.line);
    const reply = errors.length
      ? "我先按能理解的部分整理了修改预览；其余部分没听懂，可以再单独说一次。"
      : "我按你的说法查了指标定义，生成了下面的修改预览。确认无误后点击「应用到看板」即可生效。";
    return { ok: true, reply, proposal, suggestions: [] };
  }

  return {
    PROFILE_SEEDS,
    ROLE_FALLBACKS,
    MAX_FOLLOWED,
    profileSeedFor,
    sanitizeProfile,
    metricsForProfile,
    metricMapForProfile,
    followedMetricsForProfile,
    canManageUser,
    scopeMembers,
    buildMetricIssue,
    issuesForProfile,
    findMetricIds,
    splitClauses,
    applyActions,
    parseInstruction
  };
});
