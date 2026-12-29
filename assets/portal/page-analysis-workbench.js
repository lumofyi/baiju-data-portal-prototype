/**
 * 页面：analysis-workbench
 * 依赖 core.js（window.PortalVue）；由 portal-vue-module.js 按页面拆分而来。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    MODEL_REASONING_CHOICES,
    analysisGatewayBase,
    confirmAction,
    enabledDictItems,
    ep,
    isImageIconValue,
    resolveSkillIcon,
    knowledgeData,
    mount,
    notify,
    refreshTick,
    skillRegistrySeed,
    state,
    aiCapabilities,
    aiChatHelpers,
    aiUi,
    aiRichView,
    aiAttachments
  } = window.PortalVue;
  const { visibleCapabilities, groupCapabilities, mergeDraft } = aiCapabilities;


  // 工作台场景卡片由「Skill 配置」驱动：icon/标题/描述/排序均来自 skill 注册表
  const skillScenarioFallback = [
    { id: "general-analyst", kind: "router", scenarioKey: "general", icon: "✦", title: "通用分析", displayDesc: "自动选择最合适的分析技能", sort: 5 },
    { id: "single", icon: "assets/skill-single-table.svg", title: "单表分析", displayDesc: "趋势、分布与异常", sort: 10 }
  ];

  let analysisSeq = 100;
  function createAnalysisSession(seed) {
    return {
      id: seed?.id || `AN${Date.now()}${analysisSeq += 1}`,
      title: seed?.title || "新的分析",
      channel: seed?.channel || "工作台对话",
      scenario: seed?.scenario || "单表分析",
      status: seed?.status || "进行中",
      pinned: Boolean(seed?.pinned),
      groupId: seed?.groupId || "",
      isScheduled: Boolean(seed?.isScheduled),
      time: seed?.time || new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-"),
      messages: seed?.messages ? seed.messages.map(msg => ({ ...msg, lines: [...msg.lines], refs: msg.refs ? [...msg.refs] : undefined })) : [],
      suggested: seed?.suggested || false
    };
  }

  const SCHEDULE_STORE_KEY = "portalAiSchedulesV2";
  const GROUP_STORE_KEY = "portalAiSessionGroupsV1";
  const WEEKDAY_OPTIONS = [
    { label: "周一", value: "1" },
    { label: "周二", value: "2" },
    { label: "周三", value: "3" },
    { label: "周四", value: "4" },
    { label: "周五", value: "5" },
    { label: "周六", value: "6" },
    { label: "周日", value: "0" }
  ];

  const defaultSessionGroups = [
    { id: "GRP_DAILY_PUSH", name: "每日定时巡检", collapsed: true },
    { id: "GRP_WEEKLY_REVIEW", name: "周报与归因专题", collapsed: true }
  ];

  function loadInitialSessionGroups() {
    try {
      const raw = localStorage.getItem(GROUP_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch { /* 忽略 */ }
    return defaultSessionGroups.map(g => ({ ...g }));
  }

  const analysisSchedulesSeed = [
    {
      id: "SCH2026121501",
      name: "每日投放消耗与 ROI 异动日报",
      frequency: "每天",
      weekdays: ["1", "2", "3", "4", "5"],
      monthDay: 1,
      time: "09:00",
      cron: "0 9 * * *",
      channel: "观星台飞书机器人",
      target: "曾祥竞（私聊）",
      groupId: "GRP_DAILY_PUSH",
      businessLine: "短剧出海",
      prompt: "统计昨天各媒体消耗、CPA 和 ROI；若有渠道 CPA 环比上涨超过 15% 则标红预警并给出 Top3 异常计划。",
      tables: ["广告计划日报表", "渠道归因明细"],
      enabled: true,
      lastRun: "今天 09:00 · 成功",
      nextRun: "明天（12月16日）09:00",
      sourceSessionId: "AN_DEMO_SCHEDULE"
    },
    {
      id: "SCH2026121502",
      name: "每周一全渠道经营复盘周报",
      frequency: "每周",
      weekdays: ["1"],
      monthDay: 1,
      time: "10:00",
      cron: "0 10 * * 1",
      channel: "观星台飞书机器人",
      target: "增长投放核心群",
      groupId: "GRP_WEEKLY_REVIEW",
      businessLine: "通用",
      prompt: "汇总上周分业务线总消耗、新增激活、付费 ROI 环比变化，生成结构化周报并归档至分析资产。",
      tables: ["广告计划日报表", "用户画像标签明细表"],
      enabled: true,
      lastRun: "周一 10:00 · 成功",
      nextRun: "下周一 10:00",
      sourceSessionId: "AN20260831001"
    },
    {
      id: "SCH2026121503",
      name: "RTA 请求耗时小时级巡检",
      frequency: "每小时",
      weekdays: ["1"],
      monthDay: 1,
      time: "00",
      cron: "0 * * * *",
      channel: "不推送",
      target: "",
      groupId: "GRP_DAILY_PUSH",
      businessLine: "存量",
      prompt: "检查近 1 小时 RTA 请求 P99 耗时与超时率，若超过 80ms 自动触发异常归因排查。",
      tables: ["RTA 请求小时监控表"],
      enabled: false,
      lastRun: "昨天 18:00 · 已暂停",
      nextRun: "已暂停",
      sourceSessionId: ""
    }
  ];

  function loadInitialSchedules() {
    try {
      const raw = localStorage.getItem(SCHEDULE_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch { /* 忽略存储异常 */ }
    return analysisSchedulesSeed.map(item => ({ ...item, tables: [...(item.tables || [])] }));
  }

  const analysisSessionsSeed = [
    createAnalysisSession({
      id: "AN_DEMO_SCHEDULE",
      title: "【示例】每日消耗与 ROI 定时推送",
      channel: "工作台对话",
      scenario: "定时分析",
      status: "已完成",
      pinned: true,
      time: "2026-12-15 10:20",
      suggested: true,
      messages: [
        { role: "user", lines: ["帮我建一个定时任务：每天早上 9:00 自动统计昨天各媒体消耗、CPA 和 ROI，如果有渠道 CPA 环比上涨超过 15% 就标红预警，并推送到「增长投放核心群」。"] },
        {
          role: "assistant",
          requestId: "REQ_DEMO_SCHEDULE",
          lines: ["已为你解析定时需求并生成配置，默认每天 09:00 自动跑数分析并推送至「增长投放核心群」。你可以直接在下方卡片里启停、试跑或调整参数："],
          planMeta: { totalDuration: "2.1s", summary: "已完成定时任务解析与权限校验" },
          planSteps: [
            { step: 1, title: "解析触发周期与推送目标", tag: "意图解析", status: "done", duration: "0.4s", detail: "识别频率：每天 09:00（Cron: 0 9 * * *）；推送目标：飞书群「增长投放核心群」。" },
            { step: 2, title: "校验数据表权限与预警阈值", tag: "口径确认", status: "done", duration: "0.9s", tables: ["广告计划日报表", "渠道归因明细"], detail: "确认当前账号对 2 张关联表有查询权限，绑定规则：渠道 CPA 环比 > +15% 标红提醒。" },
            { step: 3, title: "生成定时分析任务并挂载调度", tag: "任务创建", status: "done", duration: "0.8s", detail: "已注册至「定时任务」列表，首次自动执行时间：明天 09:00。" }
          ],
          scheduleCard: {
            id: "SCH2026121501",
            name: "每日投放消耗与 ROI 异动日报",
            frequency: "每天",
            weekdays: ["1", "2", "3", "4", "5"],
            monthDay: 1,
            time: "09:00",
            cron: "0 9 * * *",
            channel: "观星台飞书机器人",
            target: "曾祥竞（私聊）",
            groupId: "GRP_DAILY_PUSH",
            businessLine: "短剧出海",
            prompt: "统计昨天各媒体消耗、CPA 和 ROI；若有渠道 CPA 环比上涨超过 15% 则标红预警并给出 Top3 异常计划。",
            tables: ["广告计划日报表", "渠道归因明细"],
            enabled: true,
            nextRun: "明天（12月16日）09:00"
          },
          refs: ["广告计划日报表", "渠道归因明细"],
          suggestions: ["把推送时间改成工作日早上 9:30", "再加一个每周一的周报汇总任务", "帮我试跑一次预览推送内容"]
        }
      ]
    }),
    createAnalysisSession({
      id: "AN_DEMO_STEPS",
      title: "【示例】CPA 异常上涨多维归因（步骤拆解）",
      channel: "工作台对话",
      scenario: "归因分析",
      status: "已完成",
      pinned: true,
      time: "2026-12-15 10:15",
      suggested: true,
      messages: [
        { role: "user", lines: ["近 7 天整体 CPA 突然涨了 18%，帮我跨表排查一下是哪些媒体、计划和人群包导致的，给出量化归因和止损建议。"] },
        {
          role: "assistant",
          requestId: "REQ_DEMO_STEPS",
          lines: [],
          planMeta: { totalDuration: "8.4s", summary: "已拆解并完成 5 个跨表分析步骤" },
          planSteps: [
            { step: 1, title: "锁定 CPA 指标口径与异常基线", tag: "口径确认", status: "done", duration: "0.6s", tables: ["广告计划日报表"], detail: "确认 CPA = cost / activate_cnt；近 7 天均值 ¥34.2，较前 7 天 ¥29.0 上涨 +17.9%。" },
            { step: 2, title: "按媒体维度拆解消耗与涨幅贡献", tag: "查表取数", status: "done", duration: "1.8s", tables: ["广告计划日报表"], detail: "巨量引擎消耗占比 64%，CPA 环比 +24.3%，贡献整体涨幅的 78.4%；广点通与快手波动 < 3%。" },
            { step: 3, title: "下钻异常计划组与素材 CTR 衰减", tag: "多维归因", status: "done", duration: "2.1s", tables: ["广告计划日报表", "渠道归因明细"], detail: "锁定「短剧出海-网赚02」等 4 条放量计划：近 3 天 CTR 由 3.1% 跌至 1.9%，拉高单元获客成本。" },
            { step: 4, title: "交叉核验人群包激活转化效率", tag: "交叉验证", status: "done", duration: "2.4s", tables: ["用户画像标签明细表"], detail: "新拓「泛娱乐-低活跃」人群包激活转化率仅 6.8%（大盘均值 12.4%），系核心成本拖累项。" },
            { step: 5, title: "汇总量化归因表与止损建议", tag: "报告生成", status: "done", duration: "1.5s", detail: "输出分媒体/计划贡献度拆解表，并附 3 条可直接执行的止损优化动作。" }
          ],
          html: [
            "<h3>核心归因结论</h3>",
            "<blockquote>近 7 天整体 CPA 由 <strong>¥29.0</strong> 上涨至 <strong>¥34.2</strong>（<strong>+17.9%</strong>），其中<strong>巨量引擎</strong>贡献了 <strong>78.4%</strong> 的成本涨幅，核心诱因为「网赚-02」放量计划素材衰减与低转化人群包扩量叠加。</blockquote>",
            "<h4>分媒体与重点计划归因拆解</h4>",
            "<table class=\"portal-vue-ai-report-table\"><thead><tr><th>拆解维度</th><th class=\"is-num\">近7天消耗</th><th class=\"is-num\">CPA</th><th class=\"is-num\">环比变化</th><th class=\"is-num\">涨幅贡献</th></tr></thead><tbody>",
            "<tr><td>巨量引擎 · 网赚-02 计划组</td><td class=\"is-num\">¥98.4万</td><td class=\"is-num\">¥41.6</td><td class=\"is-num\"><span class=\"ai-num-delta is-down\">+28.4%</span></td><td class=\"is-num\">56.2%</td></tr>",
            "<tr><td>巨量引擎 · 泛娱乐人群扩量</td><td class=\"is-num\">¥52.1万</td><td class=\"is-num\">¥37.8</td><td class=\"is-num\"><span class=\"ai-num-delta is-down\">+19.1%</span></td><td class=\"is-num\">22.2%</td></tr>",
            "<tr><td>广点通 · 常规投放</td><td class=\"is-num\">¥64.0万</td><td class=\"is-num\">¥28.9</td><td class=\"is-num\"><span class=\"ai-num-delta is-up\">-1.8%</span></td><td class=\"is-num\">-2.4%</td></tr>",
            "<tr><td>快手 · 短剧转化</td><td class=\"is-num\">¥41.2万</td><td class=\"is-num\">¥30.5</td><td class=\"is-num\">+2.6%</td><td class=\"is-num\">4.1%</td></tr>",
            "</tbody></table>",
            "<h4>可执行止损建议</h4>",
            "<ol><li><strong>立即降预算止血</strong>：将「网赚-02」4 条 CTR &lt; 2.0% 的衰退计划日预算下调 40%，预计次日整体 CPA 回落 ¥2.6。</li><li><strong>收窄人群包</strong>：剔除「泛娱乐-低活跃」定向包，回切至高付费历史种子人群（CVR 12.4%）。</li><li><strong>开启自动巡检</strong>：点击下方「设为定时任务」，每天 09:00 自动监控巨量 CPA 异动并预警。</li></ol>"
          ].join(""),
          refs: ["广告计划日报表", "渠道归因明细", "用户画像标签明细表"],
          suggestions: ["把这份 CPA 异常排查设成每天自动监控的定时任务", "继续下钻「网赚-02」Top 5 衰减素材", "对比近 30 天各人群包的付费 ROI"]
        }
      ]
    }),
    createAnalysisSession({
      id: "AN20260831001", title: "近 7 天媒体消耗趋势", channel: "飞书机器人", scenario: "单表分析", status: "已完成", time: "2026-08-31 10:24", suggested: true, groupId: "GRP_DAILY_PUSH",
      messages: [
        { role: "user", lines: ["近 7 天各媒体消耗趋势如何？CPA 有没有异常波动？"] },
        { role: "assistant", lines: ["近 7 天总消耗 286.4 万元，环比上涨 12.3%。", "巨量渠道 CPA 上升 18%，主要来自「小说推文」计划组，建议关注。"], refs: ["广告计划日报表"] }
      ]
    }),
    createAnalysisSession({
      id: "AN20260830002", title: "渠道归因相关表与口径", channel: "工作台对话", scenario: "数据资产问答", status: "已完成", time: "2026-08-30 16:51", suggested: true,
      messages: [
        { role: "user", lines: ["有哪些表可以看渠道归因？口径是什么？"] },
        { role: "assistant", lines: ["找到 2 张相关表：「渠道归因明细」（负责人 李雨航）和「广告计划日报表」中 activate_cnt 字段（按归因口径统计）。"], refs: ["渠道归因明细", "广告计划日报表"] }
      ]
    }),
    createAnalysisSession({
      id: "AN20260830001", title: "CPA 环比上涨归因", channel: "飞书机器人", scenario: "归因分析", status: "已完成", time: "2026-08-30 09:12", suggested: true,
      messages: [
        { role: "user", lines: ["本周 CPA 环比上涨的原因是什么？"] },
        { role: "assistant", lines: ["按媒体拆解：巨量贡献 78% 的涨幅；按产品拆解：「网赚-02」产品新上 3 条计划拉高整体成本。"], refs: ["广告计划日报表"] }
      ]
    }),
    createAnalysisSession({
      id: "AN20260829003", title: "tag_value 字段下游影响", channel: "工作台对话", scenario: "数据血缘分析", status: "已完成", time: "2026-08-29 15:40", suggested: true,
      messages: [
        { role: "user", lines: ["如果修改 tag_value 字段长度，会影响哪些下游？"] },
        { role: "assistant", lines: ["下游影响 2 张表：「用户画像标签明细表」API 服务接口、「用户生命周期日报」ETL 任务。建议同步负责人调整。"], refs: ["dwd_user_profile_tag"] }
      ]
    })
  ];

  let analysisReportSeq = 0;
  function createAnalysisReport(seed) {
    return {
      id: seed.id || `RPT${Date.now()}${analysisReportSeq += 1}`,
      title: seed.title,
      scenario: seed.scenario,
      channel: seed.channel || "工作台对话",
      time: seed.time,
      tables: seed.tables || [],
      summary: seed.summary || "",
      model: seed.model || "",
      messages: seed.messages ? seed.messages.map(msg => ({ ...msg, lines: msg.lines ? [...msg.lines] : undefined, refs: msg.refs ? [...msg.refs] : undefined })) : [],
      markdown: seed.markdown || "",
      starred: seed.starred || false
    };
  }

  const analysisReportsSeed = [
    createAnalysisReport({
      id: "RPT20260831001", title: "近 7 天媒体消耗趋势报告", scenario: "单表分析", channel: "飞书机器人", time: "2026-08-31 10:24", tables: ["广告计划日报表"], starred: true,
      summary: "近 7 天总消耗 286.4 万元，环比上涨 12.3%；巨量渠道 CPA 上升 18%，建议关注「小说推文」计划组。",
      messages: [
        { role: "user", lines: ["近 7 天各媒体消耗趋势如何？CPA 有没有异常波动？"] },
        { role: "assistant", lines: ["近 7 天总消耗 286.4 万元，环比上涨 12.3%。", "巨量渠道 CPA 上升 18%，主要来自「小说推文」计划组，建议关注。"], refs: ["广告计划日报表"] }
      ]
    }),
    createAnalysisReport({
      id: "RPT20260830002", title: "CPA 环比上涨归因报告", scenario: "归因分析", channel: "飞书机器人", time: "2026-08-30 09:12", tables: ["广告计划日报表"],
      summary: "按媒体拆解：巨量贡献 78% 的涨幅；按产品拆解：「网赚-02」新上 3 条计划拉高整体成本。",
      messages: [
        { role: "user", lines: ["本周 CPA 环比上涨的原因是什么？"] },
        { role: "assistant", lines: ["按媒体拆解：巨量贡献 78% 的涨幅；按产品拆解：「网赚-02」产品新上 3 条计划拉高整体成本。"], refs: ["广告计划日报表"] }
      ]
    }),
    createAnalysisReport({
      id: "RPT20260829003", title: "tag_value 字段血缘影响报告", scenario: "数据血缘分析", channel: "工作台对话", time: "2026-08-29 15:40", tables: ["用户画像标签明细表"],
      summary: "下游影响 2 张表：「用户画像标签明细表」API 服务、「用户生命周期日报」ETL 任务。",
      messages: [
        { role: "user", lines: ["如果修改 tag_value 字段长度，会影响哪些下游？"] },
        { role: "assistant", lines: ["下游影响 2 张表：「用户画像标签明细表」API 服务接口、「用户生命周期日报」ETL 任务。建议同步负责人调整。"], refs: ["用户画像标签明细表"] }
      ]
    }),
    createAnalysisReport({
      id: "RPT20260828004", title: "渠道归因资产盘点报告", scenario: "数据资产问答", channel: "工作台对话", time: "2026-08-28 11:05", tables: ["渠道归因明细"],
      summary: "渠道归因相关表 2 张，推荐「渠道归因明细」做渠道效果分析，口径见 activate_cnt 字段注释。",
      messages: [
        { role: "user", lines: ["有哪些表可以看渠道归因？"] },
        { role: "assistant", lines: ["找到 2 张相关表：「渠道归因明细」（负责人 李雨航）和「广告计划日报表」中 activate_cnt 字段（按归因口径统计）。"], refs: ["渠道归因明细", "广告计划日报表"] }
      ]
    })
  ];

  (() => { if (document.getElementById("ai-meta-style")) return; const el = document.createElement("style"); el.id = "ai-meta-style"; el.textContent = [
    ".portal-vue-ai-meta-card{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:10px;padding:10px 12px;border-radius:8px;background:#f7f9fc;border:1px solid #edf0f6}",
    ".portal-vue-ai-meta-item{display:inline-flex;align-items:baseline;gap:6px;font-size:12px;color:#3f4857}",
    ".portal-vue-ai-meta-item em,.portal-vue-ai-meta-row em{font-style:normal;color:#98a2b3;font-size:12px;flex:none}",
    ".portal-vue-ai-meta-item.warn{color:#b54708}",
    ".portal-vue-ai-meta-row{flex:1 1 100%;display:flex;align-items:flex-start;gap:6px;font-size:12px}",
    ".portal-vue-ai-meta-tags{display:flex;flex-wrap:wrap;gap:4px}",
    ".portal-vue-ai-meta-tags span{padding:1px 8px;border-radius:999px;background:#fff;border:1px solid #e1e7f0;color:#51607a;line-height:1.7}"
  ].join(""); document.head.appendChild(el); })();

  const AnalysisWorkbenchApp = {
    components: aiUi.components,
    template: `
      <el-config-provider :locale="locale">
        <section class="portal-vue-panel">
          <div class="portal-vue-ai-layout">
            <aside class="portal-vue-ai-side">
              <el-button class="portal-vue-ai-new" type="primary" plain @click="newSession">＋ 新的分析</el-button>
              <div class="ai-side-nav-group">
                <button type="button" class="portal-vue-ai-asset-btn" :class="{ active: assetView }" @click="openAssetView" title="查看沉淀的分析报告">
                  <span class="portal-vue-ai-asset-btn-icon ai-ico" v-html="icon('grid')"></span>
                  <span class="portal-vue-ai-asset-btn-text">分析资产</span>
                  <el-tag size="small" round effect="plain">{{ reports.length }} 份报告</el-tag>
                </button>
                <button type="button" class="portal-vue-ai-asset-btn portal-vue-ai-schedule-btn" :class="{ active: scheduleView }" data-test="ai-schedule-nav" @click="openScheduleView" title="管理自动定时分析任务">
                  <span class="portal-vue-ai-asset-btn-icon ai-ico" v-html="icon('clock')"></span>
                  <span class="portal-vue-ai-asset-btn-text">定时任务</span>
                  <el-tag size="small" round effect="plain">{{ activeScheduleCount }} 运行中</el-tag>
                </button>
              </div>
              <div class="ai-side-divider" aria-hidden="true"></div>
              <div class="ai-side-tools" data-test="ai-session-tools">
                <div class="ai-side-search">
                  <span class="ai-ico" v-html="icon('search')"></span>
                  <input v-model="sessionKeyword" type="text" placeholder="搜索会话…" aria-label="搜索会话" data-test="ai-session-search" />
                  <button v-if="sessionKeyword" type="button" class="ai-side-search-clear" aria-label="清空搜索" @click="sessionKeyword = ''"><span class="ai-ico" v-html="icon('close')"></span></button>
                </div>
                <el-dropdown trigger="click" popper-class="ai-theme ai-side-channel-pop" @command="val => sessionChannel = val">
                  <button type="button" class="ai-side-channel-btn" :class="{ active: sessionChannel !== 'all' }" aria-label="会话渠道筛选" data-test="ai-channel-dropdown">
                    <img v-if="sessionChannel === 'feishu'" class="ai-feishu-inline" src="assets/feishu-icon.svg?v=20261125j" alt="" />
                    <span>{{ sessionChannel === 'feishu' ? '飞书' : (sessionChannel === 'web' ? '网页' : '全部') }}</span>
                    <i class="ai-side-caret"></i>
                  </button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="all" :class="{ 'is-picked': sessionChannel === 'all' }">全部会话</el-dropdown-item>
                      <el-dropdown-item command="feishu" :class="{ 'is-picked': sessionChannel === 'feishu' }"><span class="ai-opt-row"><img class="ai-feishu-inline" src="assets/feishu-icon.svg?v=20261125j" alt="" /><span>飞书机器人</span></span></el-dropdown-item>
                      <el-dropdown-item command="web" :class="{ 'is-picked': sessionChannel === 'web' }">网页对话</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
              <el-scrollbar class="portal-vue-ai-session-scroll">
                <div class="portal-vue-ai-sessions">
                  <!-- 1. 已置顶放最上面（支持折叠） -->
                  <template v-if="pinnedSessionList.length">
                    <button type="button" class="ai-session-group is-pinned-head ai-sec-toggle" @click="toggleSectionCollapse('pinned')">
                      <span>已置顶</span>
                      <span class="ai-sec-chev ai-ico" :class="{ open: !secCollapse.pinned }" v-html="icon('chevron-right')"></span>
                    </button>
                    <template v-if="!secCollapse.pinned">
                    <article v-for="session in pinnedSessionList" :key="session.id" class="portal-vue-ai-session is-pinned" :class="{ active: session.id === activeId && !assetView && !scheduleView }" @click="openSessionFromList(session.id)">
                      <div class="portal-vue-ai-session-top">
                        <strong class="ai-session-title-row"><span v-if="session.isScheduled" class="ai-channel scheduled" title="定时任务自动产出" aria-label="定时任务自动产出"><span class="ai-ico" v-html="icon('clock')"></span></span><span v-if="session.channel === '飞书机器人'" v-show="!session.isScheduled" class="ai-channel feishu" title="来自飞书机器人" aria-label="来自飞书机器人"><img class="ai-feishu-logo" src="assets/feishu-icon.svg?v=20261125j" alt="" /></span><span class="ai-session-title-text">{{ session.title }}</span></strong>
                        <div class="ai-session-ops" @click.stop>
                          <button type="button" :class="{ on: session.pinned }" :title="session.pinned ? '取消置顶' : '置顶会话'" aria-label="置顶会话" @click="togglePinSession(session)"><span class="ai-ico" v-html="icon('pin')"></span></button>
                          <el-dropdown trigger="click" popper-class="ai-theme" @command="cmd => handleSessionMore(session, cmd)">
                            <button type="button" title="更多操作" aria-label="更多操作"><span class="ai-ico" v-html="icon('more')"></span></button>
                            <template #dropdown>
                              <el-dropdown-menu>
                                <el-dropdown-item command="rename">重命名</el-dropdown-item>
                                <el-dropdown-item v-if="session.groupId" command="move:" divided>移出分组</el-dropdown-item>
                                <el-dropdown-item v-for="(g, gi) in sessionFolders" :key="g.id" :command="'move:' + g.id" :divided="!session.groupId && gi === 0" :disabled="g.id === session.groupId">移至「{{ g.name }}」</el-dropdown-item>
                                <el-dropdown-item command="delete" divided style="color:var(--danger)">删除会话</el-dropdown-item>
                              </el-dropdown-menu>
                            </template>
                          </el-dropdown>
                        </div>
                      </div>
                      <div class="portal-vue-ai-session-meta"><time :title="session.time">{{ relativeTime(session.time) }}</time><span v-if="sessionLine(session)" class="portal-vue-ai-session-line">· {{ sessionLine(session) }}</span></div>
                    </article>
                    </template>
                  </template>

                  <!-- 2. 中间：未分组会话记录（支持折叠，超过 3 条自动收起） -->
                  <button type="button" class="portal-vue-ai-group-label is-sr-compact ai-sec-toggle" title="含飞书机器人" @click="toggleSectionCollapse('history')">
                    <span>会话记录</span>
                    <span class="ai-sec-chev ai-ico" :class="{ open: !secCollapse.history }" v-html="icon('chevron-right')"></span>
                  </button>
                  <template v-if="!secCollapse.history">
                  <template v-for="group in visibleRegularGroups" :key="group.key">
                    <p v-if="group.key === 'running'" class="ai-session-group"><i class="ai-live-dot"></i>{{ group.label }}</p>
                    <article v-for="session in group.items" :key="session.id" class="portal-vue-ai-session" :class="{ active: session.id === activeId && !assetView && !scheduleView }" @click="openSessionFromList(session.id)">
                      <div class="portal-vue-ai-session-top">
                        <strong class="ai-session-title-row"><span v-if="session.isScheduled" class="ai-channel scheduled" title="定时任务自动产出" aria-label="定时任务自动产出"><span class="ai-ico" v-html="icon('clock')"></span></span><span v-if="session.channel === '飞书机器人'" v-show="!session.isScheduled" class="ai-channel feishu" title="来自飞书机器人" aria-label="来自飞书机器人"><img class="ai-feishu-logo" src="assets/feishu-icon.svg?v=20261125j" alt="" /></span><span class="ai-session-title-text">{{ session.title }}</span></strong>
                        <div class="ai-session-ops" @click.stop>
                          <button type="button" :class="{ on: session.pinned }" :title="session.pinned ? '取消置顶' : '置顶会话'" aria-label="置顶会话" @click="togglePinSession(session)"><span class="ai-ico" v-html="icon('pin')"></span></button>
                          <el-dropdown trigger="click" popper-class="ai-theme" @command="cmd => handleSessionMore(session, cmd)">
                            <button type="button" title="更多操作" aria-label="更多操作"><span class="ai-ico" v-html="icon('more')"></span></button>
                            <template #dropdown>
                              <el-dropdown-menu>
                                <el-dropdown-item command="rename">重命名</el-dropdown-item>
                                <el-dropdown-item v-if="session.groupId" command="move:" divided>移出分组</el-dropdown-item>
                                <el-dropdown-item v-for="(g, gi) in sessionFolders" :key="g.id" :command="'move:' + g.id" :divided="!session.groupId && gi === 0" :disabled="g.id === session.groupId">移至「{{ g.name }}」</el-dropdown-item>
                                <el-dropdown-item command="delete" divided style="color:var(--danger)">删除会话</el-dropdown-item>
                              </el-dropdown-menu>
                            </template>
                          </el-dropdown>
                        </div>
                      </div>
                      <div class="portal-vue-ai-session-meta"><time :title="session.time">{{ relativeTime(session.time) }}</time><span v-if="sessionLine(session)" class="portal-vue-ai-session-line">· {{ sessionLine(session) }}</span></div>
                    </article>
                  </template>
                  <button v-if="hiddenRegularCount > 0 || (regularExpanded && regularSessionTotal > 3)" type="button" class="ai-more-sessions-btn" data-test="ai-toggle-more-sessions" @click="regularExpanded = !regularExpanded">
                    <span>{{ regularExpanded ? '收起历史会话' : ('展开更多 ' + hiddenRegularCount + ' 条会话') }}</span>
                    <span class="ai-ico" :class="{ open: regularExpanded }" v-html="icon('chevron-right')"></span>
                  </button>
                  <p v-if="!sessionGroups.length" class="portal-vue-muted">{{ sessionKeyword || sessionChannel !== 'all' ? '没有匹配的会话' : '暂无会话' }}</p>
                  </template>

                  <!-- 3. 最下面：会话分组（支持整体折叠） -->
                  <div class="ai-folder-section">
                    <div class="ai-folder-head">
                      <button type="button" class="ai-sec-toggle" @click="toggleSectionCollapse('folders')">
                        <span>会话分组</span>
                        <span class="ai-sec-chev ai-ico" :class="{ open: !secCollapse.folders }" v-html="icon('chevron-right')"></span>
                      </button>
                      <button type="button" class="ai-folder-add" title="新建会话分组" data-test="ai-add-group" @click="createSessionGroup">＋ 新建分组</button>
                    </div>
                    <template v-if="!secCollapse.folders">
                    <div v-for="grp in customGroupsView" :key="grp.id" class="ai-folder-block" :class="{ 'is-open': !grp.collapsed }" data-test="ai-folder-block">
                      <div class="ai-folder-row" @click="toggleGroupCollapse(grp)">
                        <span class="ai-folder-ico ai-ico" v-html="icon(grp.collapsed ? 'folder' : 'folder-open')"></span>
                        <span class="ai-folder-name">{{ grp.name }}</span>
                        <span class="ai-folder-cnt">{{ grp.items.length }}</span>
                        <span class="ai-folder-chev ai-ico" :class="{ open: !grp.collapsed }" v-html="icon('chevron-right')"></span>
                        <div class="ai-folder-ops" @click.stop>
                          <button type="button" title="重命名分组" @click="renameSessionGroup(grp)"><span class="ai-ico" v-html="icon('edit')"></span></button>
                          <button type="button" class="is-danger" title="删除分组" @click="removeSessionGroup(grp)"><span class="ai-ico" v-html="icon('trash')"></span></button>
                        </div>
                      </div>
                      <div v-if="!grp.collapsed" class="ai-folder-children">
                        <article v-for="session in grp.items" :key="session.id" class="portal-vue-ai-session" :class="{ active: session.id === activeId && !assetView && !scheduleView, 'is-pinned': session.pinned }" @click="openSessionFromList(session.id)">
                          <div class="portal-vue-ai-session-top">
                            <strong class="ai-session-title-row"><span v-if="session.isScheduled" class="ai-channel scheduled" title="定时任务自动产出" aria-label="定时任务自动产出"><span class="ai-ico" v-html="icon('clock')"></span></span><span v-if="session.channel === '飞书机器人'" v-show="!session.isScheduled" class="ai-channel feishu" title="来自飞书机器人" aria-label="来自飞书机器人"><img class="ai-feishu-logo" src="assets/feishu-icon.svg?v=20261125j" alt="" /></span><span class="ai-session-title-text">{{ session.title }}</span></strong>
                            <div class="ai-session-ops" @click.stop>
                              <button type="button" :class="{ on: session.pinned }" :title="session.pinned ? '取消置顶' : '置顶会话'" aria-label="置顶会话" @click="togglePinSession(session)"><span class="ai-ico" v-html="icon('pin')"></span></button>
                              <el-dropdown trigger="click" popper-class="ai-theme" @command="cmd => handleSessionMore(session, cmd)">
                                <button type="button" title="更多操作" aria-label="更多操作"><span class="ai-ico" v-html="icon('more')"></span></button>
                                <template #dropdown>
                                  <el-dropdown-menu>
                                    <el-dropdown-item command="rename">重命名</el-dropdown-item>
                                    <el-dropdown-item v-if="session.groupId" command="move:" divided>移出分组</el-dropdown-item>
                                    <el-dropdown-item v-for="(g, gi) in sessionFolders" :key="g.id" :command="'move:' + g.id" :divided="!session.groupId && gi === 0" :disabled="g.id === session.groupId">移至「{{ g.name }}」</el-dropdown-item>
                                    <el-dropdown-item command="delete" divided style="color:var(--danger)">删除会话</el-dropdown-item>
                                  </el-dropdown-menu>
                                </template>
                              </el-dropdown>
                            </div>
                          </div>
                          <div class="portal-vue-ai-session-meta"><time :title="session.time">{{ relativeTime(session.time) }}</time><span v-if="sessionLine(session)" class="portal-vue-ai-session-line">· {{ sessionLine(session) }}</span></div>
                        </article>
                        <p v-if="!grp.items.length" class="ai-folder-empty">暂无会话</p>
                      </div>
                    </div>
                    </template>
                  </div>
                </div>
              </el-scrollbar>
            </aside>
            <section class="portal-vue-ai-main" :class="{ 'has-canvas': !assetView && !scheduleView && !!canvasReport }">
              <div v-if="scheduleView" class="portal-vue-ai-assets-page ai-schedules-page" data-test="ai-schedule-view">
                <div class="portal-vue-ai-assets-head">
                  <div>
                    <h3>定时任务</h3>
                    <span class="portal-vue-muted">共 {{ schedules.length }} 个任务（{{ activeScheduleCount }} 个运行中），支持按天 / 周 / 小时自动跑数分析并推送飞书群</span>
                  </div>
                  <div class="ai-assets-head-ops">
                    <div class="ai-assets-search"><span class="ai-ico" v-html="icon('search')"></span><input v-model="scheduleKeyword" type="text" placeholder="搜索任务名称、推送群或内容…" aria-label="搜索定时任务" /></div>
                    <button type="button" class="ai-assets-filter-btn" :class="{ active: scheduleEnabledOnly }" @click="scheduleEnabledOnly = !scheduleEnabledOnly"><span class="ai-ico" v-html="icon('clock')"></span>仅看运行中</button>
                    <el-button type="primary" @click="openScheduleModal()">＋ 新建定时任务</el-button>
                  </div>
                </div>
                <div class="ai-schedule-grid">
                  <article v-for="task in filteredSchedules" :key="task.id" class="ai-schedule-item" :class="{ 'is-paused': !task.enabled }" data-test="ai-schedule-item">
                    <div class="ai-schedule-item-head">
                      <div class="ai-schedule-item-title">
                        <span class="ai-schedule-dot" :class="{ on: task.enabled }"></span>
                        <strong>{{ task.name }}</strong>
                      </div>
                      <el-switch :model-value="task.enabled" size="small" @change="val => toggleScheduleEnabled(task, val)"></el-switch>
                    </div>
                    <div class="ai-schedule-meta-chips">
                      <span class="ai-sch-chip is-accent"><span class="ai-ico" v-html="icon('clock')"></span>{{ formatScheduleDesc(task) }}</span>
                      <span class="ai-sch-chip">{{ task.channel === '不推送' ? '不推送（仅归档到分组）' : ('观星台飞书机器人' + (task.target ? ' · ' + task.target : '')) }}</span>
                      <span class="ai-sch-chip">分组：{{ groupNameOf(task.groupId) }}</span>
                    </div>
                    <p class="ai-schedule-prompt">{{ task.prompt }}</p>
                    <div v-if="task.tables && task.tables.length" class="portal-vue-ai-refs">
                      <el-tag v-for="table in task.tables" :key="table" size="small" effect="plain" class="ai-ref-clickable" @click="inspectTable(table)">{{ table }}</el-tag>
                    </div>
                    <div class="ai-schedule-item-foot">
                      <div class="ai-schedule-run-meta">
                        <span>上次：{{ task.lastRun || '尚未执行' }}</span>
                        <span>下次：{{ task.enabled ? (task.nextRun || '按周期调度') : '已暂停' }}</span>
                      </div>
                      <div class="ai-schedule-item-ops">
                        <el-tooltip content="立即试跑一次" placement="top" :show-after="200">
                          <button type="button" class="ai-sch-icon-btn is-run" aria-label="立即试跑" @click="runScheduleNow(task)"><span class="ai-ico" v-html="icon('play')"></span></button>
                        </el-tooltip>
                        <el-tooltip content="编辑配置" placement="top" :show-after="200">
                          <button type="button" class="ai-sch-icon-btn" aria-label="编辑配置" @click="openScheduleModal(task)"><span class="ai-ico" v-html="icon('edit')"></span></button>
                        </el-tooltip>
                        <el-tooltip v-if="task.sourceSessionId && findSession(task.sourceSessionId)" content="打开来源对话" placement="top" :show-after="200">
                          <button type="button" class="ai-sch-icon-btn" aria-label="打开来源对话" @click="openSessionFromList(task.sourceSessionId)"><span class="ai-ico" v-html="icon('file')"></span></button>
                        </el-tooltip>
                        <el-tooltip content="删除任务" placement="top" :show-after="200">
                          <button type="button" class="ai-sch-icon-btn is-danger" aria-label="删除任务" @click="removeSchedule(task)"><span class="ai-ico" v-html="icon('trash')"></span></button>
                        </el-tooltip>
                      </div>
                    </div>
                  </article>
                  <el-empty v-if="!filteredSchedules.length" description="暂无匹配的定时任务，点击右上角新建或在对话中直接让 AI 创建"></el-empty>
                </div>
              </div>
              <div v-if="assetView" class="portal-vue-ai-assets-page">
                <div class="portal-vue-ai-assets-head">
                  <div><h3>分析资产</h3><span class="portal-vue-muted">共 {{ filteredReports.length }} / {{ reports.length }} 份分析报告，点击查看详情，右上角可复制链接分享给同事</span></div>
                  <div class="ai-assets-head-ops">
                    <div class="ai-assets-search"><span class="ai-ico" v-html="icon('search')"></span><input v-model="assetKeyword" type="text" placeholder="搜索报告标题、表或摘要…" aria-label="搜索分析资产" /></div>
                    <button type="button" class="ai-assets-filter-btn" :class="{ active: assetStarOnly }" @click="assetStarOnly = !assetStarOnly"><span class="ai-ico" v-html="icon('star')"></span>仅看收藏</button>
                  </div>
                </div>
                <div class="portal-vue-ai-assets-grid">
                  <article v-for="report in filteredReports" :key="report.id" class="portal-vue-ai-asset-card" @click="openReport(report)">
                    <div class="portal-vue-ai-asset-card-head">
                      <strong>{{ report.title }}</strong>
                      <div class="ai-asset-card-ops" @click.stop>
                        <button type="button" :class="{ on: report.starred }" :title="report.starred ? '取消收藏' : '收藏报告'" aria-label="收藏报告" @click="toggleStar(report)"><span class="ai-ico" v-html="icon('star')"></span></button>
                        <button type="button" title="删除报告" aria-label="删除报告" @click="removeReport(report)"><span class="ai-ico" v-html="icon('trash')"></span></button>
                      </div>
                      <time>{{ (report.time || "").slice(5, 16) }}</time>
                    </div>
                    <div class="portal-vue-ai-asset-card-tags">
                      <el-tag size="small" :type="report.channel === '飞书机器人' ? 'success' : 'primary'" :effect="report.channel === '飞书机器人' ? 'plain' : 'light'">{{ report.channel }}</el-tag>
                      <el-tag size="small" effect="plain">{{ report.scenario }}</el-tag>
                      <el-tag v-if="report.model" size="small" effect="plain">{{ report.model }}</el-tag>
                    </div>
                    <p class="portal-vue-ai-asset-card-summary">{{ report.summary || (report.markdown || "").slice(0, 80) || "（无摘要）" }}</p>
                    <div v-if="report.tables.length" class="portal-vue-ai-refs"><el-tag v-for="table in report.tables.slice(0, 3)" :key="table" size="small" effect="plain">{{ table }}</el-tag></div>
                  </article>
                  <el-empty v-if="!filteredReports.length" :description="reports.length ? '没有匹配的分析报告' : '暂无分析报告，发起一次分析后自动归档到这里'"></el-empty>
                </div>
              </div>
              <div v-if="!assetView" v-show="!scheduleView" class="ai-workspace-split">
                <div class="ai-workspace-chat-col" :class="{ 'is-empty-state': !activeSession.messages.length }">
                  <header v-if="activeSession.messages.length" class="ai-chat-head">
                    <strong>{{ activeSession.title }}</strong>
                    <span class="ai-chat-head-meta">{{ activeSession.channel }} · {{ relativeTime(activeSession.time) }}</span>
                    <div class="ai-chat-head-ops">
                      <button v-if="latestSessionReport" type="button" class="ai-head-btn" data-test="ai-open-canvas" @click="toggleCanvas(latestSessionReport.id)"><span class="ai-ico" v-html="icon('panel-right')"></span>{{ canvasReportId === latestSessionReport.id ? '收起报告画布' : '报告画布' }}</button>
                    </div>
                  </header>
                  <div class="portal-vue-ai-chat" ref="chatBox" @scroll="onChatScroll">
                    <ai-empty v-if="!activeSession.messages.length">
                      <template #media><span class="portal-vue-ai-welcome-logo"><img src="assets/lingxi-mark.svg?v=20261215ah" alt="灵犀智析" /></span></template>
                      <template #title>你好，想分析点什么？</template>
                      <template #description>直接提问或 @ 引用数据表，灵犀智析为你自动查数、归因并沉淀报告</template>
                    </ai-empty>
                    <template v-for="(msg, index) in activeSession.messages" :key="index"><ai-marker v-if="msg.contextReset" variant="separator" data-test="ai-context-reset">已切换到「{{ msg.contextReset.to.join("、") }}」，之前针对「{{ msg.contextReset.from.join("、") }}」的对话不再作为上下文</ai-marker><ai-message v-show="!isEmptyMsg(msg)" :role="msg.role" :data-msg-index="index" :class="{ 'is-ask': !!msg.ask, 'is-nav-flash': navFlashIndex === index }">
                      <ai-questionnaire v-if="msg.ask" :ask="msg.ask" :disabled="thinking" @toggle="(q, opt) => toggleAsk(msg.ask, q, opt)" @custom="q => onAskCustom(msg.ask, q)" @submit="submitAsk(msg)" @skip="submitAsk(msg, true)"></ai-questionnaire>
                      <ai-bubble v-else :role="msg.role" :class="{ 'portal-vue-ai-report': msg.html, 'portal-vue-ai-bubble-streaming': msg.streaming }">
                        <ai-trace v-if="traceRows(msg).length || (msg.liveSteps && msg.liveSteps.length)">
                          <ai-trace-collapsible v-for="row in traceRows(msg)" :key="row.key" data-test="ai-trace-row" :open="isTraceOpen(msg, row.key)" :status="row.status" :icon="row.icon" :title="row.title" :desc="row.desc" :trigger-test="row.key === 'skill' ? 'ai-basis-toggle' : null" @update:open="toggleTrace(msg, row.key)">
                            <div v-if="row.key === 'reasoning'" class="ai-trace-reasoning" :class="{ 'is-live': msg.streaming && !msg.html }">{{ msg.reasoning }}</div>
                            <template v-else-if="row.key === 'skill'"><div v-if="msg.plan && msg.plan.source && msg.plan.source !== 'manual' && !msg.streaming" class="portal-vue-ai-plan" data-test="ai-plan"><span class="portal-vue-ai-plan-label">本次</span><span class="portal-vue-ai-plan-chip">{{ msg.plan.skillName || '通用分析' }} · {{ msg.plan.output === 'report' ? '报告' : '回答' }}</span><span class="portal-vue-ai-plan-reason">{{ planReasonText(msg.plan) }}</span><el-dropdown trigger="click" @command="command => changePlan(msg, command)"><button type="button" class="portal-vue-ai-plan-change" data-test="plan-change">换一个</button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="alt in (msg.plan.alternatives || [])" :key="alt.id" :command="'skill:' + alt.id">改用「{{ alt.name }}」重新回答</el-dropdown-item><el-dropdown-item v-if="msg.plan.output !== 'report'" command="output:report" :divided="!!(msg.plan.alternatives || []).length" data-test="plan-to-report">改为生成报告</el-dropdown-item><el-dropdown-item v-else command="output:answer" :divided="!!(msg.plan.alternatives || []).length">改为简短回答</el-dropdown-item></el-dropdown-menu></template></el-dropdown></div></template>
                            <div v-else-if="row.key === 'sources'" class="ai-trace-list"><button v-for="name in row.tables" :key="name" type="button" class="ai-trace-table-btn" data-test="ai-trace-table" @click="inspectTable(name)"><ai-trace-line icon="database" :title="name" desc="查看结构"></ai-trace-line></button></div>
                            <template v-else-if="row.key === 'scope'"><div v-if="msg.resolved && msg.resolved.length" class="portal-vue-ai-scope" data-test="ai-scope"><span class="portal-vue-ai-scope-label">口径</span><span v-for="item in msg.resolved" :key="item.term" class="portal-vue-ai-scope-chip" :title="item.kind + (item.carried ? '（沿用上文）' : '')">{{ item.term }} → {{ item.means }}{{ item.carried ? '（沿用）' : '' }}</span></div></template>
                            <template v-else><div v-if="msg.meta" class="portal-vue-ai-meta-card"><template v-for="item in detailItems(msg)" :key="item.k + item.v"><div v-if="item.list" class="portal-vue-ai-meta-row"><em>{{ item.k }}</em><span class="portal-vue-ai-meta-tags"><span v-for="name in item.list" :key="name">{{ name }}</span></span></div><div v-else class="portal-vue-ai-meta-item" :class="{ warn: item.warn }"><em>{{ item.k }}</em><span>{{ item.v }}</span></div></template></div></template>
                          </ai-trace-collapsible>
                          <div v-if="msg.streaming && msg.liveSteps && msg.liveSteps.length" class="ai-live-steps" data-test="ai-live-steps">
                            <ai-trace-line v-for="(step, si) in msg.liveSteps" :key="si" :status="step.status" :icon="step.icon || 'database'" :title="step.title" :desc="step.desc"></ai-trace-line>
                          </div>
                          <ai-trace-line v-if="msg.streaming && !msg.html && !msg.reasoning" status="running" icon="spark" :title="(msg.lines && msg.lines[0]) || '正在基于你有权限的数据表进行分析…'" :desc="etaText"></ai-trace-line>
                        </ai-trace>
                        <div v-if="msg.planSteps && msg.planSteps.length" class="ai-plan-steps is-minimal" data-test="ai-plan-steps">
                          <div class="ai-plan-steps-head-bar">
                            <button type="button" class="ai-plan-steps-head" @click="togglePlanSteps(msg)">
                              <span class="ai-plan-steps-icon ai-ico" v-html="icon('layers')"></span>
                              <span class="ai-plan-steps-title">{{ msg._replaying ? '正在逐步执行分析…' : ((msg.planMeta && msg.planMeta.summary) || ('已完成 ' + msg.planSteps.length + ' 个分析步骤')) }}</span>
                              <span v-if="msg.planMeta && msg.planMeta.totalDuration && !msg._replaying" class="ai-plan-steps-dur">· {{ msg.planMeta.totalDuration }}</span>
                              <span class="ai-plan-steps-chev ai-ico" :class="{ open: isPlanStepsOpen(msg) }" v-html="icon('chevron-right')"></span>
                            </button>
                            <button type="button" class="ai-plan-replay-btn" :disabled="msg._replaying" title="重播每一步的执行动画" @click.stop="replayPlanSteps(msg)">
                              <span class="ai-ico" v-html="icon('refresh')"></span>
                            </button>
                          </div>
                          <ol v-if="isPlanStepsOpen(msg)" class="ai-plan-step-list">
                            <li v-for="(st, si) in msg.planSteps" :key="st.step + '-' + (msg._replayKey || 0)" class="ai-plan-step" :class="'is-' + (st.status || 'done')" :style="{ '--step-idx': si }">
                              <div class="ai-plan-step-rail">
                                <span class="ai-plan-step-node">
                                  <span v-if="(st.status || 'done') === 'done'" class="ai-ico" v-html="icon('check')"></span>
                                  <span v-else-if="st.status === 'running'" class="ai-step-spinner" aria-hidden="true"></span>
                                  <span v-else class="ai-step-num">{{ st.step }}</span>
                                </span>
                                <span class="ai-plan-step-line" aria-hidden="true"></span>
                              </div>
                              <div class="ai-plan-step-body">
                                <div class="ai-plan-step-top">
                                  <strong class="ai-plan-step-name">{{ st.title }}</strong>
                                  <span v-if="st.status === 'running'" class="ai-plan-step-dur is-live">执行中…</span>
                                  <span v-else-if="st.duration && st.status !== 'pending'" class="ai-plan-step-dur">{{ st.duration }}</span>
                                </div>
                                <p v-if="st.detail && st.status !== 'pending'" class="ai-plan-step-detail">{{ st.detail }}</p>
                              </div>
                            </li>
                          </ol>
                        </div>
                        <template v-if="msg.reportId"><p v-if="msg.leadMsg" class="portal-vue-ai-report-lead">{{ msg.leadMsg }}</p><div class="portal-vue-ai-report-card">
  <div class="portal-vue-ai-report-card-head"><span class="portal-vue-ai-report-card-file ai-ico" v-html="icon('file')"></span><strong class="portal-vue-ai-report-card-title">{{ reportTitleOf(msg.reportId) }}</strong><button type="button" class="portal-vue-ai-report-open-btn" @click.stop="openReportInCanvas(msg.reportId)">打开展示所有 ›</button></div>
  <div v-if="reportMarkdownOf(msg.reportId)" class="portal-vue-ai-report-preview"><div class="portal-vue-ai-report-body" v-html="reportMarkdownHtmlOf(msg.reportId)"></div></div>
</div><p v-if="msg.trailMsg" class="portal-vue-ai-report-trail">{{ msg.trailMsg }}</p><div v-if="skillRefs(msg).length || verificationOf(msg)" class="ai-skill-refs" data-test="ai-skill-refs"><template v-if="skillRefs(msg).length"><span class="ai-skill-refs-label">引用了</span><el-tooltip v-for="skill in skillRefs(msg)" :key="skill.id" placement="top" effect="light" :show-after="150" popper-class="ai-theme ai-skill-tip"><template #content><div class="ai-skill-tip-head"><img v-if="skill.iconSrc" class="ai-skill-icon" :src="skill.iconSrc" alt="" /><span v-else class="ai-ico ai-skill-icon" v-html="icon('layers')"></span><b>{{ skill.name }}</b></div><span>{{ skill.desc || '暂无简介' }}</span></template><span class="ai-skill-chip" tabindex="0" data-test="ai-skill-chip"><img v-if="skill.iconSrc" class="ai-skill-icon" :src="skill.iconSrc" alt="" /><span v-else class="ai-ico ai-skill-icon" v-html="icon('layers')"></span>{{ skill.name }}</span></el-tooltip></template><span v-if="verificationOf(msg)" class="ai-verify-badge" :class="'is-' + verificationOf(msg).status" :title="verificationOf(msg).ungrounded.length ? '未在证据中直接命中的数字：' + verificationOf(msg).ungrounded.join('、') : '回答中的核心数字均已在查数证据中核对'" data-test="ai-verify-badge"><span class="ai-ico" v-html="icon(verificationOf(msg).status === 'ok' ? 'shield-check' : 'alert')"></span>{{ verificationOf(msg).label }}</span></div><div v-if="msg.requestId && !msg.streaming" class="portal-vue-ai-feedback"><button type="button" :class="{ on: copiedId === msg.requestId }" :title="copiedId === msg.requestId ? '已复制' : '复制内容'" aria-label="复制内容" data-test="ai-copy-btn" @click="copyMessage(msg)"><span class="ai-ico" v-html="icon(copiedId === msg.requestId ? 'check' : 'copy')"></span></button><button type="button" title="重新生成" aria-label="重新生成" data-test="ai-regen-btn" @click="regenerateMessage(msg)"><span class="ai-ico" v-html="icon('refresh')"></span></button><button type="button" :class="{ on: msg.feedback === 'up' }" title="有帮助" aria-label="有帮助" @click="rateMessage(msg, 'up')"><span class="ai-ico" v-html="icon('up')"></span></button><button type="button" :class="{ on: msg.feedback === 'down' }" title="没帮助" aria-label="没帮助" @click="rateMessage(msg, 'down')"><span class="ai-ico" v-html="icon('down')"></span></button></div><div v-if="showSuggestions(msg)" class="portal-vue-ai-followups" data-test="ai-followups"><span class="portal-vue-ai-followups-label">你还可以问</span><ai-button v-for="text in msg.suggestions" :key="text" class="portal-vue-ai-followup" data-test="ai-followup" @click="askFollowUp(text)">{{ text }}</ai-button></div></template>
                        <template v-else-if="msg.html"><div class="portal-vue-ai-report-body" v-html="msg.html"></div><div v-if="skillRefs(msg).length || verificationOf(msg)" class="ai-skill-refs" data-test="ai-skill-refs"><template v-if="skillRefs(msg).length"><span class="ai-skill-refs-label">引用了</span><el-tooltip v-for="skill in skillRefs(msg)" :key="skill.id" placement="top" effect="light" :show-after="150" popper-class="ai-theme ai-skill-tip"><template #content><div class="ai-skill-tip-head"><img v-if="skill.iconSrc" class="ai-skill-icon" :src="skill.iconSrc" alt="" /><span v-else class="ai-ico ai-skill-icon" v-html="icon('layers')"></span><b>{{ skill.name }}</b></div><span>{{ skill.desc || '暂无简介' }}</span></template><span class="ai-skill-chip" tabindex="0" data-test="ai-skill-chip"><img v-if="skill.iconSrc" class="ai-skill-icon" :src="skill.iconSrc" alt="" /><span v-else class="ai-ico ai-skill-icon" v-html="icon('layers')"></span>{{ skill.name }}</span></el-tooltip></template><span v-if="verificationOf(msg)" class="ai-verify-badge" :class="'is-' + verificationOf(msg).status" :title="verificationOf(msg).ungrounded.length ? '未在证据中直接命中的数字：' + verificationOf(msg).ungrounded.join('、') : '回答中的核心数字均已在查数证据中核对'" data-test="ai-verify-badge"><span class="ai-ico" v-html="icon(verificationOf(msg).status === 'ok' ? 'shield-check' : 'alert')"></span>{{ verificationOf(msg).label }}</span></div><div v-if="msg.requestId && !msg.streaming" class="portal-vue-ai-feedback"><button type="button" :class="{ on: copiedId === msg.requestId }" :title="copiedId === msg.requestId ? '已复制' : '复制内容'" aria-label="复制内容" data-test="ai-copy-btn" @click="copyMessage(msg)"><span class="ai-ico" v-html="icon(copiedId === msg.requestId ? 'check' : 'copy')"></span></button><button type="button" title="重新生成" aria-label="重新生成" data-test="ai-regen-btn" @click="regenerateMessage(msg)"><span class="ai-ico" v-html="icon('refresh')"></span></button><button type="button" :class="{ on: msg.feedback === 'up' }" title="有帮助" aria-label="有帮助" @click="rateMessage(msg, 'up')"><span class="ai-ico" v-html="icon('up')"></span></button><button type="button" :class="{ on: msg.feedback === 'down' }" title="没帮助" aria-label="没帮助" @click="rateMessage(msg, 'down')"><span class="ai-ico" v-html="icon('down')"></span></button></div><div v-if="showSuggestions(msg)" class="portal-vue-ai-followups" data-test="ai-followups"><span class="portal-vue-ai-followups-label">你还可以问</span><ai-button v-for="text in msg.suggestions" :key="text" class="portal-vue-ai-followup" data-test="ai-followup" @click="askFollowUp(text)">{{ text }}</ai-button></div></template>
                        <template v-else-if="!msg.streaming"><div v-if="msg.images && msg.images.length" class="ai-msg-images"><img v-for="(src, ii) in msg.images" :key="ii" :src="src" alt="提问时附的图片" /></div><p v-for="(line, li) in msg.lines" :key="li">{{ line }}</p><div v-if="msg.scheduleCard" class="ai-schedule-card is-minimal" data-test="ai-schedule-card"><div class="ai-sch-min-top"><span class="ai-sch-min-ico ai-ico" v-html="icon('clock')"></span><strong class="ai-sch-min-title">{{ getScheduleLive(msg.scheduleCard).name }}</strong><el-switch :model-value="getScheduleLive(msg.scheduleCard).enabled" size="small" @change="val => toggleScheduleEnabled(getScheduleLive(msg.scheduleCard), val)"></el-switch></div><div class="ai-sch-min-meta"><span>{{ formatScheduleDesc(getScheduleLive(msg.scheduleCard)) }}</span><i>·</i><span>{{ getScheduleLive(msg.scheduleCard).channel === '不推送' ? '不推送' : '观星台飞书机器人' }}</span><i>·</i><span>归入「{{ groupNameOf(getScheduleLive(msg.scheduleCard).groupId) }}」</span></div><p class="ai-sch-min-prompt">{{ getScheduleLive(msg.scheduleCard).prompt }}</p><div class="ai-sch-min-foot"><button type="button" class="ai-sch-min-act" @click="runScheduleNow(getScheduleLive(msg.scheduleCard))"><span class="ai-ico" v-html="icon('play')"></span>试跑</button><button type="button" class="ai-sch-min-act" @click="openScheduleModal(getScheduleLive(msg.scheduleCard))"><span class="ai-ico" v-html="icon('edit')"></span>编辑</button><button type="button" class="ai-sch-min-act is-link" @click="openScheduleView">全部定时任务 ›</button></div></div><div v-if="msg.confirms" class="portal-vue-ai-confirms"><el-tag v-for="item in msg.confirms" :key="item" size="small" type="info" effect="plain">{{ item }}</el-tag></div><div v-if="msg.refs && msg.refs.length" class="portal-vue-ai-refs"><span class="ai-refs-label">引用到的表：</span><el-tag v-for="ref in msg.refs" :key="ref" size="small" effect="plain" class="ai-ref-clickable" @click="inspectTable(ref)">{{ ref }}</el-tag></div><div v-if="msg.role === 'assistant' && msg.requestId" class="portal-vue-ai-feedback"><button type="button" :class="{ on: copiedId === msg.requestId }" :title="copiedId === msg.requestId ? '已复制' : '复制内容'" aria-label="复制内容" @click="copyMessage(msg)"><span class="ai-ico" v-html="icon(copiedId === msg.requestId ? 'check' : 'copy')"></span></button><button type="button" :class="{ on: msg.feedback === 'up' }" title="有帮助" aria-label="有帮助" @click="rateMessage(msg, 'up')"><span class="ai-ico" v-html="icon('up')"></span></button><button type="button" :class="{ on: msg.feedback === 'down' }" title="没帮助" aria-label="没帮助" @click="rateMessage(msg, 'down')"><span class="ai-ico" v-html="icon('down')"></span></button></div><div v-if="showSuggestions(msg)" class="portal-vue-ai-followups" data-test="ai-followups"><span class="portal-vue-ai-followups-label">你还可以问</span><ai-button v-for="text in msg.suggestions" :key="text" class="portal-vue-ai-followup" data-test="ai-followup" @click="askFollowUp(text)">{{ text }}</ai-button></div></template>
                      </ai-bubble>
                    </ai-message></template>
                    <ai-message v-if="thinking && !isStreaming" role="assistant"><ai-trace><ai-trace-line status="running" icon="spark" title="正在基于你有权限的数据表进行分析…" :desc="etaText"></ai-trace-line></ai-trace></ai-message>
                  </div>
                  <nav v-if="chatTurns.length" ref="turnNav" class="ai-turn-nav" :class="{ 'is-scrubbing': navScrubbing }" aria-label="对话轮次快速定位" data-test="ai-turn-nav" @pointerdown="onTurnNavDown" @pointermove="onTurnNavMove" @pointerup="onTurnNavUp" @pointercancel="onTurnNavUp" @mouseleave="onTurnNavLeave">
                    <div class="ai-turn-dots">
                      <button v-for="turn in chatTurns" :key="turn.msgIndex" type="button" class="ai-turn-dot" :class="{ 'is-active': turn.index === activeTurnIndex, 'is-hover': turn.index === hoverTurnIndex, 'is-near': hoverTurnIndex >= 0 && Math.abs(turn.index - hoverTurnIndex) === 1, 'is-last': turn.index === chatTurns.length - 1 }" :aria-label="'定位到第 ' + (turn.index + 1) + ' 轮：' + turn.title" data-test="ai-turn-dot" @mouseenter="onTurnDotHover(turn.index, $event)" @click="jumpToTurn(turn)"></button>
                    </div>
                    <div v-if="hoveredTurn" class="ai-turn-preview" :style="{ top: hoverTurnTop + 'px' }" data-test="ai-turn-preview">
                      <strong class="ai-turn-preview-title">{{ hoveredTurn.title }}</strong>
                      <p class="ai-turn-preview-sum">{{ hoveredTurn.summary }}</p>
                      <div class="ai-turn-preview-foot">
                        <span>{{ hoveredTurn.counter }}</span>
                        <time>{{ hoveredTurn.businessLine ? hoveredTurn.businessLine + ' · ' : '' }}{{ hoveredTurn.time ? relativeTime(hoveredTurn.time) : '' }}</time>
                      </div>
                    </div>
                  </nav>
                  <div class="portal-vue-ai-input">
                    <div v-if="slashOpen" class="ai-slash-menu" data-test="ai-slash-menu" role="listbox" aria-label="快捷分析指令">
                      <div class="ai-mention-head"><span>快捷分析指令</span><span>回车选中</span></div>
                      <ul class="ai-slash-list">
                        <li v-for="(item, i) in slashMatches" :key="item.key" class="ai-slash-item" :class="{ active: i === slashIndex }" role="option" :aria-selected="i === slashIndex" @mouseenter="slashIndex = i" @mousedown.prevent="applySlash(item)">
                          <span class="ai-slash-cmd">{{ item.cmd }}</span>
                          <span class="ai-slash-title">{{ item.title }}</span>
                          <span class="ai-slash-desc">{{ item.desc }}</span>
                        </li>
                      </ul>
                    </div>
                    <div v-if="mentionOpen" class="ai-mention" data-test="ai-mention">
                      <div class="ai-mention-head"><span>引用数据表</span><span>仅限你有权限的 {{ myTables.length }} 张表</span></div>
                      <div class="ai-mention-body">
                        <ul class="ai-mention-list" role="listbox" aria-label="可引用的数据表">
                          <li v-for="(table, i) in mentionTables" :key="table" class="ai-mention-item" :class="{ active: i === mentionIndex }" role="option" :aria-selected="i === mentionIndex" data-test="ai-mention-item" @mouseenter="mentionIndex = i" @mousedown.prevent="insertMention(table)"><span class="ai-ico" v-html="icon('database')"></span><span class="ai-mention-name">{{ table }}</span><span v-if="bizLineMeta[table]" class="ai-mention-tag">{{ bizLineMeta[table] }}</span></li>
                          <li v-if="!mentionTables.length" class="ai-mention-empty">没有匹配的数据表，或当前权限组未配置数据表权限。</li>
                        </ul>
                        <aside v-if="mentionInfo" class="ai-mention-info" data-test="ai-mention-info">
                          <b>{{ mentionInfo.title }}</b>
                          <span v-if="mentionInfo.bizLine" class="ai-mention-tag">{{ mentionInfo.bizLine }}</span>
                          <p>{{ mentionInfo.desc || '暂无介绍' }}</p>
                          <dl>
                            <div v-if="mentionInfo.tableName"><dt>表名</dt><dd>{{ mentionInfo.tableName }}</dd></div>
                            <div v-if="mentionInfo.owner"><dt>负责人</dt><dd>{{ mentionInfo.owner }}</dd></div>
                            <div v-if="mentionInfo.update"><dt>更新</dt><dd>{{ mentionInfo.update }}</dd></div>
                            <div v-if="mentionInfo.fieldCount"><dt>字段</dt><dd>共 {{ mentionInfo.fieldCount }} 个：{{ mentionInfo.fields.join('、') }}{{ mentionInfo.fieldCount > mentionInfo.fields.length ? '…' : '' }}</dd></div>
                          </dl>
                        </aside>
                      </div>
                    </div>
                    <div v-if="inputMentionedTables.length" class="ai-input-refs" data-test="ai-input-refs">
                      <span class="ai-input-refs-label">已引用</span>
                      <span v-for="table in inputMentionedTables" :key="table" class="ai-input-ref-chip">
                        <button type="button" class="ai-input-ref-name" title="查看表结构与字段" @click="inspectTable(table)"><span class="ai-ico" v-html="icon('database')"></span>{{ table }}</button>
                        <button type="button" class="ai-input-ref-x" :aria-label="'移除引用 ' + table" @click="removeMention(table)"><span class="ai-ico" v-html="icon('close')"></span></button>
                      </span>
                    </div>
                    <ai-prompt-input ref="inputBox" v-model="input" placeholder="输入分析问题，@ 引用数据表，/ 快捷指令；回车发送" :can-send="!!input.trim() && !thinking && !isStreaming" :streaming="thinking || isStreaming" :on-stop="abortGeneration" :images="attachments" :busy="attachBusy" @enter="onEnter" @keydown="onComposerKey" @input="onInput" @send="sendMessage" @paste-files="addImageFiles" @remove-image="removeAttachment">
                      <template #tools>
                        <el-select :model-value="activeBusinessLine || '通用'" size="small" class="portal-vue-ai-chip-line-select" :style="{ width: lineSelectWidth }" placeholder="选择业务线" popper-class="portal-vue-ai-select-popper ai-theme" data-test="ai-line-select" title="业务线" @update:model-value="pickLine">
                          <template #prefix><span class="ai-ico" v-html="icon(lineIconName(activeBusinessLine || '通用'))"></span></template>
                          <el-option label="通用" value="通用"><span class="ai-opt-row"><span class="ai-ico" v-html="icon(lineIconName('通用'))"></span><span>通用</span></span></el-option>
                          <el-option v-for="line in lineChoices" :key="line" :label="line" :value="line"><span class="ai-opt-row"><span class="ai-ico" v-html="icon(lineIconName(line))"></span><span>{{ line }}</span></span></el-option>
                        </el-select>
                        <span class="ai-tool-divider" aria-hidden="true"></span>
                        <el-popover v-model:visible="modelPop" trigger="click" placement="top-start" :width="320" :disabled="!models.length" popper-class="portal-vue-ai-model-pop ai-theme">
                          <template #reference>
                            <button type="button" class="portal-vue-ai-model-chip" :class="{ disabled: !models.length }" data-test="model-chip" aria-label="模型" title="模型"><span class="ai-ico ai-model-brand-ico" :class="'is-' + modelIconName(model)" v-html="icon(modelIconName(model))"></span><span class="mc-name">{{ model || (modelsLoading ? '加载中…' : '请选择') }}</span><em v-if="reasoningSupported">{{ reasoningLabel }}</em><i class="mc-arrow"></i></button>
                          </template>
                          <div class="mp-section">
                            <div class="mp-title">模型</div>
                            <el-input v-model="modelKeyword" size="small" clearable placeholder="搜索模型" class="mp-search"></el-input>
                            <el-scrollbar max-height="220px">
                              <div v-for="item in shownModels" :key="item" class="mp-item" :class="{ active: item === model }" @click="pickModel(item)"><span class="ai-ico ai-model-brand-ico" :class="'is-' + modelIconName(item)" v-html="icon(modelIconName(item))"></span><span class="mp-item-name">{{ item }}</span></div>
                              <div v-if="!shownModels.length" class="mp-empty">没有匹配的模型</div>
                            </el-scrollbar>
                          </div>
                          <div v-if="reasoningSupported" class="mp-section">
                            <div class="mp-title">思考强度</div>
                            <el-select :model-value="reasoning" size="default" class="mp-level-select" :teleported="false" placeholder="选择思考强度" @change="pickLevel"><el-option v-for="item in reasoningChoices" :key="item.value" :label="item.label" :value="item.value"></el-option></el-select>
                          </div>
                          <div v-else class="mp-note">这个模型没有配置思考深度（管理员可在「模型配置」里勾选）</div>
                        </el-popover>
                        <input ref="composerFile" type="file" accept="image/*" multiple hidden @change="onComposerPick" />
                      </template>
                    </ai-prompt-input>
                  </div>
                  <div v-if="!activeSession.messages.length" class="ai-empty-dock">
                    <div v-if="capabilityCan.length" class="ai-cap-cards">
                      <div v-for="item in capabilityCan" :key="item.id" class="ai-cap-card" role="button" tabindex="0" data-test="ai-capability-card" @click="openCapability(item)" @keydown.enter="openCapability(item)">
                        <span class="ai-cap-card-head"><span class="ai-cap-card-icon ai-ico" v-html="icon(item.icon)"></span><b>{{ item.title }}</b><span class="ai-cap-card-tag"><span class="ai-ico" v-html="icon(item.video ? 'play' : 'image')"></span>{{ item.video ? (item.video.duration || '30 秒') + '看示例' : '示例' }}</span></span>
                        <span class="ai-cap-card-sum">{{ item.summary }}</span>
                        <span class="ai-cap-card-qs"><button v-for="text in item.examples.slice(0, 3)" :key="text" type="button" class="ai-cap-q" data-test="ai-capability-question" @click.stop="tryCapability(item, text)"><span class="ai-cap-q-text">{{ text }}</span><span class="ai-ico ai-cap-q-go" v-html="icon('chevron-right')"></span></button></span>
                      </div>
                    </div>
                    <button type="button" class="ai-cap-open" data-test="ai-capability-open" @click="openCapabilityDrawer">了解能力边界与支持范围<span class="ai-ico" v-html="icon('chevron-right')"></span></button>
                  </div>
                </div>
                <aside v-if="canvasReport" class="ai-canvas-pane" data-test="ai-canvas-pane">
                  <div class="ai-canvas-head">
                    <div class="ai-canvas-title-wrap">
                      <span class="ai-ico" v-html="icon('file')"></span>
                      <strong :title="canvasReport.title">{{ canvasReport.title }}</strong>
                    </div>
                    <div class="ai-canvas-ops">
                      <button type="button" class="ai-canvas-btn" :title="canvasReport._shared ? '已复制分享链接' : '复制分享链接'" @click="shareReport(canvasReport)"><span class="ai-ico" v-html="icon(canvasReport._shared ? 'check' : 'share')"></span>{{ canvasReport._shared ? '已复制' : '分享' }}</button>
                      <button type="button" class="ai-canvas-btn" title="导出 Markdown 文件" @click="exportReportMd(canvasReport)"><span class="ai-ico" v-html="icon('download')"></span>导出</button>
                      <button type="button" class="ai-canvas-icon-btn" title="全屏弹窗查看" aria-label="全屏查看" @click="openReport(canvasReport)"><span class="ai-ico" v-html="icon('expand')"></span></button>
                      <button type="button" class="ai-canvas-icon-btn" title="关闭画布" aria-label="关闭画布" @click="canvasReportId = ''"><span class="ai-ico" v-html="icon('close')"></span></button>
                    </div>
                  </div>
                  <div v-if="canvasReport._shareUrl" class="ai-canvas-share">
                    <input :value="canvasReport._shareUrl" readonly @click="selectShareInput" />
                    <button type="button" @click="copyShareUrl(canvasReport)">复制</button>
                  </div>
                  <div v-if="canvasOutline.length > 1" class="ai-canvas-outline" data-test="ai-canvas-outline">
                    <button v-for="sec in canvasOutline" :key="sec.id" type="button" :class="'lv-' + sec.level" @click="scrollCanvasTo(sec.text)">{{ sec.text }}</button>
                  </div>
                  <div ref="canvasBody" class="ai-canvas-body">
                    <div class="portal-vue-ai-refs" style="margin:0 0 12px">
                      <el-tag size="small" :type="canvasReport.channel === '飞书机器人' ? 'success' : 'primary'" :effect="canvasReport.channel === '飞书机器人' ? 'plain' : 'light'">{{ canvasReport.channel }}</el-tag>
                      <el-tag size="small" effect="plain">{{ canvasReport.scenario }}</el-tag>
                      <el-tag v-for="table in canvasReport.tables" :key="table" size="small" effect="plain" class="ai-ref-clickable" @click="inspectTable(table)">{{ table }}</el-tag>
                      <time style="margin-left:auto;font-size:12px;color:var(--ai-ink-3)">{{ canvasReport.time }}</time>
                    </div>
                    <p v-if="canvasReport.summary" class="portal-vue-ai-report-summary"><span>结论摘要</span>{{ canvasReport.summary }}</p>
                    <div v-if="canvasReport.markdown" class="portal-vue-ai-report-body" v-html="reportMarkdownHtml(canvasReport)"></div>
                    <p v-else class="portal-vue-muted">{{ canvasReport.summary || '（无内容）' }}</p>
                  </div>
                </aside>
              </div>
          <el-drawer :model-value="!!inspectedTable" direction="rtl" size="420px" :with-header="false" :close-on-click-modal="true" append-to-body class="ai-theme ai-table-drawer" data-test="ai-table-drawer" @update:model-value="value => { if (!value) inspectedTable = null; }">
            <template v-if="inspectedTable">
              <div class="ai-cap-drawer-head"><h3>{{ inspectedTable.title }}</h3><button type="button" class="ai-cap-close" aria-label="关闭" @click="inspectedTable = null"><span class="ai-ico" v-html="icon('close')"></span></button></div>
              <p class="ai-table-drawer-sub">{{ inspectedTable.desc || '暂无表说明' }}</p>
              <dl class="ai-table-drawer-meta">
                <div v-if="inspectedTable.tableName"><dt>物理表</dt><dd><code>{{ inspectedTable.tableName }}</code></dd></div>
                <div v-if="inspectedTable.bizLine"><dt>业务线</dt><dd>{{ inspectedTable.bizLine }}</dd></div>
                <div v-if="inspectedTable.owner"><dt>负责人</dt><dd>{{ inspectedTable.owner }}</dd></div>
                <div v-if="inspectedTable.update"><dt>更新周期</dt><dd>{{ inspectedTable.update }}</dd></div>
              </dl>
              <div class="ai-table-drawer-fields-head"><span>字段定义（{{ inspectedTable.allFields.length }}）</span><button type="button" class="ai-table-drawer-cite" @click="citeInspectedTable">+ 引用到提问</button></div>
              <div class="ai-table-drawer-fields">
                <div v-for="col in inspectedTable.allFields" :key="col.name" class="ai-table-drawer-field">
                  <div class="ai-table-drawer-field-top"><code>{{ col.name }}</code><span v-if="col.dataType">{{ col.dataType }}</span></div>
                  <p v-if="col.comment || col.remark">{{ col.comment || col.remark }}</p>
                </div>
                <p v-if="!inspectedTable.allFields.length" class="portal-vue-muted">当前表暂无已登记的字段说明</p>
              </div>
            </template>
          </el-drawer>

          <el-dialog v-model="fb.visible" width="520px" align-center append-to-body class="ai-theme ai-feedback-dialog" data-test="ai-feedback-dialog" title="反馈">
            <div class="ai-fb-body" @paste="onFeedbackPaste">
              <p class="ai-fb-label">哪里不满意？<span>（可选，帮助我们改进口径与回答）</span></p>
              <el-input v-model="fb.comment" type="textarea" :rows="3" maxlength="500" show-word-limit resize="none" placeholder="例如：口径不对、数字对不上、没有回答我的问题" data-test="ai-feedback-comment"></el-input>
              <div class="ai-fb-shots">
                <div v-for="(item, index) in fb.images" :key="item.id" class="ai-attach"><img :src="item.thumb" alt="反馈截图" /><button type="button" class="ai-attach-x" :aria-label="'移除截图 ' + (index + 1)" @click="removeFeedbackImage(index)"><span class="ai-ico" v-html="icon('close')"></span></button></div>
                <button v-if="fb.images.length < 3" type="button" class="ai-fb-add" @click="$refs.fbFile.click()"><span class="ai-ico" v-html="icon('image')"></span>{{ fb.busy ? '处理中…' : '添加截图' }}</button>
                <input ref="fbFile" type="file" accept="image/*" multiple hidden @change="onFeedbackPick" />
              </div>
              <p class="ai-fb-hint">可以直接按 Ctrl / ⌘ + V 粘贴截图，最多 3 张。</p>
              <p class="ai-fb-context">提交时会自动附上：这轮的问题和回答、最近几轮对话、用到的 skill 和模型、业务线与引用的表、页面和浏览器信息。截图和这些信息只有管理员能看到。</p>
            </div>
            <template #footer><ai-button variant="outline" @click="fb.visible = false">取消</ai-button><ai-button variant="default" data-test="ai-feedback-submit" :disabled="fb.submitting || fb.busy" @click="submitFeedback">{{ fb.submitting ? '提交中…' : '提交' }}</ai-button></template>
          </el-dialog>
          <el-drawer v-model="capDrawer" direction="rtl" size="360px" :with-header="false" :close-on-click-modal="true" append-to-body class="ai-theme ai-cap-drawer" data-test="ai-capability-drawer">
            <div class="ai-cap-drawer-head"><h3>我暂时做不了什么</h3><button type="button" class="ai-cap-close" aria-label="关闭" @click="capDrawer = false"><span class="ai-ico" v-html="icon('close')"></span></button></div>
            <p class="ai-cap-drawer-sub">下面这些要你配合，或者暂时还做不了；能做的事都在首页的卡片里。</p>
            <section v-for="group in boundaryGroups" :key="group.key" class="ai-cap-group">
              <h4><i class="ai-cap-dot" :class="'is-' + group.key"></i>{{ group.label }}</h4>
              <button v-for="item in group.items" :key="item.id" type="button" class="ai-cap-row" data-test="ai-capability-row" @click="openCapability(item)">
                <span class="ai-cap-thumb"><img :src="item.steps[0].image" alt="" /><span v-if="item.video" class="ai-cap-thumb-play ai-ico" v-html="icon('play')"></span></span>
                <span class="ai-cap-row-text"><b>{{ item.title }}</b><small>{{ item.summary }}</small><em v-if="item.group === 'cannot'">可以改问：{{ item.example }}</em></span>
              </button>
            </section>
          </el-drawer>
          <el-dialog :model-value="!!capDetail" width="480px" align-center append-to-body class="ai-theme ai-cap-dialog" data-test="ai-capability-dialog" @update:model-value="value => { if (!value) capDetail = null; }">
            <template v-if="capDetail">
              <div class="ai-cap-media">
                <video v-if="showVideo" :key="capDetail.id" controls preload="metadata" :poster="capDetail.video.poster" :src="capDetail.video.src" @error="onCapVideoError"></video>
                <div v-else class="ai-cap-steps"><figure v-for="(step, index) in capDetail.steps" :key="index"><img :src="step.image" :alt="step.text" /><figcaption><span class="ai-cap-step-no">{{ index + 1 }}</span>{{ step.text }}</figcaption></figure></div>
                <div v-if="capDetail.video && !capVideoFailed" class="ai-cap-switch"><button type="button" :class="{ on: capView === 'video' }" @click="capView = 'video'">视频</button><button type="button" :class="{ on: capView === 'steps' }" @click="capView = 'steps'">图文</button></div>
              </div>
              <h3 class="ai-cap-title">{{ capDetail.title }}</h3>
              <p class="ai-cap-sum">{{ capDetail.summary }}</p>
              <div class="ai-cap-tries"><div v-for="text in capDetail.examples" :key="text" class="ai-cap-try"><span>{{ text }}</span><button type="button" class="ai-cap-try-btn" data-test="ai-capability-try" @click="tryCapability(capDetail, text)">试一试</button></div></div>
              <p class="ai-cap-boundary"><span class="ai-ico" v-html="icon('alert')"></span>边界：{{ capDetail.boundary }}</p>
            </template>
          </el-dialog>
          <el-dialog v-model="reportDialog" width="1100px" top="4vh" :close-on-click-modal="true" class="portal-vue-ai-report-dialog ai-theme">
<template #header>
              <div style="width:100%">
                <div class="portal-vue-ai-report-dialog-head">
                  <strong>{{ activeReport()?.title || "分析报告" }}</strong>
                  <div class="portal-vue-ai-report-dialog-actions">
                    <el-button size="small" :loading="activeReport()?._sharing" @click="shareReport(activeReport())">{{ activeReport()?._shared ? "已复制链接" : "复制分享链接" }}</el-button>
                    <el-button v-if="activeReport()?.sourceId && findSession(activeReport().sourceId)" size="small" @click="jumpToSource(activeReport())">打开来源会话</el-button>
                  </div>
                </div>
                <div v-if="activeReport()?._shareUrl" class="portal-vue-ai-share-line">
                  <span class="portal-vue-muted">分享链接</span>
                  <el-input :model-value="activeReport()._shareUrl" readonly size="small" class="portal-vue-ai-share-input" @click="selectShareInput">
                    <template #append><el-button @click.stop="copyShareUrl(activeReport())">复制</el-button></template>
                  </el-input>
                </div>
              </div>
            </template>
            <div v-if="activeReport()" class="portal-vue-ai-report-dialog-body">
              <div class="portal-vue-ai-refs" style="margin-bottom:10px">
                <el-tag size="small" :type="activeReport().channel === '飞书机器人' ? 'success' : 'primary'" :effect="activeReport().channel === '飞书机器人' ? 'plain' : 'light'">{{ activeReport().channel }}</el-tag>
                <el-tag size="small" effect="plain">{{ activeReport().scenario }}</el-tag>
                <el-tag v-for="table in activeReport().tables" :key="table" size="small" effect="plain">{{ table }}</el-tag>
                <time style="margin-left:auto;font-size:12px;color:#a5aebd">{{ activeReport().time }}</time>
              </div>
              <p v-if="activeReport().summary" class="portal-vue-ai-report-summary"><span>结论摘要</span>{{ activeReport().summary }}</p>
              <div class="portal-vue-ai-report-dialog-content">
                <div v-if="activeReport().markdown" class="portal-vue-ai-report-body portal-vue-ai-report-dialog-markdown" v-html="reportMarkdownHtml(activeReport())"></div>
                <div v-if="!activeReport().markdown && activeReport().messages.length" v-for="(msg, index) in activeReport().messages" :key="index" class="portal-vue-ai-message" :class="msg.role">
                  <div class="portal-vue-ai-bubble" :class="{ 'portal-vue-ai-report': msg.html }">
                    <template v-if="msg.html"><div class="portal-vue-ai-report-body" v-html="msg.html"></div></template>
                    <template v-else><p v-for="(line, li) in msg.lines" :key="li">{{ line }}</p><div v-if="msg.confirms" class="portal-vue-ai-confirms"><el-tag v-for="item in msg.confirms" :key="item" size="small" type="info" effect="plain">{{ item }}</el-tag></div><div v-if="msg.refs" class="portal-vue-ai-refs"><el-tag v-for="ref in msg.refs" :key="ref" size="small" effect="plain">{{ ref }}</el-tag></div></template>
                  </div>
                </div>
                <p v-if="!activeReport().markdown && !activeReport().messages.length" class="portal-vue-muted">{{ activeReport().summary || "（无内容）" }}</p>
              </div>
            </div>
          </el-dialog>
          <el-dialog v-model="scheduleDialog" :title="scheduleForm.id ? '编辑定时分析任务' : '新建定时分析任务'" width="560px" append-to-body class="ai-theme ai-schedule-dialog" data-test="ai-schedule-dialog">
            <el-form label-position="top" size="default" class="ai-schedule-form">
              <el-form-item label="任务名称">
                <el-input v-model="scheduleForm.name" placeholder="例如：每日投放消耗与 ROI 异动日报" maxlength="40"></el-input>
              </el-form-item>
              <div class="ai-schedule-form-row">
                <el-form-item label="执行频率">
                  <el-select v-model="scheduleForm.frequency" style="width:100%">
                    <el-option label="每天" value="每天"></el-option>
                    <el-option label="每个工作日（周一至周五）" value="每个工作日"></el-option>
                    <el-option label="每周（自定义星期）" value="每周"></el-option>
                    <el-option label="每月（指定日期）" value="每月"></el-option>
                    <el-option label="每小时" value="每小时"></el-option>
                  </el-select>
                </el-form-item>
                <el-form-item :label="scheduleForm.frequency === '每小时' ? '每小时触发分钟' : '触发时间'">
                  <el-select v-if="scheduleForm.frequency === '每小时'" v-model="scheduleForm.time" style="width:100%">
                    <el-option label="整点 (:00)" value="00"></el-option>
                    <el-option label="15 分 (:15)" value="15"></el-option>
                    <el-option label="30 分 (:30)" value="30"></el-option>
                    <el-option label="45 分 (:45)" value="45"></el-option>
                  </el-select>
                  <el-time-select v-else v-model="scheduleForm.time" start="00:00" step="00:30" end="23:30" placeholder="选择触发时间" style="width:100%"></el-time-select>
                </el-form-item>
              </div>
              <el-form-item v-if="scheduleForm.frequency === '每周'" label="每周执行日（可多选）">
                <div class="ai-weekday-pills">
                  <button v-for="wk in weekdayOptions" :key="wk.value" type="button" class="ai-weekday-pill" :class="{ active: (scheduleForm.weekdays || []).includes(wk.value) }" @click="toggleScheduleWeekday(wk.value)">{{ wk.label }}</button>
                </div>
              </el-form-item>
              <el-form-item v-if="scheduleForm.frequency === '每月'" label="每月执行日期">
                <el-select v-model="scheduleForm.monthDay" style="width:100%">
                  <el-option v-for="d in 28" :key="d" :label="'每月 ' + d + ' 日'" :value="d"></el-option>
                  <el-option label="每月最后一天" :value="31"></el-option>
                </el-select>
              </el-form-item>
              <div class="ai-schedule-form-row">
                <el-form-item label="定时推送方式">
                  <el-select v-model="scheduleForm.channel" style="width:100%">
                    <el-option label="观星台飞书机器人" value="观星台飞书机器人"></el-option>
                    <el-option label="不推送（仅归档至分组）" value="不推送"></el-option>
                  </el-select>
                </el-form-item>
                <el-form-item label="结果归属分组">
                  <div class="ai-group-select-row">
                    <el-select v-model="scheduleForm.groupId" placeholder="选择归属分组" style="flex:1">
                      <el-option v-for="g in sessionFolders" :key="g.id" :label="g.name" :value="g.id"></el-option>
                    </el-select>
                    <el-button size="small" @click="createSessionGroup(true)">＋ 新建</el-button>
                  </div>
                </el-form-item>
              </div>
              <el-form-item v-if="scheduleForm.channel === '观星台飞书机器人'" label="飞书接收对象（默认推送本人私聊，也可填群名）">
                <el-input v-model="scheduleForm.target" placeholder="例如：曾祥竞（私聊） 或 增长投放核心群"></el-input>
              </el-form-item>
              <el-form-item label="分析指令（到点自动向 AI 提问）">
                <el-input v-model="scheduleForm.prompt" type="textarea" :rows="3" placeholder="描述需要定时统计的指标、维度与异常预警条件…"></el-input>
              </el-form-item>
              <div class="ai-schedule-form-switch">
                <span>保存后立即启用定时调度</span>
                <el-switch v-model="scheduleForm.enabled"></el-switch>
              </div>
            </el-form>
            <template #footer>
              <el-button @click="scheduleDialog = false">取消</el-button>
              <el-button type="primary" @click="saveScheduleForm">{{ scheduleForm.id ? '保存修改' : '创建并启用' }}</el-button>
            </template>
          </el-dialog>
            </section>
          </div>
        </section>
      </el-config-provider>
    `,
    data:()=>({
      reportTemplates: [],
      scenario: "general",
      input: "",
      thinking: false,
      mentionOpen: false,
      mentionIndex: 0,
      mentionKeyword: "",
      activeBusinessLine: "",
      lineChoicesSeen: false,
      models: [],
      modelsLoading: false,
      modelPop: false,
      modelKeyword: "",
      model: "",
      sessions: analysisSessionsSeed.map(session => createAnalysisSession(session)),
      gatewayTables: [],
      reasoning: "high",
      /** 用户上次手动选的思考档位（跨模型、跨刷新记住）；模型不支持时自动落到该模型默认档 */
      reasoningPref: "",
      maxTokens: 1000000,
      defaultModel: "",
      modelLimits: {},
      modelCaps: {},
      historyTimer: null,
      historyLastAt: 0,
      reports: analysisReportsSeed.map(report => createAnalysisReport(report)),
      assetView: false,
      scheduleView: false,
      schedules: loadInitialSchedules(),
      sessionFolders: loadInitialSessionGroups(),
      secCollapse: (() => { try { return { pinned: false, history: false, folders: false, ...JSON.parse(localStorage.getItem("portalAiSecCollapse") || "{}") }; } catch { return { pinned: false, history: false, folders: false }; } })(),
      regularExpanded: false,
      weekdayOptions: WEEKDAY_OPTIONS,
      scheduleKeyword: "",
      scheduleEnabledOnly: false,
      scheduleDialog: false,
      scheduleForm: { id: "", name: "", frequency: "每天", weekdays: ["1"], monthDay: 1, time: "09:00", channel: "观星台飞书机器人", target: "曾祥竞（私聊）", groupId: "GRP_DAILY_PUSH", businessLine: "通用", prompt: "", tables: [], enabled: true, sourceSessionId: "" },
      attachments: [],
      attachBusy: false,
      lastImages: [],
      fb: { visible: false, msg: null, comment: "", images: [], busy: false, submitting: false },
      etaStartAt: 0,
      etaNow: 0,
      etaEstimate: null,
      etaTimer: null,
      capDrawer: false,
      capDetail: null,
      capView: "video",
      capVideoFailed: false,
      reportDialog: false,
      activeReportId: "",
      activeId: analysisSessionsSeed[0]?.id || "",
      sessionKeyword: "",
      sessionChannel: "all",
      assetKeyword: "",
      assetStarOnly: false,
      canvasReportId: "",
      inspectedTable: null,
      slashOpen: false,
      slashIndex: 0,
      slashKeyword: "",
      copiedId: "",
      abortCtrl: null,
      activeTurnIndex: 0,
      hoverTurnIndex: -1,
      hoverTurnTop: 0,
      navScrubbing: false,
      navFlashIndex: -1,
      navFlashTimer: null
    }),
    computed:{
      scenarios(){refreshTick.value;return this.skillScenarios;},
      /* 有权益表权限的用户，权益场景的问法排在能力卡里最前（看趋势 / 找原因各放最相关的） */
      equityExamples(){
        if(!this.myTables.includes("权益-账号维度消耗统计表"))return {};
        return {trend:["任哥近 7 天的消耗和自营 ROI 怎么样？","近 7 天各部门的消耗对比"],cause:["近 7 天自营签约率为什么下滑？"]};
      },
      skillScenarios(){
        const source = state.skills?.length ? state.skills : skillScenarioFallback;
        // 输出类 Skill（报告生成）不是用来选的分析技能：由「整理成报告」按钮或「出个周报」这类说法按需调用
        return source.filter(item=>item.id!=="numa-warehouse"&&item.kind!=="output"&&item.enabled!==false&&item.status!=="已停用").sort((a,b)=>(a.sort||99)-(b.sort||99)).map(item=>({...item,key:item.scenarioKey||item.id,icon:item.icon||"✦",name:item.title||item.name,desc:item.displayDesc||item.desc||""}));
      },
      /* 能力导览：Skill 列表还没加载时（用兜底数据）全部显示，加载后只显示仍在线的 Skill 对应的卡片 */
      capabilityGroups(){
        refreshTick.value;
        const keys=state.skills?.length?this.skillScenarios.map(item=>item.key):null;
        return groupCapabilities(visibleCapabilities(aiCapabilities.list,keys));
      },
      /* 详情弹层：有视频、没出错、且选的是「视频」时放视频，否则放图文 */
      showVideo(){return !!(this.capDetail&&this.capDetail.video&&this.capDetail.video.src)&&!this.capVideoFailed&&this.capView==="video";},
      /* 「我暂时做不了什么」抽屉：只列需要补充信息的和暂时做不了的（能做的已经是首页卡片） */
      boundaryGroups(){return this.capabilityGroups.filter(group=>group.key!=="can");},
      capabilityCan(){
        const extra=this.equityExamples;
        const items=(this.capabilityGroups.find(group=>group.key==="can")||{items:[]}).items;
        return items.map(item=>extra[item.id]?{...item,examples:[...new Set([...extra[item.id],...item.examples])]}:item);
      },
      activeSkill(){return this.skillScenarios.find(item=>item.key===this.scenario);},
      scenarioHint(){return this.activeSkill?.kind==="router"?"自动根据问题内容与你可用的技能选择，也可以手动切换":`当前使用「${this.scenarioName}」，可随时切换，或选「通用分析」让系统自动选择`;},
      scenarioName(){return this.activeSkill?.name||"单表分析";},
      activeSession(){return this.sessions.find(item => item.id === this.activeId) || this.sessions[0] || { messages: [] };},
      currentUser(){refreshTick.value;return state.users.find(user=>user.name==="曾祥竞")||state.users[0];},
      myTables(){refreshTick.value;return this.gatewayTables.length?this.gatewayTables:this.fallbackTables;},
      fallbackTables(){
        const group=state.groups.find(item=>item.name===this.currentUser?.group);
        if(!group)return[];
        if(group.tables?.includes("全部数据表"))return state.assets.map(table=>table.cnName);
        return group.tables||[];
      },
      mentionTables(){
        const keyword=this.mentionKeyword.trim().toLowerCase();
        return this.myTables.filter(table=>!keyword||table.toLowerCase().includes(keyword));
      },
      bizLineMeta(){
        const meta={};
        state.assets.forEach(table=>{if(table.bizLine)meta[table.cnName]=table.bizLine;});
        return meta;
      },
      tableGroups(){
        const groups=[];
        const lines=[...new Set(this.myTables.map(table=>this.bizLineMeta[table]).filter(Boolean))];
        for(const line of lines){
          const tables=this.myTables.filter(table=>this.bizLineMeta[table]===line);
          if(tables.length)groups.push({name:line,tables});
        }
        const rest=this.myTables.filter(table=>!this.bizLineMeta[table]);
        if(rest.length)groups.push({name:"其他",tables:rest});
        return groups;
      },
      /* 可选业务线：知识库里的业务线（不含「公共」），且该线或「公共」下至少有一张我有权限的表 */
      lineChoices(){
        refreshTick.value;
        const mine=new Set(this.myTables);
        const lineOf=knowledgeData.tableLines||{};
        const hasTable=name=>Object.entries(lineOf).some(([table,line])=>line===name&&mine.has(table));
        const publicOk=hasTable("公共");
        return (knowledgeData.businessLines||[]).map(line=>line.name).filter(name=>name&&name!=="公共"&&(publicOk||hasTable(name)));
      },
      clarifyQuestions(){
        const config=this.activeSkill?.clarification;
        if(!config?.enabled)return [];
        const list=Array.isArray(config.questions)&&config.questions.length?config.questions
          :(config.question?[{key:"businessLine",label:"业务线",question:config.question,options:config.options||[]}]:[]);
        // 业务线这一问的选项改用用户能选的业务线；一条都没有时才保留技能自己配的
        return this.lineChoices.length?list.map(item=>item.key==="businessLine"?{...item,options:this.lineChoices}:item):list;
      },
      currentContextLimit(){return this.modelLimits[this.model]||1000000;},
      /** 当前模型的思考档位：空数组 = 该模型不支持思考，输入框里不出现「深度」这一项 */
      reasoningChoices(){
        const cap=this.modelCaps[this.model];
        const levels=(cap&&cap.reasoning&&cap.reasoning.levels)||[];
        /* 档位不止 快速/标准/深度 时，没有中文名的档位直接显示原名 */
        return levels.map(value=>({value,label:((MODEL_REASONING_CHOICES.find(item=>item.value===value))||{}).label||value}));
      },
      shownModels(){const keyword=this.modelKeyword.trim().toLowerCase();return keyword?this.models.filter(item=>String(item).toLowerCase().includes(keyword)):this.models;},
      reasoningLabel(){return (this.reasoningChoices.find(item=>item.value===this.reasoning)||{}).label||"";},
      reasoningSupported(){return this.reasoningChoices.length>0;},
      /* 生成中的「已用 · 预计」文案；不在生成中为空 */
      etaText(){return this.thinking||this.activeSession.messages.some(msg=>msg.streaming&&!msg.html)?aiChatHelpers.formatEta((this.etaNow-this.etaStartAt)/1000,this.etaEstimate):"";},
      /* 业务线下拉按当前文字自适应宽度，不留固定宽度的空白 */
      lineSelectWidth(){return `${aiChatHelpers.chipWidth(this.activeBusinessLine||"通用")}px`;},
      /* @ 下拉里当前高亮那张表的介绍（鼠标移上去或键盘选中都会更新） */
      mentionInfo(){
        const name=this.mentionTables[this.mentionIndex];
        return name?aiChatHelpers.tableIntro(state.assets.find(asset=>asset.cnName===name),name):null;
      },
      filteredSessionsAll(){
        return aiChatHelpers.filterSessions(this.sessions,{keyword:this.sessionKeyword,channel:this.sessionChannel});
      },
      customGroupsView(){
        const list=this.filteredSessionsAll;
        return this.sessionFolders.map(folder=>({
          ...folder,
          items:list.filter(s=>s.groupId===folder.id)
        }));
      },
      sessionGroups(){
        const folderIds=new Set(this.sessionFolders.map(f=>f.id));
        const ungrouped=this.filteredSessionsAll.filter(s=>!s.groupId||!folderIds.has(s.groupId));
        return aiChatHelpers.groupSessionsWithPin(ungrouped);
      },
      pinnedSessionList(){
        const hit=this.sessionGroups.find(g=>g.key==="pinned");
        return hit?hit.items:[];
      },
      regularGroupsAll(){
        return this.sessionGroups.filter(g=>g.key!=="pinned");
      },
      regularSessionTotal(){
        return this.regularGroupsAll.reduce((sum,g)=>sum+g.items.length,0);
      },
      visibleRegularGroups(){
        const limit=this.regularExpanded||this.sessionKeyword.trim()?Infinity:3;
        let remain=limit;
        const out=[];
        for(const grp of this.regularGroupsAll){
          if(remain<=0)break;
          const items=grp.items.slice(0,remain);
          if(items.length){out.push({...grp,items});remain-=items.length;}
        }
        return out;
      },
      hiddenRegularCount(){
        if(this.regularExpanded||this.sessionKeyword.trim())return 0;
        return Math.max(0,this.regularSessionTotal-3);
      },
      filteredReports(){
        const kw=String(this.assetKeyword||"").trim().toLowerCase();
        return this.reports.filter(report=>{
          if(this.assetStarOnly&&!report.starred)return false;
          if(!kw)return true;
          return [report.title,report.scenario,report.summary,...(report.tables||[])].join(" ").toLowerCase().includes(kw);
        });
      },
      activeScheduleCount(){
        return this.schedules.filter(item=>item.enabled).length;
      },
      filteredSchedules(){
        const kw=String(this.scheduleKeyword||"").trim().toLowerCase();
        return this.schedules.filter(task=>{
          if(this.scheduleEnabledOnly&&!task.enabled)return false;
          if(!kw)return true;
          return [task.name,task.target,task.channel,task.prompt,task.businessLine,...(task.tables||[])].join(" ").toLowerCase().includes(kw);
        });
      },
      isStreaming(){return (this.activeSession?.messages||[]).some(msg=>msg.streaming);},
      chatTurns(){return aiChatHelpers.buildChatTurns(this.activeSession?.messages||[],{reportTitleOf:id=>this.reportTitleOf(id),sessionTime:this.activeSession?.time||""});},
      hoveredTurn(){return this.hoverTurnIndex>=0&&this.hoverTurnIndex<this.chatTurns.length?this.chatTurns[this.hoverTurnIndex]:null;},
      inputMentionedTables(){return aiChatHelpers.extractMentionedTables(this.input,this.myTables);},
      slashMatches(){
        const kw=String(this.slashKeyword||"").trim().toLowerCase();
        return (aiChatHelpers.SLASH_COMMANDS||[]).filter(item=>!kw||item.cmd.toLowerCase().includes(kw)||item.title.toLowerCase().includes(kw)||item.desc.toLowerCase().includes(kw));
      },
      canvasReport(){return this.canvasReportId?this.reports.find(item=>item.id===this.canvasReportId)||null:null;},
      canvasOutline(){return this.canvasReport?.markdown&&aiRichView?aiRichView.extractOutline(this.canvasReport.markdown):[];},
      latestSessionReport(){
        const msgs=this.activeSession?.messages||[];
        for(let i=msgs.length-1;i>=0;i--){
          if(msgs[i].reportId){const hit=this.reports.find(r=>r.id===msgs[i].reportId);if(hit)return hit;}
        }
        return null;
      },
      archivedReports(){refreshTick.value;return this.reports;},
      assetTree(){
        const groups={};
        this.reports.forEach(report=>{
          (groups[report.scenario]=groups[report.scenario]||[]).push(report);
        });
        return Object.entries(groups).map(([scenario,list])=>({
          id:`folder-${scenario}`,label:scenario,type:"scenario",count:list.length,
          children:list.map(report=>({id:report.id,label:report.title,type:"report",reportId:report.id}))
        }));
      }
    },
    watch:{
      // 选中的业务线不再可选（知识库更新、权限或账号变化）就清掉，避免把失效的名字发出去
      lineChoices(list){
        if(this.activeBusinessLine&&!list.includes(this.activeBusinessLine)){this.activeBusinessLine="";return;}
        // 知识库是异步加载的：第一次拿到可选业务线时，补上当前会话的业务线（刷新页面后历史可能先于知识库到）。
        // 只在还没选业务线时补，且只补仍可选的名字，所以不会和上面的清空来回打架
        if(list.length&&!this.lineChoicesSeen){
          this.lineChoicesSeen=true;
          if(!this.activeBusinessLine){const line=this.sessionLine(this.activeSession);if(line&&list.includes(line))this.activeBusinessLine=line;}
        }
      }
    },
    mounted(){
      this.pageHandler=event=>{if(event.detail?.page==="灵犀智析"){this.loadGatewaySkills();this.loadMyTables();this.loadModels();this.$nextTick(()=>{this.scrollChatToStart();this.enhanceRichViews();});}};
      window.addEventListener("portal:page-change",this.pageHandler);
      this.loadModels();
      this.loadGatewaySkills();
      this.loadHistory().then(()=>this.$nextTick(()=>{this.scrollChatToStart();this.enhanceRichViews();}));
      this.$nextTick(()=>this.enhanceRichViews());
    },
    updated(){this.enhanceRichViews();},
    beforeUnmount(){window.removeEventListener("portal:page-change",this.pageHandler);clearInterval(this.etaTimer);clearTimeout(this.navFlashTimer);this.abortCtrl?.abort();},
    methods:{
      icon: aiUi.icon,
      lineIconName: aiChatHelpers.lineIconName,
      modelIconName: aiChatHelpers.modelIconName,
      /* 打开 / 切换会话后的滚动位置：有消息停在最新一条，空会话（欢迎页）回到顶部，免得标题被卷到上面 */
      scrollChatToStart(){const box=this.$refs.chatBox;if(box)box.scrollTo({top:this.activeSession?.messages?.length?box.scrollHeight:0});this.activeTurnIndex=Math.max(0,this.chatTurns.length-1);this.hoverTurnIndex=-1;},
      onChatScroll(){
        const box=this.$refs.chatBox;
        if(!box||!this.chatTurns.length)return;
        const topLine=box.scrollTop+80;
        let current=0;
        for(const turn of this.chatTurns){
          const el=box.querySelector(`[data-msg-index="${turn.msgIndex}"]`);
          if(el&&el.offsetTop<=topLine)current=turn.index;
        }
        this.activeTurnIndex=current;
      },
      onTurnDotHover(index,event){
        this.hoverTurnIndex=index;
        const nav=this.$refs.turnNav;
        const btn=event?.currentTarget;
        if(nav&&btn){
          const nr=nav.getBoundingClientRect();
          const br=btn.getBoundingClientRect();
          this.hoverTurnTop=Math.max(0,Math.round(br.top-nr.top+br.height/2));
        }
      },
      resolveTurnFromClientY(clientY){
        const nav=this.$refs.turnNav;
        if(!nav||!this.chatTurns.length)return -1;
        const dots=Array.from(nav.querySelectorAll(".ai-turn-dot"));
        if(!dots.length)return -1;
        let best=0,bestDist=Infinity;
        dots.forEach((dot,idx)=>{
          const r=dot.getBoundingClientRect();
          const d=Math.abs(clientY-(r.top+r.height/2));
          if(d<bestDist){bestDist=d;best=idx;}
        });
        const nr=nav.getBoundingClientRect();
        const br=dots[best].getBoundingClientRect();
        this.hoverTurnTop=Math.max(0,Math.round(br.top-nr.top+br.height/2));
        return best;
      },
      onTurnNavDown(event){
        if(event.button!==0)return;
        this.navScrubbing=true;
        event.currentTarget?.setPointerCapture?.(event.pointerId);
        const idx=this.resolveTurnFromClientY(event.clientY);
        if(idx>=0){this.hoverTurnIndex=idx;this.jumpToTurn(this.chatTurns[idx],true);}
      },
      onTurnNavMove(event){
        const idx=this.resolveTurnFromClientY(event.clientY);
        if(idx<0)return;
        if(idx!==this.hoverTurnIndex){
          this.hoverTurnIndex=idx;
          if(this.navScrubbing)this.jumpToTurn(this.chatTurns[idx],true);
        }
      },
      onTurnNavUp(){this.navScrubbing=false;},
      onTurnNavLeave(){if(!this.navScrubbing)this.hoverTurnIndex=-1;},
      jumpToTurn(turn,instant=false){
        if(!turn)return;
        this.activeTurnIndex=turn.index;
        const box=this.$refs.chatBox;
        if(!box)return;
        const target=box.querySelector(`[data-msg-index="${turn.msgIndex}"]`);
        if(!target)return;
        box.scrollTo({top:Math.max(0,target.offsetTop-18),behavior:instant?"auto":"smooth"});
        if(!instant){
          clearTimeout(this.navFlashTimer);
          this.navFlashIndex=turn.msgIndex;
          this.navFlashTimer=setTimeout(()=>{this.navFlashIndex=-1;},900);
        }
      },
      openCapabilityDrawer(){this.capDrawer=true;},
      onCapVideoError(){this.capVideoFailed=true;},
      openCapability(item){this.capDetail=item;this.capView="video";this.capVideoFailed=false;},
      /* 「试一试」：把示例问法填进输入框（有草稿则追加到新的一行），不自动发送 */
      tryCapability(item,text){
        this.input=mergeDraft(this.input,text||item.example);
        this.capDetail=null;this.capDrawer=false;
        this.$nextTick(()=>this.$refs.inputBox?.focus?.());
      },
      /* ===== 粘贴图片：压缩成长边 ≤ 1600 的 JPEG，只在发送时带给网关（不落盘、不进聊天记录，记录里只有缩略图） ===== */
      async readImages(files,existingCount){
        const picked=aiAttachments.pickImageFiles(files,existingCount);
        if(picked.overflow)ep.ElMessage.warning(`最多 ${aiAttachments.MAX_IMAGES} 张图片，多出来的 ${picked.overflow} 张没有添加`);
        if(picked.tooBig)ep.ElMessage.warning(`有 ${picked.tooBig} 张图片超过 20 MB，没有添加`);
        const done=[];
        for(const file of picked.accepted){
          try{
            const dataUrl=await aiAttachments.compressImage(file);
            done.push({id:`${Date.now()}-${done.length}-${Math.random().toString(36).slice(2,6)}`,dataUrl,thumb:await aiAttachments.makeThumb(dataUrl)});
          }catch(error){ep.ElMessage.warning(error.message||"这张图片无法处理");}
        }
        return done;
      },
      async addImageFiles(files){
        this.attachBusy=true;
        try{this.attachments=[...this.attachments,...await this.readImages(files,this.attachments.length)];}
        finally{this.attachBusy=false;}
      },
      removeAttachment(index){this.attachments=this.attachments.filter((item,at)=>at!==index);},
      /* ===== 负反馈：评语 + 截图 + 自动带上的上下文 ===== */
      openFeedback(msg){this.fb={visible:true,msg,comment:"",images:[],busy:false,submitting:false};},
      async addFeedbackFiles(files){
        this.fb.busy=true;
        try{this.fb.images=[...this.fb.images,...await this.readImages(files,this.fb.images.length)];}
        finally{this.fb.busy=false;}
      },
      onFeedbackPaste(event){
        const files=aiAttachments.filesFromClipboard(event.clipboardData);
        if(!files.length)return;
        event.preventDefault();
        this.addFeedbackFiles(files);
      },
      onFeedbackPick(event){
        const files=Array.from(event.target.files||[]);
        event.target.value="";
        if(files.length)this.addFeedbackFiles(files);
      },
      removeFeedbackImage(index){this.fb.images=this.fb.images.filter((item,at)=>at!==index);},
      /* 上下文由页面自动收集：问题、最近几轮对话、业务线、引用的表、模型、skill、会话、页面和浏览器信息 */
      feedbackContext(msg){
        const messages=this.activeSession.messages;
        const elapsed=Number((String(msg.meta||"").match(/耗时\s*([\d.]+)s/)||[])[1]);
        const version=(document.querySelector('script[src*="assets/portal/core.js"]')?.getAttribute("src")||"").match(/[?&]v=(\w+)/)?.[1]||"";
        return aiAttachments.buildFeedbackContext({
          messages,index:messages.indexOf(msg),textOf:item=>this.answerTextOf(item),
          businessLine:this.activeBusinessLine||"",tables:(this.metaItems(msg.meta).find(item=>item.k==="引用表")||{}).list||[],
          model:this.model,reasoning:this.reasoning,skill:msg.plan?.skillName||msg.skillId||"",sessionId:this.activeSession.id,
          page:location.hash,userAgent:navigator.userAgent,appVersion:version,viewport:`${innerWidth}x${innerHeight}`,
          elapsedSeconds:Number.isFinite(elapsed)?elapsed:undefined
        });
      },
      async submitFeedback(){
        if(this.fb.submitting||!this.fb.msg)return;
        this.fb.submitting=true;
        const ok=await this.postFeedback(this.fb.msg,"down",{comment:this.fb.comment,images:this.fb.images.map(item=>item.dataUrl),context:this.feedbackContext(this.fb.msg)});
        this.fb.submitting=false;
        if(ok)this.fb.visible=false;
      },
      async postFeedback(msg,rating,extra={}){
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/feedback`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:msg.requestId,rating,comment:"",answer:this.answerTextOf(msg),...extra})});
          if(!response.ok){const data=await response.json().catch(()=>({}));ep.ElMessage.warning(data.error||"提交失败，请稍后再试");return false;}
          msg.feedback=rating;
          this.persistHistory(true);
          ep.ElMessage.success("感谢反馈");
          return true;
        }catch(error){ep.ElMessage.warning("提交失败：无法连接分析网关");return false;}
      },
      /* 回答末尾「引用了」的 skill：名称优先用 plan 里的，简介来自 Skill 注册表（鼠标移上去显示） */
      skillRefs(msg){
        return aiChatHelpers.skillsUsed(msg).map(item=>{
          const skill=(state.skills||[]).find(entry=>entry.id===item.id)||{};
          const iconSrc=resolveSkillIcon(skill.icon);
          return {id:item.id,name:item.name||skill.title||skill.name||item.id,desc:skill.desc||skill.displayDesc||"",iconSrc:isImageIconValue(iconSrc)?iconSrc:""};
        });
      },
      /* ===== 预计回答时长：按「模型 | 思考档位」记住最近 10 次耗时，用中位数估计这次要多久 ===== */
      etaKey(){return `${this.model}|${this.reasoning}`;},
      readDurations(){try{return (JSON.parse(localStorage.getItem("portalAnswerDurations")||"{}")[this.etaKey()])||[];}catch(error){return [];}},
      etaBegin(){
        clearInterval(this.etaTimer);
        this.etaStartAt=Date.now();this.etaNow=this.etaStartAt;
        this.etaEstimate=aiChatHelpers.estimateSeconds(this.readDurations());
        this.etaTimer=setInterval(()=>{this.etaNow=Date.now();},1000);
      },
      /* 结束计时；成功的回答才记下耗时，失败的不计入估计 */
      etaEnd(ok){
        clearInterval(this.etaTimer);this.etaTimer=null;
        if(!ok||!this.etaStartAt)return;
        try{
          const all=JSON.parse(localStorage.getItem("portalAnswerDurations")||"{}");
          all[this.etaKey()]=aiChatHelpers.pushDuration(all[this.etaKey()],(Date.now()-this.etaStartAt)/1000);
          localStorage.setItem("portalAnswerDurations",JSON.stringify(all));
        }catch(error){/* 存不了就不记 */}
      },
      /* 助手消息上方的 Trace 行（见 ai-chat-helpers.js），旧消息没有过程信息时为空 */
      traceRows(msg){return aiChatHelpers.buildTraceRows(msg,this.metaItems,this.etaText);},
      /* 「运行详情」只放元信息里除「引用表」以外的条目（引用表有自己的一行） */
      detailItems(msg){return this.metaItems(msg.meta).filter(item=>item.k!=="引用表");},
      isTraceOpen(msg,key){return key==="reasoning"?!!msg.thinkOpen:!!(msg.traceOpen&&msg.traceOpen[key]);},
      toggleTrace(msg,key){
        if(key==="reasoning"){msg.thinkOpen=!msg.thinkOpen;return;}
        if(!msg.traceOpen)msg.traceOpen={};
        msg.traceOpen[key]=!msg.traceOpen[key];
      },
      async loadGatewaySkills(){
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/skills`);
          if(!response.ok)return;
          const list=await response.json();
          if(Array.isArray(list)&&list.length){
            const remotes=list.map(entry=>{
              const builtin=skillRegistrySeed.find(item=>item.id===entry.id);
              return builtin?{...entry,name:builtin.name,version:builtin.version,icon:builtin.icon,title:builtin.title,displayDesc:builtin.displayDesc,sort:builtin.sort,scenarioKey:builtin.scenarioKey,desc:builtin.desc,clarification:entry.clarification||builtin.clarification,assetScope:entry.assetScope||builtin.assetScope,responseContract:entry.responseContract||builtin.responseContract,versions:entry.versions||builtin.versions,stats:entry.stats||builtin.stats}:{...entry,versions:entry.versions||[],stats:entry.stats||{calls:0,successRate:"—",avgLatency:"—",tokens:"—"}};
            });
            // 门户手动新增的 Skill 不在网关注册表里，刷新时保留，避免刚建完就消失
            const locals=(state.skills||[]).filter(item=>item.local&&!remotes.some(entry=>entry.id===item.id));
            state.skills=[...remotes,...locals];
          }
        }catch(error){/* 网关未启动时保留内置注册表 */}
      },
      async loadHistory(){
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/history`);
          if(!response.ok)return;
          const data=await response.json();
          const sessions=Array.isArray(data.sessions)?data.sessions:[];
          const reports=Array.isArray(data.reports)?data.reports:[];
          if(sessions.length){
            const loaded=sessions.map(s=>createAnalysisSession({
              ...s,
              messages:(s.messages||[]).map(m=>({...m,lines:Array.isArray(m.lines)?[...m.lines]:[],refs:m.refs?[...m.refs]:undefined,streaming:false}))
            }));
            // 保留两个置顶示例会话（定时任务 & 复杂步骤拆解），避免线上已有历史覆盖后看不到示例样式
            // 示例会话以代码里的种子为准：服务器里存过的旧副本（缺步骤拆解、定时卡片等）会让示例变成普通对话，所以一律丢掉旧副本、用种子覆盖
            const demoIds=["AN_DEMO_SCHEDULE","AN_DEMO_STEPS"];
            const demos=analysisSessionsSeed
              .filter(seed=>demoIds.includes(seed.id))
              .map(seed=>createAnalysisSession(seed));
            this.sessions=[...demos,...loaded.filter(s=>!demoIds.includes(s.id))];
            this.sessions.forEach(s=>{if(s.status==="进行中")s.status="已完成";});
            this.activeId=this.sessions[0]?.id||this.activeId;
            this.restoreSessionLine(); // 刷新页面后业务线也跟着当前会话恢复（可选业务线还没加载时由 lineChoices 的 watch 补上）
          }
          if(reports.length){
            this.reports=reports.map(r=>createAnalysisReport({
              ...r,
              messages:(r.messages||[]).map(m=>({...m,lines:Array.isArray(m.lines)?[...m.lines]:undefined,refs:m.refs?[...m.refs]:undefined}))
            }));
          }
          if(!sessions.length&&!reports.length){
            // 首次运行：把内置演示记录一次性写入网关，所有访客看到一致的历史
            this.persistHistory();
          }
        }catch(error){/* 网关未启动时保留本地种子 */}
      },
      historyBody(){
        return JSON.stringify({sessions:this.sessions.map(s=>({...s,messages:s.messages.map(m=>({...m,streaming:false}))})),reports:this.reports});
      },
      /* 保存历史：默认防抖 600ms；immediate=true（回答完成时）立即保存。
         每次调用都会取消上一次的定时器，所以页面在定时器触发前被关闭 / 刷新就会丢数据——
         这里在 pagehide 时把还没发出的那一次用 keepalive 补发出去。 */
      persistHistory(immediate=false){
        clearTimeout(this.historyTimer);
        this.historyTimer=null;
        if(!this.historyFlushBound){
          this.historyFlushBound=true;
          window.addEventListener("pagehide",()=>{
            if(!this.historyPending)return;
            this.historyPending=false;
            try{fetch(`${analysisGatewayBase}/v1/history`,{method:"PUT",headers:{"Content-Type":"application/json"},body:this.historyBody(),keepalive:true}).catch(()=>{});}catch(error){/* 超过 keepalive 体积上限时放弃补发 */}
          });
        }
        const send=()=>{
          this.historyTimer=null;
          this.historyPending=false;
          fetch(`${analysisGatewayBase}/v1/history`,{method:"PUT",headers:{"Content-Type":"application/json"},body:this.historyBody()}).catch(()=>{/* 网关未启动时忽略 */});
        };
        this.historyPending=true;
        if(immediate)send();else this.historyTimer=setTimeout(send,600);
      },
      /* 当前登录人有权限的表：以服务端会话为准（/v1/auth/me），不再按写死的账号取 */
      async loadMyTables(){
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/auth/me`);
          if(!response.ok)return;
          const data=await response.json();
          if(Array.isArray(data.tables))this.gatewayTables=data.tables;
        }catch(error){/* 网关未启动时回退到权限组本地数据 */}
      },
      async loadModels(){
        this.modelsLoading=true;
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/models`);
          if(response.ok){
            const data=await response.json();
            this.models=data.models||[];
            this.defaultModel=data.default||this.models[0]||"";
            if(!this.models.includes(this.model))this.model=this.defaultModel;
            this.modelLimits={};
            this.modelCaps={};
            (data.details||[]).forEach(item=>{
              this.modelLimits[item.id]=item.contextLimit;
              this.modelCaps[item.id]={contextLimit:item.contextLimit,reasoning:item.reasoning||{levels:[],default:""},capabilityConfigured:Boolean(item.capabilityConfigured)};
            });
            this.applyMaxModelSettings();
          }
        }catch(error){/* 网关未启动时保持空列表，界面显示提示 */}
        this.modelsLoading=false;
      },
      /** 模型换了只改「默认」：上下文按该模型上限自动装填，思考档位沿用用户上次选的（不支持就落到该模型默认档） */
      pickModel(item){this.model=item;this.applyMaxModelSettings();this.modelPop=false;this.modelKeyword="";},
      pickLevel(level){this.changeReasoning(level);},
      applyMaxModelSettings(){
        const cap=this.modelCaps[this.model]||{};
        const levels=(cap.reasoning&&cap.reasoning.levels)||[];
        const preferred=this.reasoningPref||this.readReasoningPref();
        if(levels.length&&levels.includes(preferred))this.reasoning=preferred;
        else this.reasoning=(cap.reasoning&&cap.reasoning.default)||levels[levels.length-1]||"";
        this.maxTokens=this.currentContextLimit;
      },
      readReasoningPref(){
        try{return localStorage.getItem("portalReasoningPref")||"";}catch(error){return "";}
      },
      /** 用户手动选档：记住选择，下次提问 / 换回这个模型时都用它 */
      changeReasoning(level){
        if(!this.reasoningChoices.some(item=>item.value===level))return;
        this.reasoning=level;
        this.reasoningPref=level;
        try{localStorage.setItem("portalReasoningPref",level);}catch(error){/* 隐私模式忽略 */}
      },
      formatContextLimit(limit){
        const value=Number(limit)||0;
        if(value>=1000000)return (value/1000000).toFixed(value%1000000?1:0)+"M";
        return Math.round(value/1000)+"K";
      },
      newSession(){
        this.assetView=false;
        this.scheduleView=false;
        this.canvasReportId="";
        const existingEmpty=this.sessions.find(s=>!s.suggested&&(!s.messages||!s.messages.length));
        if(existingEmpty){
          this.activeId=existingEmpty.id;
          this.input="";
          this.mentionOpen=false;
          this.slashOpen=false;
          this.$nextTick(()=>this.$refs.inputBox?.focus?.());
          return;
        }
        const session=createAnalysisSession({title:"新的分析",scenario:this.scenarioName});
        session.status="进行中";
        this.sessions.unshift(session);
        this.activeId=session.id;
        this.input="";
        this.mentionOpen=false;
        this.slashOpen=false;
        this.persistHistory();
        this.$nextTick(()=>this.$refs.inputBox?.focus?.());
      },
      togglePinSession(session){
        session.pinned=!session.pinned;
        this.persistHistory(true);
      },
      async renameSession(session){
        try{
          const {value}=await ep.ElMessageBox.prompt("输入新的会话标题","重命名会话",{confirmButtonText:"保存",cancelButtonText:"取消",inputValue:session.title,inputValidator:val=>String(val||"").trim()?"":true});
          const next=String(value||"").trim();
          if(next){session.title=next.slice(0,40);this.persistHistory(true);}
        }catch{ /* 用户取消 */ }
      },
      async removeSession(session){
        if(!await confirmAction("删除会话",`确认删除「${session.title}」及其全部对话记录？`))return;
        this.sessions=this.sessions.filter(item=>item.id!==session.id);
        if(this.activeId===session.id){
          this.canvasReportId="";
          if(this.sessions.length)this.openSession(this.sessions[0].id);
          else this.newSession();
        }
        this.persistHistory(true);
      },
      enhanceRichViews(){
        if(!aiRichView)return;
        if(this.$refs.chatBox)aiRichView.enhanceContainer(this.$refs.chatBox);
        if(this.$refs.canvasBody)aiRichView.enhanceContainer(this.$refs.canvasBody);
      },
      verificationOf(msg){return aiChatHelpers.formatVerification(msg?.numericCheck);},
      async copyMessage(msg){
        const text=msg.reportId?this.reportMarkdownOf(msg.reportId):(msg.rawMarkdown||this.answerTextOf(msg));
        if(!text)return;
        try{
          await navigator.clipboard.writeText(text);
          this.copiedId=msg.requestId||"copied";
          ep.ElMessage.success("已复制到剪贴板");
          setTimeout(()=>{if(this.copiedId===(msg.requestId||"copied"))this.copiedId="";},1800);
        }catch{ep.ElMessage.warning("复制失败，请手动选中复制");}
      },
      regenerateMessage(msg){
        if(this.thinking||this.isStreaming)return;
        const messages=this.activeSession?.messages||[];
        const idx=messages.indexOf(msg);
        const userMsg=messages.slice(0,Math.max(idx,0)).reverse().find(item=>item.role==="user");
        const question=(userMsg?.lines||[]).join(" ").trim();
        if(!question)return;
        this.sendMessage({question,forcedSkillId:msg.plan?.skillId||""});
      },
      abortGeneration(){
        if(this.abortCtrl){this.abortCtrl.abort();this.abortCtrl=null;}
      },
      onComposerPick(event){
        const files=Array.from(event.target.files||[]);
        event.target.value="";
        if(files.length)this.addImageFiles(files);
      },
      openReportInCanvas(reportId){
        const report=this.reports.find(item=>item.id===reportId);
        if(!report){ep.ElMessage.info("该报告不存在或已被删除");return;}
        this.canvasReportId=report.id;
        this.$nextTick(()=>this.enhanceRichViews());
      },
      toggleCanvas(reportId){
        this.canvasReportId=this.canvasReportId===reportId?"":reportId;
        this.$nextTick(()=>this.enhanceRichViews());
      },
      scrollCanvasTo(headingText){
        const body=this.$refs.canvasBody;
        if(!body)return;
        const target=Array.from(body.querySelectorAll("h3,h4,h5,h6")).find(el=>el.textContent.trim()===headingText);
        if(target)target.scrollIntoView({behavior:"smooth",block:"start"});
      },
      exportReportMd(report){
        if(!report)return;
        const content=`# ${report.title}\n\n${report.summary?`> ${report.summary}\n\n`:""}${report.markdown||""}`;
        const blob=new Blob([content],{type:"text/markdown;charset=utf-8;"});
        const url=URL.createObjectURL(blob);
        const a=document.createElement("a");
        a.href=url;
        a.download=`${report.title.replace(/[\\/:*?"<>|]/g,"-")}.md`;
        a.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      },
      inspectTable(name){
        const asset=(state.assets||[]).find(item=>item.cnName===name||item.table===name);
        const intro=aiChatHelpers.tableIntro(asset,name);
        const allFields=(Array.isArray(asset?.fields)?asset.fields:[]).map(f=>({name:f.name||"",dataType:f.type||"",comment:f.comment||"",remark:f.remark||""}));
        this.inspectedTable={...intro,allFields};
      },
      citeInspectedTable(){
        if(!this.inspectedTable?.title)return;
        const token=`@${this.inspectedTable.title} `;
        if(!this.input.includes(`@${this.inspectedTable.title}`)){
          this.input=this.input?`${this.input.trimEnd()} ${token}`:token;
        }
        this.inspectedTable=null;
        this.$nextTick(()=>this.$refs.inputBox?.focus?.());
      },
      removeMention(table){
        this.input=String(this.input||"").replaceAll(`@${table} `,"").replaceAll(`@${table}`,"").trimStart();
      },
      applySlash(item){
        this.input=item.template;
        this.slashOpen=false;
        this.slashKeyword="";
        this.$nextTick(()=>this.$refs.inputBox?.focus?.());
      },
      /** 会话的业务线 = 该会话最近一次提问带的业务线 */
      sessionLine(session){
        const lastUser=[...(session?.messages||[])].reverse().find(msg=>msg.role==="user");
        return lastUser?.businessLine||"";
      },
      /** 业务线跟着会话走：恢复该会话最近一次提问的业务线（已不可选就清空） */
      restoreSessionLine(session=this.activeSession){
        const line=this.sessionLine(session);
        this.activeBusinessLine=line&&this.lineChoices.includes(line)?line:"";
      },
      openSession(id){
        this.activeId=id;
        this.canvasReportId="";
        const session=this.sessions.find(item=>item.id===id);
        this.restoreSessionLine(session);
        if(session)this.scenario="general"; // 不再手动选 Skill：一律走自动路由，按问题动态加载
        this.$nextTick(()=>{this.scrollChatToStart();this.enhanceRichViews();});
      },
      setScenario(key){
        this.scenario=key;
        const session=this.activeSession;
        if(session&&!session.messages.length&&!session.suggested)session.scenario=this.scenarioName;
      },
      isImageIcon(icon){return isImageIconValue(icon);},
      resolveIcon(icon){return resolveSkillIcon(icon);},
      async removeReport(report){
        if(!await confirmAction("删除报告",`确认从分析资产中删除「${report.title}」？`))return;
        this.reports=this.reports.filter(item=>item.id!==report.id);
        if(this.activeReportId===report.id)this.reportDialog=false;
        notify(`报告「${report.title}」已删除`);
        fetch(`${analysisGatewayBase}/v1/history/report/${encodeURIComponent(report.id)}`,{method:"DELETE"}).catch(()=>{/* 网关未启动忽略 */});
        this.persistHistory();
      },
      findSession(id){return this.sessions.find(item=>item.id===id);},
      openAssets(){this.assetView=true;},
      openReport(report){
        this.activeReportId=report.id;
        this.reportDialog=true;
        // 打开弹窗后自动滚动到正文最底部，方便直接读到报告结尾
        this.$nextTick(()=>{
          const body=document.querySelector(".portal-vue-ai-report-dialog .el-dialog__body");
          if(body)body.scrollTop=body.scrollHeight;
        });
      },
      activeReport(){return this.reports.find(item=>item.id===this.activeReportId);},
      openReportById(reportId){
        const report=this.reports.find(item=>item.id===reportId);
        if(!report){ep.ElMessage.info("该报告不存在或已被删除");return;}
        this.openReport(report);
      },
      reportTitleOf(reportId){
        const report=this.reports.find(item=>item.id===reportId);
        return report?.title?.replace(/ · 报告$/,"")||"分析报告";
      },
      reportMarkdownOf(reportId){
        const report=this.reports.find(item=>item.id===reportId);
        return report?.markdown||"";
      },
      reportMarkdownHtmlOf(reportId){return this.renderMarkdown(this.reportMarkdownOf(reportId));},
      reportMarkdownHtml(report){return this.renderMarkdown(report?.markdown||"");},
      openSessionFromList(id){this.assetView=false;this.scheduleView=false;this.openSession(id);},
      openAssetView(){this.scheduleView=false;this.assetView=true;},
      openScheduleView(){this.assetView=false;this.scheduleView=true;},
      persistSchedules(){
        try{localStorage.setItem(SCHEDULE_STORE_KEY,JSON.stringify(this.schedules));}catch{/* 忽略 */}
      },
      persistSessionFolders(){
        try{localStorage.setItem(GROUP_STORE_KEY,JSON.stringify(this.sessionFolders));}catch{/* 忽略 */}
      },
      groupNameOf(groupId){
        const hit=this.sessionFolders.find(g=>g.id===groupId);
        return hit?hit.name:"未分组";
      },
      toggleGroupCollapse(grp){
        const hit=this.sessionFolders.find(g=>g.id===grp.id);
        if(hit){hit.collapsed=!hit.collapsed;this.persistSessionFolders();}
      },
      toggleSectionCollapse(key){
        this.secCollapse={...this.secCollapse,[key]:!this.secCollapse[key]};
        try{localStorage.setItem("portalAiSecCollapse",JSON.stringify(this.secCollapse));}catch{/* 忽略 */}
      },
      async createSessionGroup(bindToSchedule=false){
        try{
          const {value}=await ep.ElMessageBox.prompt("输入新分组名称（如：每日定时巡检、Q4投放复盘）","新建会话分组",{confirmButtonText:"创建",cancelButtonText:"取消",inputValidator:val=>String(val||"").trim()?"":"请输入分组名称"});
          const name=String(value||"").trim().slice(0,20);
          if(!name)return;
          const created={id:`GRP_${Date.now()}`,name,collapsed:false};
          this.sessionFolders.push(created);
          this.persistSessionFolders();
          if(bindToSchedule===true)this.scheduleForm.groupId=created.id;
          ep.ElMessage.success(`已新建分组「${name}」`);
        }catch{/* 取消 */}
      },
      async renameSessionGroup(grp){
        try{
          const {value}=await ep.ElMessageBox.prompt("输入新的分组名称","重命名分组",{confirmButtonText:"保存",cancelButtonText:"取消",inputValue:grp.name,inputValidator:val=>String(val||"").trim()?"":"不能为空"});
          const name=String(value||"").trim().slice(0,20);
          const hit=this.sessionFolders.find(g=>g.id===grp.id);
          if(hit&&name){hit.name=name;this.persistSessionFolders();}
        }catch{/* 取消 */}
      },
      async removeSessionGroup(grp){
        if(!await confirmAction("删除分组",`确认删除分组「${grp.name}」？组内会话不会被删除，将回到普通会话记录中。`))return;
        this.sessionFolders=this.sessionFolders.filter(g=>g.id!==grp.id);
        this.sessions.forEach(s=>{if(s.groupId===grp.id)s.groupId="";});
        this.persistSessionFolders();
        this.persistHistory(true);
      },
      moveSessionToGroup(session, groupId){
        session.groupId=groupId||"";
        if(groupId){
          const hit=this.sessionFolders.find(g=>g.id===groupId);
          if(hit)hit.collapsed=false;
          ep.ElMessage.success(`已移至分组「${this.groupNameOf(groupId)}」`);
        }else{
          ep.ElMessage.success("已移出分组");
        }
        this.persistHistory(true);
      },
      handleSessionMore(session, cmd){
        if(cmd==="rename") return this.renameSession(session);
        if(cmd==="delete") return this.removeSession(session);
        if(String(cmd||"").startsWith("move:")) return this.moveSessionToGroup(session, String(cmd).slice(5));
      },
      toggleScheduleWeekday(val){
        const list=Array.isArray(this.scheduleForm.weekdays)?[...this.scheduleForm.weekdays]:[];
        const idx=list.indexOf(val);
        if(idx>=0){if(list.length>1)list.splice(idx,1);}else list.push(val);
        this.scheduleForm.weekdays=list;
      },
      formatScheduleDesc(task){
        if(!task)return "";
        if(task.frequency==="每小时")return `每小时 :${String(task.time||"00").replace(/\D/g,"").padStart(2,"0")}`;
        if(task.frequency==="每周"){
          const map={"1":"周一","2":"周二","3":"周三","4":"周四","5":"周五","6":"周六","0":"周日"};
          const days=(task.weekdays&&task.weekdays.length?task.weekdays:["1"]).map(d=>map[d]||d).join("、");
          return `每${days} ${task.time||"09:00"}`;
        }
        if(task.frequency==="每月"){
          const d=Number(task.monthDay)||1;
          return `每月 ${d>=31?"最后一天":`${d}日`} ${task.time||"09:00"}`;
        }
        return `${task.frequency||"每天"} ${task.time||"09:00"}`;
      },
      isPlanStepsOpen(msg){
        return msg._stepsOpen !== false;
      },
      togglePlanSteps(msg){
        msg._stepsOpen = !this.isPlanStepsOpen(msg);
      },
      replayPlanSteps(msg){
        if(!msg?.planSteps?.length || msg._replaying) return;
        msg._stepsOpen = true;
        msg._replaying = true;
        msg._replayKey = (msg._replayKey || 0) + 1;
        msg.planSteps.forEach(st => { st.status = "pending"; });
        const runStep = idx => {
          if(idx >= msg.planSteps.length){
            msg._replaying = false;
            return;
          }
          msg.planSteps[idx].status = "running";
          setTimeout(() => {
            msg.planSteps[idx].status = "done";
            setTimeout(() => runStep(idx + 1), 180);
          }, 680);
        };
        setTimeout(() => runStep(0), 160);
      },
      getScheduleLive(card){
        if(!card)return {};
        return this.schedules.find(item=>item.id===card.id)||card;
      },
      buildCron(freq, time, weekdays, monthDay){
        if(freq==="每小时"){
          const mm=parseInt(String(time||"00").replace(/\D/g,""),10);
          return `${Number.isFinite(mm)?mm:0} * * * *`;
        }
        const [hh="9", mm="0"] = String(time||"09:00").split(":");
        const h = parseInt(hh,10); const m = parseInt(mm,10);
        const hStr = Number.isFinite(h)?h:9; const mStr = Number.isFinite(m)?m:0;
        if(freq==="每个工作日") return `${mStr} ${hStr} * * 1-5`;
        if(freq==="每周") return `${mStr} ${hStr} * * ${(weekdays&&weekdays.length?weekdays:["1"]).join(",")}`;
        if(freq==="每月") return `${mStr} ${hStr} ${Number(monthDay)>=31?"L":(Number(monthDay)||1)} * *`;
        return `${mStr} ${hStr} * * *`;
      },
      openScheduleModal(task=null, preset=null){
        const defaultGroup=this.sessionFolders[0]?.id||"";
        if(task){
          this.scheduleForm={
            ...task,
            weekdays:Array.isArray(task.weekdays)&&task.weekdays.length?[...task.weekdays]:["1"],
            monthDay:task.monthDay||1,
            channel:task.channel==="不推送"?"不推送":"观星台飞书机器人",
            groupId:task.groupId||defaultGroup,
            tables:[...(task.tables||[])]
          };
        }else{
          this.scheduleForm={
            id:"",
            name:preset?.name||"",
            frequency:preset?.frequency||"每天",
            weekdays:["1"],
            monthDay:1,
            time:preset?.time||"09:00",
            channel:preset?.channel==="不推送"?"不推送":"观星台飞书机器人",
            target:preset?.target||`${this.currentUser?.name||"曾祥竞"}（私聊）`,
            groupId:preset?.groupId||defaultGroup,
            businessLine:preset?.businessLine||this.activeBusinessLine||"通用",
            prompt:preset?.prompt||"",
            tables:preset?.tables?[...preset.tables]:[],
            enabled:true,
            sourceSessionId:preset?.sourceSessionId||this.activeId||""
          };
        }
        this.scheduleDialog=true;
      },
      saveScheduleForm(){
        const f=this.scheduleForm;
        const name=String(f.name||"").trim()||"定时分析任务";
        const prompt=String(f.prompt||"").trim();
        if(!prompt){ep.ElMessage.warning("请填写分析指令");return;}
        const cron=this.buildCron(f.frequency,f.time,f.weekdays,f.monthDay);
        const desc=this.formatScheduleDesc(f);
        const nextRun=f.enabled?desc:"已暂停";
        const channel=f.channel==="不推送"?"不推送":"观星台飞书机器人";
        const target=channel==="不推送"?"":(String(f.target||"").trim()||`${this.currentUser?.name||"曾祥竞"}（私聊）`);
        if(f.id){
          const idx=this.schedules.findIndex(item=>item.id===f.id);
          if(idx>=0) this.schedules[idx]={...this.schedules[idx],...f,name,prompt,cron,nextRun,channel,target};
          ep.ElMessage.success("定时任务已更新");
        }else{
          const created={
            ...f,
            id:`SCH${Date.now()}`,
            name,prompt,cron,nextRun,channel,target,
            lastRun:"尚未执行"
          };
          this.schedules.unshift(created);
          ep.ElMessage.success(`已创建定时任务「${name}」，产出将自动归入「${this.groupNameOf(created.groupId)}」`);
        }
        this.persistSchedules();
        this.scheduleDialog=false;
      },
      toggleScheduleEnabled(task, val){
        if(!task)return;
        const live=this.schedules.find(item=>item.id===task.id)||task;
        live.enabled=Boolean(val);
        live.nextRun=live.enabled?this.formatScheduleDesc(live):"已暂停";
        this.persistSchedules();
        ep.ElMessage.success(live.enabled?`已启用「${live.name}」`:`已暂停「${live.name}」`);
      },
      runScheduleNow(task){
        if(!task)return;
        const live=this.schedules.find(item=>item.id===task.id)||task;
        const nowStr=new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false});
        live.lastRun=`今天 ${nowStr} · 试跑成功`;
        const targetGroupId=live.groupId||this.sessionFolders[0]?.id||"";
        const folder=this.sessionFolders.find(g=>g.id===targetGroupId);
        if(folder)folder.collapsed=false;
        const runSession=createAnalysisSession({
          title:`${live.name} (${nowStr})`,
          channel:"工作台对话",
          scenario:"定时分析",
          status:"进行中",
          isScheduled:true,
          groupId:targetGroupId,
          messages:[]
        });
        this.sessions.unshift(runSession);
        this.scheduleView=false;
        this.assetView=false;
        this.activeId=runSession.id;
        this.persistSchedules();
        // 若本地网关可用则真实发起分析；离线原型模式则执行带实时步骤动画的完整分析报告演示
        if(this.models&&this.models.length){
          this.persistHistory(true);
          this.$nextTick(()=>this.sendMessage({question:live.prompt}));
          ep.ElMessage.success(`已触发「${live.name}」真实执行，结果将归入「${this.groupNameOf(targetGroupId)}」`);
          return;
        }
        const pushNote=live.channel==="观星台飞书机器人"?`已同步通过「观星台飞书机器人」推送至 ${live.target||"本人私聊"}`:"本次配置为不推送，结果已归档在左侧分组中";
        const demoMsg={
          role:"assistant",
          requestId:`REQ_RUN_${Date.now()}`,
          lines:[],
          planMeta:{totalDuration:"3.8s",summary:`已完成「${live.name}」定时分析与核验`},
          planSteps:[
            {step:1,title:"加载定时任务指令与授权表范围",status:"pending",duration:"0.5s",detail:`已锁定 ${(live.tables||["广告计划日报表"]).join("、")} 的最新分区数据。`},
            {step:2,title:"拉取周期核心指标并计算环比波动",status:"pending",duration:"1.4s",detail:"汇总总消耗 ¥128.4 万（环比 +14.2%），整体 ROI 2.46，定位异常波动计划 2 条。"},
            {step:3,title:"生成结构化结论并执行推送策略",status:"pending",duration:"1.9s",detail:pushNote}
          ],
          html:[
            `<h3>${live.name} · 执行结果（${nowStr}）</h3>`,
            `<blockquote><strong>核心结论</strong>：周期内总消耗 <strong>¥128.4 万</strong>（环比 <strong>+14.2%</strong>），整体转化 ROI 达 <strong>2.46</strong>；其中巨量渠道 CPA 上涨 <strong>+16.8%</strong>（超过 15% 预警阈值），建议优先复查「网赚-02」放量计划。</blockquote>`,
            `<table class="portal-vue-ai-report-table"><thead><tr><th>业务/渠道维度</th><th class="is-num">消耗(万)</th><th class="is-num">CPA</th><th class="is-num">环比变化</th><th class="is-num">转化 ROI</th></tr></thead><tbody>`,
            `<tr><td>巨量引擎 · 短剧出海</td><td class="is-num">54.20</td><td class="is-num">¥36.8</td><td class="is-num"><span class="ai-num-delta is-down">+16.8%</span></td><td class="is-num">2.84</td></tr>`,
            `<tr><td>广点通 · 国内短剧</td><td class="is-num">41.80</td><td class="is-num">¥29.4</td><td class="is-num"><span class="ai-num-delta is-up">-2.1%</span></td><td class="is-num">2.31</td></tr>`,
            `<tr><td>快手 · 小说拉新</td><td class="is-num">32.40</td><td class="is-num">¥31.2</td><td class="is-num">+3.4%</td><td class="is-num">2.15</td></tr>`,
            `</tbody></table>`,
            `<p style="color:var(--muted);font-size:12.5px">调度归档：已归入左侧「${this.groupNameOf(targetGroupId)}」分组 · ${pushNote}。</p>`
          ].join(""),
          refs:live.tables||[]
        };
        runSession.messages.push({role:"user",lines:[live.prompt]});
        runSession.messages.push(demoMsg);
        runSession.status="已完成";
        this.persistHistory(true);
        this.$nextTick(()=>{
          this.replayPlanSteps(runSession.messages[1]);
          this.enhanceRichViews();
        });
        ep.ElMessage.success(`正在执行「${live.name}」，已自动归入「${this.groupNameOf(targetGroupId)}」`);
      },
      async removeSchedule(task){
        if(!await confirmAction("删除定时任务",`确认删除「${task.name}」？删除后将不再自动执行。`))return;
        this.schedules=this.schedules.filter(item=>item.id!==task.id);
        this.persistSchedules();
        ep.ElMessage.success("已删除定时任务");
      },
      createScheduleFromMessage(msg){
        const msgs=this.activeSession?.messages||[];
        const idx=msgs.indexOf(msg);
        let q="";
        for(let i=idx-1;i>=0;i--){
          if(msgs[i].role==="user"&&msgs[i].lines?.length){q=msgs[i].lines.join(" ");break;}
        }
        const tables=msg.refs?.length?msg.refs:(this.activeSession?.tables||[]);
        this.openScheduleModal(null,{
          name:(this.activeSession?.title||"定时分析").replace(/^【示例】/,"").slice(0,24)+" · 定时监控",
          prompt:q||"按周期自动执行当前分析并推送异常结论",
          tables,
          sourceSessionId:this.activeSession?.id||""
        });
      },
      async shareReport(report){
        report._sharing=true;
        try{
          const gatewayBase=analysisGatewayBase;
          const response=await fetch(`${gatewayBase}/v1/shares`,{
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({
              title:report.title,
              scenario:report.scenario,
              model:report.model||"",
              tablesUsed:report.tables,
              question:(report.messages.find(msg=>msg.role==="user")?.lines||[]).join(" "),
              report:report.markdown||report.messages.filter(msg=>msg.role==="assistant").map(msg=>(msg.lines||[]).join("\n")).filter(Boolean).join("\n\n")||report.summary||"",
              createdBy:this.currentUser?.name||"",
              requestId:[...(report.messages||[])].reverse().find(msg=>msg.requestId)?.requestId||""
            })
          });
          const data=await response.json();
          if(!response.ok)throw new Error(data.error||"生成失败");
          const shareUrl=`${location.origin}${location.pathname}share.html?id=${data.id}`;
          report._shareUrl=shareUrl;
          report._shared=true;
          try{await navigator.clipboard.writeText(shareUrl);}catch(error){/* 无剪贴板权限时用户可从界面手动复制 */}
        }catch(error){
          ep.ElMessage.error(`生成分享链接失败：${error.message}，请确认网关已启动`);
        }
        report._sharing=false;
      },
      async shareChatReport(msg){
        const report=this.reports.find(item=>item.id===msg._reportId);
        if(!report){ep.ElMessage.warning("该报告尚未归档，无法分享");return;}
        msg._sharing=true;
        await this.shareReport(report);
        msg._sharing=false;
        msg._shared=report._shared;
      },
      copyShareUrl(report){
        try{navigator.clipboard.writeText(report._shareUrl);ep.ElMessage.success("分享链接已复制");}catch(error){ep.ElMessage.warning("复制失败，请点击链接手动选择复制");}
      },
      selectShareInput(event){event?.target?.select?.();},
      buildPortalContext(cnNames){
        return cnNames.map(cnName => {
          const asset = state.assets.find(item => item.cnName === cnName);
          if (!asset) return null;
          const dictIds = [...new Set((asset.fields || []).map(field => field.dictId).filter(Boolean))];
          const dictEnums = dictIds.map(dictId => {
            const dict = state.dictionaries.find(item => item.dictId === dictId);
            if (!dict) return null;
            return { name: dict.name, items: enabledDictItems(dict).map(item => item.code + "=" + item.name) };
          }).filter(Boolean);
          const tagTable = state.tables.find(table => table.name === asset.table);
          return {
            cnName: asset.cnName,
            externalName: asset.externalName || "",
            desc: asset.desc || "",
            bizLine: asset.bizLine || "",
            fields: (asset.fields || []).map(field => ({
              name: field.name,
              comment: field.comment || "",
              remark: field.remark || "",
              dict: field.dictId ? (state.dictionaries.find(item => item.dictId === field.dictId)?.name || "") : ""
            })),
            dictEnums,
            tagConfig: tagTable ? { 名称: tagTable.cn || "", 标签字段: tagTable.exportFields || [] } : null,
            dimensionRows: (asset.rows || []).slice(0, 30)
          };
        }).filter(Boolean);
      },
      dictNameById(dictId){ return state.dictionaries.find(item => item.dictId === dictId)?.name || ""; },
      jumpToSource(report){
        const session=report.sourceId?this.findSession(report.sourceId):null;
        if(!session){ep.ElMessage.info("演示数据：来源会话已归档，可在左侧会话记录中查看");return;}
        this.reportDialog=false;
        this.assetView=false;
        this.openSession(session.id);
      },
      toggleStar(report){
        report.starred=!report.starred;
        notify(report.starred?"已收藏":"已取消收藏");
      },
      archiveReport(session,question,reportData,markdownText,liveMsg,meta){
        const report=createAnalysisReport({
          sourceId:session.id,
          title:`${session.title} · 报告`,
          scenario:session.scenario,
          channel:session.channel==="飞书机器人"?"飞书机器人":"工作台对话",
          time:session.time,
          tables:reportData.tablesUsed||[],
          summary:reportData.summary,
          model:meta?.model||"",
          markdown:String(markdownText||""),
          messages:session.messages.filter(msg=>msg.role==="user"||msg.html||msg.lines?.length).map(msg=>({role:msg.role,lines:msg.lines||[],html:msg.html||"",refs:msg.refs}))
        });
        this.reports.unshift(report);
        if(liveMsg)liveMsg.reportId=report.id;
        this.persistHistory();
      },
      onEnter(event){
        /* @ 下拉打开时回车 = 选中当前这张表，不发送 */
        if(this.mentionOpen&&this.mentionTables.length){event.preventDefault();this.insertMention(this.mentionTables[this.mentionIndex]||this.mentionTables[0]);return;}
        if(this.slashOpen&&this.slashMatches.length){event.preventDefault();this.applySlash(this.slashMatches[this.slashIndex]||this.slashMatches[0]);return;}
        if(event.shiftKey)return;
        event.preventDefault();
        this.sendMessage();
      },
      /* @ / 下拉里：上下键移动、Esc 关闭 */
      onComposerKey(event){
        if(this.mentionOpen){
          if(event.key==="ArrowDown"||event.key==="ArrowUp"){
            event.preventDefault();
            this.mentionIndex=aiChatHelpers.moveIndex(this.mentionIndex,event.key==="ArrowDown"?1:-1,this.mentionTables.length);
            this.$nextTick(()=>document.querySelector(".ai-mention-item.active")?.scrollIntoView({block:"nearest"}));
          }else if(event.key==="Escape"){this.mentionOpen=false;}
          return;
        }
        if(this.slashOpen){
          if(event.key==="ArrowDown"||event.key==="ArrowUp"){
            event.preventDefault();
            this.slashIndex=aiChatHelpers.moveIndex(this.slashIndex,event.key==="ArrowDown"?1:-1,this.slashMatches.length);
          }else if(event.key==="Escape"){this.slashOpen=false;}
        }
      },
      onInput(value){
        const raw=String(value||"");
        const slashMatch=raw.match(/^\/([^\s]*)$/);
        if(slashMatch){this.slashOpen=true;this.slashKeyword=slashMatch[1];this.slashIndex=0;this.mentionOpen=false;return;}
        this.slashOpen=false;
        const match=raw.match(/@([^@\s]*)$/);
        if(match){this.mentionOpen=true;this.mentionKeyword=match[1];this.mentionIndex=0;}
        else this.mentionOpen=false;
      },
      insertMention(table){
        this.input=String(this.input||"").replace(/@([^@\s]*)$/,`@${table} `);
        this.mentionOpen=false;
        this.mentionKeyword="";
      },
      tablesForBusinessLine(line){return this.tableGroups.find(group=>group.name===line)?.tables||[];},
      /** 会话时间：几分钟前 / 几小时前 / 几天前，更早显示 11月10日（跨年带年份） */
      relativeTime(value){
        const m=String(value||"").match(/(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})[ T]+(\d{1,2}):(\d{2})/);
        if(!m)return String(value||"");
        const now=new Date();
        const year=m[1]?Number(m[1]):now.getFullYear();
        const date=new Date(year,Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]));
        const diff=now-date;
        if(diff<60000)return "刚刚";
        if(diff<3600000)return `${Math.floor(diff/60000)}分钟前`;
        if(diff<86400000)return `${Math.floor(diff/3600000)}小时前`;
        if(diff<7*86400000)return `${Math.floor(diff/86400000)}天前`;
        return `${year!==now.getFullYear()?year+"年":""}${date.getMonth()+1}月${date.getDate()}日`;
      },
      shortTime(value){
        const m=String(value||"").match(/(\d{1,2})[-/](\d{1,2})\s+(\d{1,2}):(\d{2})/);
        return m?`${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")} ${m[3].padStart(2,"0")}:${m[4]}`:String(value||"").slice(5,16);
      },
      isEmptyMsg(msg){
        return !(msg.ask||msg.reportId||msg.streaming||msg.html||(msg.lines||[]).some(line=>String(line).trim()));
      },
      /** 对话内的「AI 提问」卡片：单选 / 多选 / 自定义输入，提交后让 AI 带着答案继续回复 */
      buildAsk(cfg,resume){
        const questions=(cfg.questions||[]).map((q,index)=>({
          key:q.key||`q${index+1}`,label:q.label||"",question:String(q.question||""),hint:q.hint||"",
          multiple:!!q.multiple,allowCustom:q.allowCustom!==false,
          options:(q.options||[]).map(opt=>typeof opt==="string"?{label:opt,desc:(q.descriptions&&q.descriptions[opt])||""}:{label:String(opt.label||""),desc:String(opt.desc||"")}).filter(opt=>opt.label)
        }));
        const draft={};
        questions.forEach(q=>{draft[q.key]={picked:[],custom:""};});
        return {title:cfg.title||"",intro:cfg.intro||"",questions,draft,status:"pending",result:[],resume:resume||{}};
      },
      /** 从模型输出里取出 ```ask {json} ``` 提问块；返回去掉提问块后的正文 */
      extractAsk(text){
        const match=String(text).match(/```ask\s*([\s\S]*?)```/);
        if(!match)return null;
        let cfg;
        try{cfg=JSON.parse(match[1].trim());}catch(error){return null;}
        const questions=(Array.isArray(cfg.questions)?cfg.questions:[]).filter(q=>q&&q.question&&Array.isArray(q.options)&&q.options.length).slice(0,4)
          .map(q=>({...q,options:q.options.slice(0,8)}));
        if(!questions.length)return null;
        return {text:String(text).replace(match[0],"").trim(),cfg:{title:cfg.title,intro:cfg.intro,questions}};
      },
      /** 流式渲染时先把还没收完的提问块藏起来，避免闪出一段 JSON */
      stripAsk(text){return String(text).replace(/```ask[\s\S]*$/,"").replace(/`{1,3}(a|as)?$/,"");},
      askStatusText(ask){return ask.status==="pending"?"请选择或输入":ask.status==="skipped"?"已跳过":"已回答";},
      askPicked(ask,q){return ask.draft?.[q.key]?.picked||[];},
      askAnswerOf(ask,q){
        const draft=ask.draft?.[q.key];
        if(!draft)return [];
        const custom=String(draft.custom||"").trim();
        return custom?[...draft.picked,custom]:[...draft.picked];
      },
      askAnsweredCount(ask){return ask.questions.filter(q=>this.askAnswerOf(ask,q).length).length;},
      toggleAsk(ask,q,opt){
        const draft=ask.draft[q.key];
        const has=draft.picked.includes(opt.label);
        if(q.multiple)draft.picked=has?draft.picked.filter(item=>item!==opt.label):[...draft.picked,opt.label];
        else{draft.picked=has?[]:[opt.label];draft.custom="";}
      },
      onAskCustom(ask,q){
        /* 单选题里输入自定义内容，等价于换成「其他」，取消已选项 */
        if(!q.multiple&&String(ask.draft[q.key].custom||"").trim())ask.draft[q.key].picked=[];
      },
      submitAsk(msg,skip=false){
        const ask=msg.ask;
        if(!ask||ask.status!=="pending"||this.thinking)return;
        const result=skip?[]:ask.questions
          .map(q=>({key:q.key,label:q.label||q.question,question:q.question,answer:this.askAnswerOf(ask,q)}))
          .filter(item=>item.answer.length);
        ask.result=result;
        ask.status=skip?"skipped":"answered";
        const answers={};
        result.forEach(item=>{answers[item.key]=item.answer.join("、");});
        this.persistHistory();
        this.sendMessage({question:ask.resume?.question||"",clarifyAnswers:answers,askResult:result,resumed:true,skipped:skip});
      },
      async sendMessage({question:questionOverride="",clarifyAnswers=null,askResult=[],resumed=false,skipped=false,reportOutput=null,forcedSkillId=""}={}){
        const question=(questionOverride||this.input).trim();
        if(!question||this.thinking)return;
        /* 图片：新问题用输入框里的图并清空；澄清后续答沿用上一次的原图 */
        const images=resumed?this.lastImages:this.attachments.map(item=>item.dataUrl);
        const thumbs=resumed?[]:this.attachments.map(item=>item.thumb);
        if(!resumed){this.lastImages=images;this.attachments=[];}
        const explicitlyReferenced=this.myTables.some(table=>question.includes(`@${table}`))||!!this.activeBusinessLine;
        /* clarifyAnswers 为 null 表示用户刚发出问题：先走澄清面板；{} 表示用户选择跳过 */
        // 追问（本会话已经有回答）和「整理成报告」不再重复问业务线：上下文已经有了
        const hasPriorAnswer=(this.activeSession?.messages||[]).some(msg=>msg.role==="assistant"&&(msg.html||msg.reportId));
        if(this.activeSkill?.clarification?.enabled&&!explicitlyReferenced&&clarifyAnswers===null&&!reportOutput&&!forcedSkillId&&!hasPriorAnswer&&this.clarifyQuestions.length){
          let first=this.activeSession;
          if(!first.id||first.suggested){
            first=createAnalysisSession({title:question.slice(0,18)||"新的分析",scenario:this.scenarioName});
            this.sessions.unshift(first);
            this.activeId=first.id;
          }
          first.messages.push({role:"user",lines:[question]});
          first.title=first.title==="新的分析"?question.slice(0,18):first.title;
          first.messages.push({role:"assistant",lines:[],ask:this.buildAsk({title:"先确认一下，我再开始分析",intro:"你的问题没有指定数据表，我需要先确定范围，避免在无关的表里检索。",questions:this.clarifyQuestions},{question})});
          this.input="";
          this.persistHistory();
          return this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
        }
        const answers=clarifyAnswers||{};
        const rawLine=answers.businessLine||this.activeBusinessLine||"";
        // 有可选业务线时只认可选的（失效的名字当作没选）；知识库里的业务线由服务端决定候选表，没有可选业务线时沿用旧的前端按分组筛选
        const knownLine=this.lineChoices.length>0&&this.lineChoices.includes(rawLine);
        const businessLine=this.lineChoices.length?(knownLine?rawLine:""):rawLine;
        const confirmations=this.clarifyQuestions.filter(item=>answers[item.key])
          .map(item=>(item.label||item.question)+"："+answers[item.key]);
        const assetCandidates=businessLine&&!knownLine?this.tablesForBusinessLine(businessLine):[];
        let session=this.activeSession;
        if(!session.id||session.suggested){
          session=createAnalysisSession({title:question.slice(0,18)||"新的分析",scenario:this.scenarioName});
          this.sessions.unshift(session);
          // 取回响应式代理：上面的本地变量是原始对象，之后对它的写入（流式文本、完成状态、反馈按钮）不会触发界面更新
          session=this.sessions[0];
          this.activeId=session.id;
        }
        const mentionedTables=[...new Set(this.myTables.filter(table=>question.includes(`@${table}`)))];
        const evidenceTables=assetCandidates.length?assetCandidates:mentionedTables;
        const askConfirms=askResult.map(item=>`${item.label}：${item.answer.join("、")}`);
        /* 提问卡片提交后：回显「补充信息」，并把答案拼进发给模型的问题里，让它继续而不是重复提问 */
        const apiQuestion=resumed?(askResult.length
          ?`${question}\n\n用户补充信息（针对你刚才的提问）：\n${askResult.map(item=>`- ${item.question}：${item.answer.join("、")}`).join("\n")}\n请基于以上补充信息直接给出分析，不要再次提问。`
          :`${question}\n\n（用户选择跳过补充，请基于现有信息尽力分析，并在结论中说明你的假设，不要再次提问。）`):question;
        session.messages.push({role:"user",images:thumbs.length?thumbs:undefined,lines:[resumed?(skipped?"跳过补充，直接分析":"已补充信息，请继续分析"):question],confirms:(resumed?askConfirms:confirmations).length?(resumed?askConfirms:confirmations):undefined,refs:evidenceTables.length?evidenceTables:undefined,businessLine:businessLine||undefined});
        if(!resumed)session.title=session.title==="新的分析"?question.slice(0,18):session.title;
        this.input="";
        this.mentionOpen=false;
        this.thinking=true;
        this.etaBegin();
        this.persistHistory();
        const gatewayAvailable=this.models.length>0;
        if(!gatewayAvailable){
          await new Promise(resolve=>setTimeout(resolve,700));
          this.thinking=false;
          this.etaEnd(false);
          if(!resumed&&!mentionedTables.length&&this.myTables.length){
            /* 演示：网关未启动时模拟「AI 信息不足 → 提问 → 用户选择后继续」 */
            session.messages.push({role:"assistant",lines:[],ask:this.buildAsk({
              title:"这个问题我还缺几个信息",
              intro:"为了给出准确的结论，请帮我确认下面几点（可多选，也可以自己写）。",
              questions:[
                {key:"metric",label:"关注指标",question:"你主要关注哪个指标？",hint:"选一个主指标，其余作为辅助参考",options:[{label:"消耗",desc:"cost，广告花费"},{label:"CPA",desc:"cost / activate_cnt"},{label:"ROI",desc:"收入 / 消耗"},{label:"注册转化率",desc:"register_cnt / activate_cnt"}]},
                {key:"period",label:"时间范围",question:"分析哪个时间范围？",options:["近 7 天","近 30 天","本月至今","自定义（请在下方输入）"]},
                {key:"dimension",label:"拆解维度",question:"希望按哪些维度拆解？",multiple:true,options:["媒体","账户","计划","产品","日期"]}
              ]
            },{question})});
            session.status="进行中";
            this.persistHistory();
            return this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
          }
          session.status="已完成";
          session.time=new Date().toLocaleString("zh-CN",{hour12:false}).replaceAll("/","-");
          const usedTables=(evidenceTables.length?evidenceTables:this.myTables).slice(0,3);
          const isScheduleIntent=/定时|每天|每周|每小时|定期|推送到|自动发送|\/定时/.test(question);
          if(isScheduleIntent){
            const freqMatch=question.match(/每小时|每个工作日|每周一|每周五|每周|每天/);
            const timeMatch=question.match(/(\d{1,2}[:：]\d{2})|(\d{1,2})\s*点/);
            const freq=freqMatch?freqMatch[0]==="每周"?"每周一":freqMatch[0]:"每天";
            const time=timeMatch?(timeMatch[1]?timeMatch[1].replace("：",":"):`${String(timeMatch[2]).padStart(2,"0")}:00`):"09:00";
            const groupMatch=question.match(/[「“"]([^」”"]{2,18})[」”"]/);
            const target=groupMatch?groupMatch[1]:"增长投放核心群";
            const taskObj={
              id:`SCH${Date.now()}`,
              name:question.replace(/^(帮我|请)?(建|创建|设|设置)一个?定时(分析)?任务[：:，,]?\s*/,"").slice(0,22)||"每日指标定时监控",
              frequency:freq,time,cron:this.buildCron(freq,time),
              channel:"飞书群",target,businessLine:businessLine||"通用",
              prompt:question,tables:usedTables,enabled:true,
              lastRun:"尚未执行",nextRun:`${freq} ${time}`,sourceSessionId:session.id
            };
            this.schedules.unshift(taskObj);
            this.persistSchedules();
            session.messages.push({
              role:"assistant",requestId:`REQ${Date.now()}`,
              lines:[`已为你创建定时分析任务并同步至左侧「定时任务」列表，将在 ${freq} ${time} 自动执行并推送至「${target}」：`],
              planMeta:{totalDuration:"1.9s",summary:"已拆解定时规则并完成调度注册"},
              planSteps:[
                {step:1,title:"解析定时周期与推送渠道",tag:"意图解析",status:"done",duration:"0.4s",detail:`识别频率：${freq} ${time}（Cron: ${taskObj.cron}），目标：飞书群「${target}」。`},
                {step:2,title:"核验关联数据表权限",tag:"口径确认",status:"done",duration:"0.7s",tables:usedTables,detail:`已确认当前账号具备 ${usedTables.length||1} 张关联表查询权限。`},
                {step:3,title:"写入定时调度并生成确认卡",tag:"任务创建",status:"done",duration:"0.8s",detail:"任务已启用，可在下方卡片随时修改、暂停或立即试跑。"}
              ],
              scheduleCard:taskObj,
              refs:usedTables,
              suggestions:["把推送时间改成工作日 09:30","立即试跑一次看推送效果","查看全部定时任务"]
            });
            return this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
          }
          const lines=this.myTables.length
            ?["本地分析网关未启动（scripts/analysis-gateway.cjs），当前为原型演示回复。","启动方式：RELAY_API_KEY=<中转站Key> node scripts/analysis-gateway.cjs，刷新后即可获得真实分析报告。"]
            :["当前权限组未配置数据表权限，无法发起分析，请联系管理员在「权限组 → 数据表权限」中授权。"];
          const isComplexIntent=/归因|拆解|排查|原因|对比|为什么|分析/.test(question);
          session.messages.push({
            role:"assistant",requestId:`REQ${Date.now()}`,
            lines:[...(askConfirms.length?[`已收到你的补充：${askConfirms.join("；")}。`]:[]),...(businessLine?[assetCandidates.length?`已按「${businessLine}」业务线筛选 ${assetCandidates.length} 张可检索数据表。`:`已按「${businessLine}」业务线限定分析范围。`]:[]),...lines],
            ...(isComplexIntent?{
              planMeta:{totalDuration:"4.6s",summary:"已拆解 4 个分析步骤（原型演示）"},
              planSteps:[
                {step:1,title:"明确指标口径与分析范围",tag:"口径确认",status:"done",duration:"0.6s",tables:usedTables.slice(0,1),detail:askConfirms.length?`已锁定条件：${askConfirms.join("；")}`:"已匹配核心指标与默认近 7 天时间窗口。"},
                {step:2,title:"拉取分维度聚合趋势",tag:"查表取数",status:"done",duration:"1.4s",tables:usedTables,detail:`检索 ${usedTables.length||1} 张授权表，提取环比基线与波动区间。`},
                {step:3,title:"多维下钻定位核心异动因子",tag:"多维归因",status:"done",duration:"1.6s",detail:"计算各维度对总体波动的贡献度并排序。"},
                {step:4,title:"整理结论与可执行建议",tag:"报告生成",status:"done",duration:"1.0s",detail:"生成结构化结论（接入本地网关后将自动填入真实 StarRocks 查数结果）。"}
              ]
            }:{}),
            refs:usedTables
          });
          return this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
        }
        try{
          const controller=typeof AbortController==="function"?new AbortController():null;
          this.abortCtrl=controller;
          const response=await fetch(`${analysisGatewayBase}/v1/analyze`,{
            method:"POST",
            headers:{"Content-Type":"application/json"},
            signal:controller?.signal,
            body:JSON.stringify({user:this.currentUser?.name||"曾祥竞",question:apiQuestion,scenario:forcedSkillId?(this.skillScenarios.find(item=>item.id===forcedSkillId)?.key||this.scenario):this.scenario,skillId:forcedSkillId||this.activeSkill?.id||"",tables:mentionedTables,assetCandidates,businessLine,model:this.model,reasoningEffort:this.reasoning,maxTokens:this.maxTokens,stream:true,images:images.length?images:undefined,...(reportOutput||{}),conversation:this.buildConversation(session,businessLine),sessionId:session.id,sessionTitle:session.title,portalContext:this.buildPortalContext(evidenceTables)})
          });
          const contentType=response.headers.get("content-type")||"";
          if(!response.ok||(contentType.includes("application/json")&&!contentType.includes("event-stream"))){
            const data=await response.json().catch(()=>({}));
            session.status="已完成";
            session.time=new Date().toLocaleString("zh-CN",{hour12:false}).replaceAll("/","-");
            session.messages.push({role:"assistant",lines:[`分析失败：${data.error||"未知错误"}`]});
            this.persistHistory();
          }else{
            const live={role:"assistant",lines:[""],streaming:true,liveSteps:[]};
            session.messages.push(live);
            const liveMsg=session.messages[session.messages.length-1];
            const reader=response.body.getReader();
            const decoder=new TextDecoder();
            let buffer="",full="",meta=null,errorMsg="",reasoningText="",aborted=false;
            const toolLog=[];
            const idleTimeoutMs=45000, textIdleMs=60000;
            let lastDataAt=Date.now(), lastTextAt=Date.now();
            const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            while(true){
              const elapsedData=Date.now()-lastDataAt;
              if(elapsedData>idleTimeoutMs){errorMsg="连接空闲超时（45s 无数据），模型响应中断，请重试";break;}
              if((full||reasoningText)&&Date.now()-lastTextAt>textIdleMs){errorMsg="模型输出停滞（60s 无新内容），请重试";break;}
              let chunk;
              try{
                chunk=await Promise.race([
                  reader.read(),
                  wait(Math.min(idleTimeoutMs-elapsedData, textIdleMs))
                ]);
              }catch(err){if(err?.name==="AbortError"||controller?.signal?.aborted){aborted=true;break;}errorMsg="模型响应中断，请重试";break;}
              if(!chunk)continue;
              const {done,value}=chunk;
              if(done)break;
              lastDataAt=Date.now();
              buffer+=decoder.decode(value,{stream:true});
              const parts=buffer.split("\n\n");
              buffer=parts.pop();
              for(const part of parts){
                const line=part.trim();
                if(!line.startsWith("data:")||line==="# hb")continue;
                let evt;try{evt=JSON.parse(line.slice(5).trim());}catch(err){continue;}
                if(evt.delta){
                  this.thinking=false;
                  if(liveMsg.reasoning&&liveMsg.thinkOpen!==false&&!full)liveMsg.thinkOpen=false;
                  lastTextAt=Date.now();
                  full+=evt.delta;
                  // 流式中按 markdown 渲染，换行/列表/标题即时生效，避免整段文本挤在一起
                  liveMsg.html=this.renderMarkdown(this.stripAsk(full));
                  liveMsg.lines=[];
                  if(Date.now()-this.historyLastAt>5000){this.historyLastAt=Date.now();this.persistHistory();}
                  this.$nextTick(()=>{const box=this.$refs.chatBox;if(box)box.scrollTop=box.scrollHeight;});
                }
                if(evt.reasoning){
                  this.thinking=false;
                  lastTextAt=Date.now();
                  reasoningText+=evt.reasoning;
                  liveMsg.reasoning=reasoningText;
                  if(liveMsg.thinkOpen===undefined)liveMsg.thinkOpen=true;
                  if(!full)liveMsg.lines=[];
                  this.$nextTick(()=>document.querySelectorAll(".portal-vue-ai-think-body.is-live").forEach(el=>{el.scrollTop=el.scrollHeight;}));
                  if(Date.now()-this.historyLastAt>5000){this.historyLastAt=Date.now();this.persistHistory();}
                  this.$nextTick(()=>{const box=this.$refs.chatBox;if(box)box.scrollTop=box.scrollHeight;});
                }
                if(evt.started){
                  liveMsg.resolved=Array.isArray(evt.resolved)?evt.resolved:[];
                  liveMsg.skillId=evt.routedSkill?.id||this.activeSkill?.id||"";
                  liveMsg.plan=evt.plan||null;
                  liveMsg.contextReset=evt.contextReset||undefined;
                  if(evt.routedSkill?.name)liveMsg.liveSteps.push({icon:"layers",title:`已路由至「${evt.routedSkill.name}」`,desc:evt.output==="report"?"报告模式":"",status:""});
                }
                if(evt.status){
                  lastTextAt=Date.now();
                  if(!full&&!reasoningText)liveMsg.lines=[evt.status];
                }
                if(evt.tool){
                  lastTextAt=Date.now();
                  toolLog.push(evt.tool);
                  liveMsg.liveSteps.push({icon:"database",title:`调用 ${evt.tool.name}${evt.tool.table?` · ${evt.tool.table}`:""}`,desc:evt.tool.ok?"已返回":"异常",status:evt.tool.ok?"":"error"});
                  if(!full)liveMsg.lines=[`工具取数：${toolLog.map(call=>call.name+(call.table?`（${call.table}）`:"")+(call.ok?"":" ✗")).join("、")}`];
                }
                if(evt.done)meta=evt.meta||{};
                if(evt.error)errorMsg=evt.error;
              }
            }
            this.abortCtrl=null;
            this.thinking=false;
            this.etaEnd(!errorMsg&&!aborted);
            liveMsg.streaming=false;
            liveMsg.liveSteps=undefined;
            if(liveMsg.reasoning)liveMsg.thinkOpen=false;
            const askFound=aborted?null:this.extractAsk(full);
            if(askFound)full=askFound.text;
            session.status=askFound?"进行中":"已完成";
            session.time=new Date().toLocaleString("zh-CN",{hour12:false}).replaceAll("/","-");
            if(aborted&&!full){
              session.messages.splice(session.messages.indexOf(liveMsg),1,{role:"assistant",lines:["已停止本次分析。"]});
            }else if(errorMsg&&!full){
              session.messages.splice(session.messages.indexOf(liveMsg),1,{role:"assistant",lines:[`分析失败：${errorMsg}`]});
            }else{
              // 上下总结：取自报告首两行（lead）与末尾要点（trail），报告本体只以超链形式置于中间
              const allLines=String(full).split(/\r?\n/).map(line=>line.replace(/[#*`|>]/g,"").trim()).filter(Boolean);
              const lead=allLines.slice(0,2).join("；").slice(0,120);
              const trail=(allLines.slice(2).map(line=>line.replace(/^[-•\d、.\s]+/,"").trim()).filter(line=>line.length>6&&!line.startsWith("证据限制")&&!line.includes("证据限制")).pop()||"分析详情、指标口径与上下游血缘见报告全文。").slice(0,80);
              // 只有用户明确要报告（服务端判定 output=report）才归档成报告卡片；其余回答不论长短都直接显示在对话里
              const isReport=!errorMsg&&!askFound&&meta?.output==="report"&&full.trim().length>=40&&!aborted;
              liveMsg.meta=this.buildMetaLine(meta||{})+(aborted?" · 已手动停止":"")+(errorMsg?` · ⚠️ ${errorMsg}`:"");
              liveMsg.requestId=meta?.requestId||"";
              liveMsg.numericCheck=meta?.numericCheck||null;
              liveMsg.rawMarkdown=full;
              if(liveMsg.requestId)this.loadReportTemplates();
              liveMsg.suggestions=(meta?.suggestions||[]).map(item=>item.text).filter(Boolean).slice(0,3);
              if(meta?.resolvedTerms)liveMsg.resolved=meta.resolvedTerms;
              if(meta?.pack)liveMsg.skillId=meta.pack;
              if(meta?.plan)liveMsg.plan=meta.plan;
              liveMsg.terms=(liveMsg.resolved||[]).map(item=>item.term).slice(0,6);
              if(isReport){
                // 真正的分析报告：消息上下总结 + 中间报告超链，归档到分析资产
                liveMsg.html="";
                liveMsg.lines=[];
                liveMsg.leadMsg=lead;
                liveMsg.trailMsg=trail;
                this.archiveReport(session,question,{tablesUsed:meta?.tablesUsed||[],summary:lead},full,liveMsg,meta);
              }else{
                // 非报告的回答（过短/中断/普通问答）：不归档，直接在聊天区展示内容
                liveMsg.html=this.renderMarkdown(full);
                liveMsg.lines=[];
              }
            }
            if(askFound){
              /* 模型信息不足、主动提问：正文（若有）保留，提问卡片接在后面，等用户选完再继续 */
              if(!full.trim()){const at=session.messages.indexOf(liveMsg);if(at>=0)session.messages.splice(at,1);}
              session.messages.push({role:"assistant",lines:[],ask:this.buildAsk(askFound.cfg,{question})});
              this.persistHistory();
            }
            this.persistHistory(true);
            this.$nextTick(()=>this.enhanceRichViews());
          }
        }catch(error){
          this.abortCtrl=null;
          this.thinking=false;
          this.etaEnd(false);
          session.status="已完成";
          if(error?.name==="AbortError"){
            session.messages.push({role:"assistant",lines:["已停止本次分析。"]});
          }else{
            session.messages.push({role:"assistant",lines:[`分析请求失败：${error.message}。请确认本地网关已启动（node scripts/analysis-gateway.cjs）。`]});
          }
          this.persistHistory();
        }
        this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
        this.$nextTick(()=>{this.$refs.chatBox?.scrollTo({top:this.$refs.chatBox.scrollHeight,behavior:"smooth"});});
      },
      /** 回答的纯文本（去掉 HTML 标签），随评价一起交给后端，反馈页才能看到「答了什么」 */
      answerTextOf(msg){
        const plain=value=>String(value||"").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
        return plain((msg.lines||[]).join("\n")+" "+(msg.html||"")).slice(0,3000);
      },
      /* 好评直接提交；点踩打开反馈弹窗（评语、截图、自动上下文） */
      rateMessage(msg,rating){
        if(!msg.requestId)return;
        if(rating==="down"){this.openFeedback(msg);return;}
        return this.postFeedback(msg,rating);
      },
      /* 追问要带上前几轮：最近 3 轮的问题、回答摘要，以及上一轮用的技能和已确定的口径词（服务端据此沿用，不信任这里的过滤条件） */
      buildConversation(session,businessLine=""){
        const messages=(session.messages||[]).slice(0,-1);
        const plain=value=>String(value||"").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
        const turns=[];
        let pending=null;
        messages.forEach(msg=>{
          if(msg.role==="user"){
            const text=(msg.lines||[]).join(" ").trim();
            if(!text||/^(已补充信息|跳过补充)/.test(text))return;
            pending={question:text,answer:"",skillId:"",terms:[],requestId:"",tables:[...(msg.refs||[])],line:msg.businessLine||""};
            turns.push(pending);
          }else if(pending&&!msg.ask){
            const answer=msg.reportId?[msg.leadMsg,msg.trailMsg].filter(Boolean).join(" "):(msg.html?plain(msg.html):(msg.lines||[]).join(" "));
            if(answer&&!pending.answer){pending.answer=answer;pending.skillId=msg.skillId||"";pending.terms=msg.terms||[];pending.requestId=msg.requestId||"";}
          }
        });
        // 换业务线等于换范围：只保留当前业务线连续的最近几轮，更早的不再作为上文
        const answered=turns.filter(turn=>turn.answer);
        let start=answered.length;
        while(start>0&&answered[start-1].line===(businessLine||""))start--;
        return answered.slice(start).map(({line,...turn})=>turn).slice(-3);
      },
      /* 推荐问题只显示在最后一条回答下面，点一下就是一次提问 */
      showSuggestions(msg){
        const list=this.activeSession?.messages||[];
        return !this.thinking&&!msg.streaming&&Array.isArray(msg.suggestions)&&msg.suggestions.length>0&&list[list.length-1]===msg;
      },
      pickLine(value){this.activeBusinessLine=value==="通用"?"":value;},
      askFollowUp(text){
        if(this.thinking)return;
        this.sendMessage({question:text});
      },
      planReasonText(plan){
        if(plan.source==="sticky")return "沿用上一轮的技能";
        if(plan.source==="fallback")return "没有判断出特定业务，用了通用方式";
        return plan.reason||"";
      },
      /* 「换一个」：用另一个技能重新回答，或在回答与报告之间切换；沿用同一个问题，对话里保留之前的回答 */
      changePlan(msg,command){
        if(this.thinking)return;
        const messages=this.activeSession?.messages||[];
        const index=messages.indexOf(msg);
        const userMsg=messages.slice(0,Math.max(index,0)).reverse().find(item=>item.role==="user");
        const question=(userMsg?.lines||[]).join(" ").trim();
        if(!question)return;
        const [kind,value]=String(command).split(":");
        if(kind==="skill")this.sendMessage({question,forcedSkillId:value,reportOutput:msg.plan?.output==="report"?{output:"report",template:msg.plan.template||""}:{output:"answer"}});
        else if(kind==="output")this.sendMessage({question,forcedSkillId:msg.plan?.skillId||"",reportOutput:value==="report"?{output:"report",template:msg.plan?.template||""}:{output:"answer"}});
      },
      /* 「整理成报告」：报告是按需调用的输出 Skill，基于对话里已经取到的事实写，不重新取数 */
      requestReport(msg,templateId){
        if(this.thinking||!msg.requestId)return;
        const template=this.reportTemplates.find(item=>item.id===templateId);
        this.sendMessage({question:`把上面的分析整理成${template?.name||"报告"}`,reportOutput:{output:"report",template:templateId}});
      },
      async loadReportTemplates(){
        if(this.reportTemplates.length)return;
        try{
          const response=await fetch(`${analysisGatewayBase}/v1/report/templates`);
          if(response.ok)this.reportTemplates=await response.json();
        }catch(error){/* 取不到模板时按钮的下拉为空，不影响对话 */}
      },
      /** 把「A · B · 耗时 55s」这种一行文字拆成带标签的条目，展示成整齐的小卡片（历史会话里存的也是这一行文字，所以在显示时拆） */
      metaItems(line){
        const levelText={low:"快速",medium:"标准",high:"深度",default:"默认"};
        const parts=String(line||"").split(" · ").map(part=>part.trim()).filter(Boolean);
        const items=[];
        parts.forEach((part,index)=>{
          let m;
          if(part.startsWith("⚠️"))return items.push({k:"提醒",v:part.replace(/^⚠️\s*/,""),warn:true});
          if((m=part.match(/^推理\s+(\S+)$/)))return items.push({k:"思考强度",v:levelText[m[1]]||m[1]});
          if(/^上下文\s/.test(part))return;
          if((m=part.match(/^引用表\s+(.+)$/)))return items.push({k:"引用表",list:m[1].split("、").filter(name=>name&&name!=="无"&&name!=="—")});
          if((m=part.match(/^耗时\s+(.+)$/)))return items.push({k:"耗时",v:m[1]});
          if((m=part.match(/^tokens\s+(.+)$/i)))return items.push({k:"token",v:m[1]});
          if((m=part.match(/^无权限表\s+(.+)$/)))return items.push({k:"无权限表",v:m[1],warn:true});
          if((m=part.match(/^未使用工具取数（(.*)）$/)))return items.push({k:"工具取数",v:"未使用（"+m[1]+"）"});
          if((m=part.match(/^工具取数\s+(.+)$/)))return items.push({k:"工具取数",v:m[1]});
          if(index===0)return items.push({k:"Skill",v:part});
          if(index===1)return items.push({k:"模型",v:part});
          items.push({k:"说明",v:part});
        });
        return items.filter(item=>item.list?item.list.length:item.v);
      },
      buildMetaLine(meta){
        let line=`${meta.scenario||""} · ${meta.model||""} · 推理 ${meta.reasoningEffort||"default"}${meta.maxTokens?` · 上下文 ${meta.maxTokens>=1024?Math.round(meta.maxTokens/1024)+"K":meta.maxTokens}`:""} · 引用表 ${(meta.tablesUsed||[]).join("、")||"—"} · 耗时 ${((meta.latencyMs||0)/1000).toFixed(1)}s${meta.usage?` · tokens ${meta.usage.total_tokens}`:""}`;
        if(meta.toolCalls?.length){const okCount=meta.toolCalls.filter(call=>call.ok).length;line+=` · 工具取数 ${meta.toolCalls.length} 次（成功 ${okCount}）：${meta.toolCalls.map(call=>call.tool+(call.table?`(${call.table})`:"")+(call.ok?"":" ✗")).join("、")}`;}
        else if(meta.toolMode&&meta.toolMode.startsWith("fallback:"))line+=` · 未使用工具取数（${meta.toolMode.slice("fallback:".length)}）`;
        if(meta.output==="report")line+=meta.basedOn?.length?` · 基于对话里 ${meta.basedOn.length} 次已核实的取数`:" · 报告";
        if(meta.warning)line+=` · ⚠️ `;
        if(meta.numericCheck?.ungrounded?.length)line+=` · ⚠️ ${meta.numericCheck.ungrounded.length} 个数字未在证据中找到，请核对（${meta.numericCheck.ungrounded.join("、")}）`;
        if(meta.deniedTables?.length)line+=` · 无权限表 ${meta.deniedTables.join("、")}`;
        return line;
      },
      renderMarkdown(markdown){
        const escape=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
        const lines=String(markdown).split(/\r?\n/);
        let html="",inCode=false,inTable=false,inList=false,inMermaid=false,inChart=false,mermaidLines=[],chartLines=[];
        const inline=value=>escape(value)
          .replace(/`([^`]+)`/g,"<code>$1</code>")
          .replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
        const closeList=()=>{if(inList){html+="</ul>";inList=false;}};
        const closeTable=()=>{if(inTable){html+="</tbody></table>";inTable=false;}};
        lines.forEach((raw,lineIndex)=>{
          const line=raw.trimEnd();
          if(/^```/.test(line)){
            closeList();closeTable();
            if(inCode){
              if(inMermaid){html+=this.renderMermaidSvg(mermaidLines.join("\n"))+"</div>";inMermaid=false;}
              else if(inChart){html+=(aiRichView?.renderChartBlock(chartLines.join("\n"))||`<pre><code>${escape(chartLines.join("\n"))}</code></pre>`);inChart=false;}
              else{html+="</code></pre>";}
              inCode=false;
            }else{
              const lang=line.slice(3).trim().toLowerCase();
              const next=(lines[lineIndex+1]||"");
              if(lang==="chart"){inChart=true;inCode=true;chartLines=[];return;}
              if(lang==="mermaid"||(/^mermaid/i.test(next)&&(next.includes("flowchart")||next.includes("graph")))){html+='<div class="portal-vue-mermaid" data-mermaid="1">';inMermaid=true;inCode=true;mermaidLines=[];return;}
              html+='<pre><code>';inCode=true;
            }
            return;
          }
          if(inChart){chartLines.push(raw);return;}
          if(inMermaid){mermaidLines.push(raw);return;}
          if(inCode){html+=escape(raw)+"\n";return;}
          if(/^\|.*\|$/.test(line)){
            const cells=line.replace(/^\||\|$/g,"").split("|");
            if(cells.every(cell=>/^\s*:?-{2,}:?\s*$/.test(cell)))return;
            if(!inTable){html+='<table class="portal-vue-ai-report-table"><tbody>';inTable=true;}
            html+="<tr>"+cells.map(cell=>`<${inTable&&html.endsWith("<tbody>")?"th":"td"}>${inline(cell.trim())}</${inTable&&html.endsWith("<tbody>")?"th":"td"}>`).join("")+"</tr>";
            return;
          }
          closeTable();
          if(/^#{1,4}\s/.test(line)){closeList();const level=line.match(/^#+/)[0].length;html+=`<h${level+2}>${inline(line.replace(/^#+\s*/,""))}</h${level+2}>`;return;}
          if(/^[-*]\s/.test(line)){if(!inList){html+="<ul>";inList=true;}html+=`<li>${inline(line.replace(/^[-*]\s*/,""))}</li>`;return;}
          if(/^\d+\.\s/.test(line)){closeList();html+=`<p class="portal-vue-ai-report-ol">${inline(line)}</p>`;return;}
          closeList();
          if(!line.trim())return;
          html+=`<p>${inline(line)}</p>`;
        });
        closeList();closeTable();
        if(inCode&&!inMermaid&&!inChart)html+="</code></pre>";
        if(inMermaid)html+=this.renderMermaidSvg(mermaidLines.join("\n"))+"</div>";
        if(inChart)html+=(aiRichView?.renderChartBlock(chartLines.join("\n"))||"");
        return html;
      },
      renderMermaidSvg(source){
        const esc=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
        const nodeDefs={};
        const edgeRe=/(\w+)\s*-{2,}>\s*(?:\|([^|]*)\|\s*)?(\w+)/g;
        const nodeRe=/(\w+)\s*(?:[\[\(]([^\]\)]+)[\]\)])?/g;
        let direction="LR";
        const bodyLines=[];
        source.split(/\r?\n/).forEach(line=>{
          const t=line.trim();
          if(/^flowchart\b/i.test(t)||/^graph\b/i.test(t)){const m=t.match(/\b(TB|TD|LR|RL|BT)\b/i);if(m)direction=m[1].toUpperCase();return;}
          if(!t||/^%%/.test(t))return;
          bodyLines.push(t);
        });
        const text=bodyLines.join("\n");
        let m;
        while((m=nodeRe.exec(text))){const id=m[1];if(!nodeDefs[id]&&!/^(flowchart|graph)$/i.test(id))nodeDefs[id]={id,label:id};}
        while((m=edgeRe.exec(text))){
          const from=m[1],to=m[3],label=(m[2]||"").trim();
          if(!nodeDefs[from])nodeDefs[from]={id:from,label:from};
          if(!nodeDefs[to])nodeDefs[to]={id:to,label:to};
          nodeDefs[from].edges=nodeDefs[from].edges||[];
          nodeDefs[from].edges.push({to,label});
        }
        const nodes=Object.values(nodeDefs);
        if(!nodes.length)return '<pre><code>'+esc(source)+'</code></pre>';
        const incoming={},outgoing={};
        nodes.forEach(n=>(n.edges||[]).forEach(e=>{incoming[e.to]=(incoming[e.to]||0)+1;outgoing[n.id]=(outgoing[n.id]||0)+1;}));
        const column=n=>{const i=incoming[n.id]||0,o=outgoing[n.id]||0;if(i===0)return 0;if(o===0)return 2;return 1;};
        const cols=[[],[],[]];
        nodes.forEach(n=>cols[column(n)].push(n));
        const nodeW=150,nodeH=44,gapX=60,gapY=26;
        const colX=[20,20+nodeW+gapX,20+2*(nodeW+gapX)];
        const maxRows=Math.max(...cols.map(c=>c.length),1);
        const width=20*3+nodeW*3+gapX*2;
        const height=Math.max(maxRows*(nodeH+gapY)+20,140);
        const pos={};
        cols.forEach((col,ci)=>col.forEach((n,ri)=>{
          const colHeight=col.length*(nodeH+gapY)-gapY;
          const startY=(height-colHeight)/2;
          pos[n.id]={x:colX[ci],y:startY+ri*(nodeH+gapY)};
        }));
        const colors=["#0066FF","#13a8a8","#7c3aed","#d97706","#35805b"];
        let svg=`<div class="portal-vue-mermaid-figure"><div class="portal-vue-mermaid-title">血缘图（${direction==="LR"?"从左到右":"从上到下"} · ${nodes.length} 个节点）</div>`;
        svg+=`<svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto">`;
        nodes.forEach(n=>{
          (n.edges||[]).forEach(e=>{
            const a=pos[n.id],b=pos[e.to];
            if(!a||!b)return;
            const x1=a.x+nodeW,y1=a.y+nodeH/2,x2=b.x,y2=b.y+nodeH/2;
            const mx=(x1+x2)/2;
            svg+=`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="#9db8e8" stroke-width="1.5" marker-end="url(#arrow)"/>`;
            if(e.label)svg+=`<text x="${mx}" y="${(y1+y2)/2-6}" text-anchor="middle" font-size="11" fill="#6b7280">${esc(e.label)}</text>`;
          });
        });
        svg+=`<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#9db8e8"/></marker></defs>`;
        nodes.forEach((n,ni)=>{
          const p=pos[n.id];
          const color=colors[ni%colors.length];
          svg+=`<g><rect x="${p.x}" y="${p.y}" width="${nodeW}" height="${nodeH}" rx="8" fill="#fff" stroke="${color}" stroke-width="1.5"/><text x="${p.x+nodeW/2}" y="${p.y+nodeH/2+4}" text-anchor="middle" font-size="12" fill="#1f2733">${esc(n.label).slice(0,14)}</text></g>`;
        });
        svg+="</svg></div>";
        return svg;
      }
    }
  };
  window.analysisWorkbenchVueApi = mount("#analysisWorkbenchView", AnalysisWorkbenchApp, "analysis-workbench");
})();
