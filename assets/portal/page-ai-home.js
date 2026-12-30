/**
 * 页面：AI 主页（默认个人首页）
 * 结构：
 *  1. 灵犀 AI 日报：问候、今日关注摘要、一句话问 AI
 *  2. 我关注的指标：4 张指标卡（可调整关注，最多 6 项），点击进入指标详情
 *  3. 关注指标趋势（GPT-Vis 折线图）+ AI 发现的问题（点击进入问题详情）
 *  4. 实时告警（点击进入告警详情并确认关注）+ 渠道 ROI 对比（GPT-Vis 条形图）
 *  5. 个人看板配置：每个成员有自己的关注指标 / 达标值 / 计算规则；领导可按管理范围切换查看成员看板（只读）
 *  6. AI 看板配置助手：通过对话修改达标值、计算规则或关注指标，先预览影响再确认应用
 * 依赖 core.js（window.PortalVue）、ai-home-data.js、ai-home-profile.js 与 vendor/gpt-vis.min.js。
 */
(() => {
  "use strict";
  if (!window.PortalVue || !window.PortalAiHomeData || !window.PortalAiHomeProfile) return;
  const { bridge, ep, fetchGateway, loginUser, manageScopeSummary, mount, refreshTick, state } = window.PortalVue;
  const D = window.PortalAiHomeData;
  const P = window.PortalAiHomeProfile;

  const ICONS = {
    spark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2.2l1.95 5.85L19.8 10l-5.85 1.95L12 17.8l-1.95-5.85L4.2 10l5.85-1.95L12 2.2Z"/><path d="M19.2 15.1l.86 2.54 2.54.86-2.54.86-.86 2.54-.86-2.54-2.54-.86 2.54-.86.86-2.54Z" opacity=".58"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5.5 11.5L12 5l6.5 6.5"/></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    trend: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 9a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10 19a2.2 2.2 0 004 0"/></svg>',
    board: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M8 15v-4M12 15V9M16 15v-2"/></svg>',
    external: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M11 6H6.5A1.5 1.5 0 005 7.5v10A1.5 1.5 0 006.5 19h10a1.5 1.5 0 001.5-1.5V13"/></svg>',
    users: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 20v-1.5a4 4 0 00-4-4H6a4 4 0 00-4 4V20"/><circle cx="9" cy="7" r="3.2"/><path d="M22 20v-1.5a4 4 0 00-3-3.8"/><path d="M16.5 4.2a3.2 3.2 0 010 6.2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg>',
    minus: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>'
  };

  function greeting(hour) {
    if (hour < 6) return "夜深了";
    if (hour < 11) return "早上好";
    if (hour < 13) return "中午好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  function storeKey(name, ownerName) {
    let user = ownerName || "anon";
    if (!ownerName) { try { user = loginUser()?.name || "anon"; } catch (error) { /* 忽略 */ } }
    return "portalAiHome:" + name + ":" + user;
  }
  function readStore(name, fallback, ownerName) {
    try {
      const raw = localStorage.getItem(storeKey(name, ownerName));
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) { return fallback; }
  }
  function writeStore(name, value, ownerName) {
    try { localStorage.setItem(storeKey(name, ownerName), JSON.stringify(value)); } catch (error) { /* 隐私模式忽略 */ }
  }
  function profileStoreKey(ownerName, line) {
    const base = "portalAiHome:profile:" + ownerName;
    return line && line !== D.ALL_LINES ? base + ":line:" + line : base;
  }
  function readProfileStore(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (error) { return null; }
  }
  /* 服务端生效配置缓存：key = 成员|业务线 → { profile, source }（source: personal / user-template / group-template / default）。
     服务端是多人协作下的唯一权威来源；本地 localStorage 只在离线或尚未拉到服务端配置时兜底，并作为旧版本个人修改的迁移草稿。 */
  const serverProfiles = new Map();
  function profileCacheKey(ownerName, line) {
    return ownerName + "|" + D.normalizeLine(line);
  }
  function cachedProfile(ownerName, line) {
    return serverProfiles.get(profileCacheKey(ownerName, line)) || null;
  }
  /** 读取某位成员的看板配置：优先服务端生效配置，其次新版本地 profile（兼容上一版只保存 followed 的本地数据），最后回落到个人 / 岗位默认 */
  function loadProfileFor(ownerName, user, line) {
    const seed = P.profileSeedFor(user || { name: ownerName });
    const hit = cachedProfile(ownerName, line);
    if (hit) return P.sanitizeProfile(hit.profile, seed);
    const scope = D.normalizeLine(line);
    const stored = (scope !== D.ALL_LINES ? readProfileStore(profileStoreKey(ownerName, scope)) : null) || readProfileStore(profileStoreKey(ownerName));
    if (stored) return P.sanitizeProfile(stored, seed);
    const legacy = readStore("followed", null, ownerName);
    const followed = Array.isArray(legacy) && legacy.length ? legacy : seed.followed;
    return P.sanitizeProfile({ followed, targets: seed.targets, rules: seed.rules }, seed);
  }

  const AiHomeApp = {
    name: "AiHome",
    template: `
      <el-config-provider :locale="locale">
        <div class="pv-aihome" data-test="ai-home">
          <div v-if="isManagerView" class="pv-ah-viewbar" :class="{ 'is-member': isViewingOther }" data-test="ai-viewbar">
            <div class="pv-ah-viewbar-left">
              <span class="pv-ah-viewbar-avatar">{{ ownerInitial }}</span>
              <div class="pv-ah-viewbar-info">
                <strong>{{ isViewingOther ? ('正在查看 ' + ownerName + ' 的看板') : '我的看板' }}</strong>
                <small>{{ ownerDept }} · {{ ownerRole }}<template v-if="!isViewingOther && hasSwitchableMembers"> · 管理范围内 {{ memberRows.length }} 位成员</template></small>
              </div>
              <span v-if="isViewingOther" class="pv-ah-viewbar-tag"><span v-html="icons.lock"></span>管理范围内 · 只读查看</span>
            </div>
            <div class="pv-ah-viewbar-actions">
              <button v-if="isViewingOther" type="button" class="pv-ah-view-back" data-test="ai-view-back" @click="setViewer(selfName)">返回我的看板</button>
              <button v-if="hasSwitchableMembers" type="button" class="pv-ah-view-switch" data-test="ai-view-open" @click="viewerOpen = true">
                <span v-html="icons.users"></span>切换查看成员<em>{{ memberRows.length }}</em>
              </button>
            </div>
          </div>
          <section class="pv-ah-hero" aria-label="灵犀 AI 日报">
            <span class="pv-ah-hero-orb pv-ah-orb-a" aria-hidden="true"></span>
            <span class="pv-ah-hero-orb pv-ah-orb-b" aria-hidden="true"></span>
            <div class="pv-ah-hero-main">
              <div class="pv-ah-eyebrow">
                <span class="pv-ah-eyebrow-badge"><span class="pv-ah-ai-mark" v-html="icons.spark"></span>灵犀 AI 日报</span>
                <span class="pv-ah-eyebrow-dot"></span>
                <span class="pv-ah-eyebrow-date">{{ today.dateText }}</span>
                <span class="pv-ah-eyebrow-dot"></span>
                <div class="pv-ah-line-switch" role="tablist" aria-label="业务线视角" data-test="ai-line-switch">
                  <span class="pv-ah-line-label">业务线</span>
                  <button
                    v-for="line in businessLines"
                    :key="line"
                    type="button"
                    role="tab"
                    :class="{ active: businessLine === line }"
                    :aria-selected="businessLine === line ? 'true' : 'false'"
                    :data-test="'ai-line-' + (line === '全部业务线' ? 'all' : line)"
                    @click="setBusinessLine(line)"
                  >{{ line === '全部业务线' ? '全部' : line }}</button>
                </div>
              </div>
              <h1 class="pv-ah-greeting"><template v-if="isViewingOther">{{ ownerName }}的看板</template><template v-else>{{ hello }}，{{ ownerName }}</template></h1>
              <p class="pv-ah-brief">
                <span>{{ briefPrefix }} <b>{{ followed.length }}</b> 项指标中，</span>
                <template v-if="attentionMetrics.length">
                  <button v-for="m in attentionMetrics" :key="m.id" type="button" class="pv-ah-brief-link" :class="'is-' + m.status.tone" @click="openMetric(m)">
                    <i></i>{{ m.short }} {{ m.status.text }}
                  </button>
                </template>
                <span v-else class="pv-ah-brief-ok">各项运行平稳</span>
                <span>；AI 发现 <b>{{ issues.length }}</b> 个问题，<b>{{ todayIssues }}</b> 个建议今日跟进。</span>
              </p>
              <div class="pv-ah-quick">
                <span class="pv-ah-quick-label">试试这样问</span>
                <button v-for="q in quickAsks" :key="q" type="button" class="pv-ah-quick-chip" @click="ask(q)">{{ q }}</button>
              </div>
            </div>
            <div class="pv-ah-hero-side">
              <form class="pv-ah-ask" data-test="ai-home-ask" @submit.prevent="ask()">
                <span class="pv-ah-ask-icon" v-html="icons.spark"></span>
                <input v-model="question" type="text" :placeholder="askPlaceholder" aria-label="向灵犀智析提问" />
                <button type="submit" class="pv-ah-ask-send" :disabled="!question.trim()" aria-label="发送到灵犀智析" v-html="icons.arrowUp"></button>
              </form>
              <div class="pv-ah-hero-facts">
                <div class="pv-ah-fact">
                  <span class="pv-ah-fact-k">数据更新</span>
                  <strong class="pv-ah-fact-v"><i class="pv-ah-pulse"></i>{{ today.updatedText }}</strong>
                </div>
                <span class="pv-ah-fact-sep"></span>
                <div class="pv-ah-fact">
                  <span class="pv-ah-fact-k">AI 分析范围</span>
                  <strong class="pv-ah-fact-v">{{ lineScopeText }} · {{ followed.length }} 项指标 · {{ issues.length }} 个问题 · {{ alerts.length }} 条告警</strong>
                </div>
              </div>
            </div>
          </section>

          <section class="pv-ah-kpi-section" aria-labelledby="pv-ah-kpi-title">
            <div class="pv-ah-section-head">
              <div class="pv-ah-section-title">
                <h2 id="pv-ah-kpi-title">{{ isViewingOther ? 'TA 关注的指标' : '我关注的指标' }}</h2>
                <span>近 7 日 · 对比上周期 · {{ lineScopeText }}</span>
              </div>
              <div class="pv-ah-section-actions">
                <button v-if="canEditCurrent" type="button" class="pv-ah-ai-entry" data-test="ai-config-open" @click="openAiEdit()"><span v-html="icons.spark"></span>AI 改看板</button>
                <button v-if="canEditCurrent" type="button" class="pv-ah-textbtn" data-test="ai-follow-open" @click="openFollowDialog"><span v-html="icons.sliders"></span>调整关注</button>
                <span v-else class="pv-ah-readonly-note"><span v-html="icons.lock"></span>只读查看</span>
              </div>
            </div>
            <div class="pv-ah-kpi-grid" :class="gridClass">
              <button
                v-for="m in followedMetrics"
                :key="m.id"
                type="button"
                class="pv-ah-kpi"
                :class="'is-' + m.status.tone"
                :data-test="'ai-kpi-' + m.id"
                :aria-label="m.label + ' ' + m.kpiText + '，' + m.status.text + '，查看详情'"
                @click="openMetric(m)"
              >
                <div class="pv-ah-kpi-head">
                  <span class="pv-ah-kpi-label">{{ m.label }}</span>
                  <span class="pv-ah-kpi-status" :class="'is-' + m.status.tone"><i></i>{{ m.status.text }}</span>
                </div>
                <div class="pv-ah-kpi-value-row">
                  <strong class="pv-ah-kpi-value">{{ m.kpiText }}</strong>
                  <span class="pv-ah-kpi-delta" :class="['is-' + m.deltaInfo.tone, { 'is-down': m.deltaInfo.diff < 0, 'is-flat': m.deltaInfo.tone === 'flat' }]">
                    <span v-html="icons.arrowUp"></span>{{ m.deltaInfo.text }}
                  </span>
                </div>
                <div class="pv-ah-kpi-spark" aria-hidden="true">
                  <svg viewBox="0 0 220 44" preserveAspectRatio="none" focusable="false">
                    <defs>
                      <linearGradient :id="'pvAhSpark-' + m.id" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" :stop-color="m.sparkColor" stop-opacity=".22"></stop>
                        <stop offset="100%" :stop-color="m.sparkColor" stop-opacity="0"></stop>
                      </linearGradient>
                    </defs>
                    <path :d="m.spark.area" :fill="'url(#pvAhSpark-' + m.id + ')'"></path>
                    <path :d="m.spark.line" fill="none" :stroke="m.sparkColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
                  </svg>
                </div>
                <div class="pv-ah-kpi-foot">
                  <span>较上周期</span>
                  <span>{{ m.footRight }}</span>
                </div>
              </button>
            </div>
          </section>

          <div class="pv-ah-main-grid">
            <section class="pv-ah-card pv-ah-trend-card" aria-labelledby="pv-ah-trend-title">
              <div class="pv-ah-card-head">
                <div class="pv-ah-card-title">
                  <h2 id="pv-ah-trend-title">关注指标趋势</h2>
                  <p>按日走势</p>
                </div>
                <div class="pv-ah-seg" role="tablist" aria-label="趋势时间范围">
                  <button v-for="r in ranges" :key="r.value" type="button" :class="{ active: range === r.value }" :aria-pressed="range === r.value" @click="range = r.value">{{ r.label }}</button>
                </div>
              </div>
              <div class="pv-ah-metric-tabs" role="tablist" aria-label="趋势指标">
                <button
                  v-for="m in followedMetrics"
                  :key="m.id"
                  type="button"
                  class="pv-ah-metric-tab"
                  :class="{ active: chartMetric.id === m.id }"
                  :aria-pressed="chartMetric.id === m.id"
                  @click="chartMetricId = m.id"
                >{{ m.short }}<span>{{ m.kpiText }}</span></button>
              </div>
              <div class="pv-ah-trend-wrap">
                <div ref="trendChart" class="pv-ah-trend-chart" data-test="ai-trend-chart" role="img" :aria-label="chartMetric.label + '近 ' + range + ' 天趋势图'"></div>
                <p v-if="chartErrors.trend" class="pv-ah-chart-fallback">图表暂时无法渲染，指标数据仍可在下方查看</p>
              </div>
              <div class="pv-ah-insight">
                <span class="pv-ah-insight-icon" v-html="icons.spark"></span>
                <div class="pv-ah-insight-body">
                  <div class="pv-ah-insight-title"><strong>AI 解读</strong><span>{{ chartMetric.short }}</span></div>
                  <p>{{ chartMetric.aiInsight }}</p>
                </div>
                <button type="button" class="pv-ah-textbtn" @click="openMetric(chartMetric)">指标详情<span v-html="icons.arrowRight"></span></button>
              </div>
            </section>

            <section class="pv-ah-card pv-ah-issues-card" aria-labelledby="pv-ah-issues-title">
              <div class="pv-ah-card-head">
                <div class="pv-ah-card-title">
                  <h2 id="pv-ah-issues-title">AI 发现的问题</h2>
                  <p>按影响与紧急程度排序</p>
                </div>
                <span class="pv-ah-count-badge"><span v-html="icons.spark"></span>共 {{ issues.length }} 条</span>
              </div>
              <div class="pv-ah-issues">
                <button
                  v-for="issue in issues"
                  :key="issue.id"
                  type="button"
                  class="pv-ah-issue"
                  :class="'is-' + issue.tone"
                  :data-test="'ai-issue-' + issue.id"
                  @click="openIssue(issue)"
                >
                  <div class="pv-ah-issue-head">
                    <span class="pv-ah-sev" :class="'is-' + issue.tone"><i></i>{{ issue.severityLabel }} · {{ issue.severityText }}</span>
                    <span class="pv-ah-issue-cat">{{ issue.category }}</span>
                    <span class="pv-ah-issue-time">{{ issue.time }}</span>
                  </div>
                  <h3 class="pv-ah-issue-title">{{ issue.title }}</h3>
                  <p class="pv-ah-issue-summary">{{ issue.summary }}</p>
                  <div class="pv-ah-issue-foot">
                    <span class="pv-ah-issue-impact">影响：{{ issue.impact }}</span>
                    <span class="pv-ah-issue-more">查看详情<span v-html="icons.arrowRight"></span></span>
                  </div>
                </button>
              </div>
            </section>
          </div>

          <div class="pv-ah-bottom-grid">
            <section class="pv-ah-card pv-ah-alerts-card" aria-labelledby="pv-ah-alerts-title">
              <div class="pv-ah-card-head">
                <div class="pv-ah-card-title">
                  <h2 id="pv-ah-alerts-title">实时告警</h2>
                  <p>需要你关注的异常动态</p>
                </div>
                <button type="button" class="pv-ah-textbtn" data-test="ai-alerts-all" @click="goAlerts">全部告警<span v-html="icons.arrowRight"></span></button>
              </div>
              <div class="pv-ah-alert-list">
                <button
                  v-for="a in alerts"
                  :key="a.id"
                  type="button"
                  class="pv-ah-alert"
                  :class="{ 'is-ack': ackMap[a.id] }"
                  :data-test="'ai-alert-' + a.id"
                  @click="openAlert(a)"
                >
                  <span class="pv-ah-alert-dot" :class="'is-' + a.tone"></span>
                  <span class="pv-ah-alert-main">
                    <span class="pv-ah-alert-top">
                      <strong>{{ a.title }}</strong>
                      <span class="pv-ah-alert-cat">{{ a.category }}</span>
                      <span class="pv-ah-alert-status" :class="'is-' + (ackMap[a.id] ? 'ok' : a.statusTone)">{{ ackMap[a.id] ? '已确认' : a.status }}</span>
                    </span>
                    <span class="pv-ah-alert-summary">{{ a.summary }}</span>
                    <span class="pv-ah-alert-meta"><span>{{ a.time }}</span><i></i><span>{{ a.source }}</span></span>
                  </span>
                  <span class="pv-ah-alert-arrow" v-html="icons.chevron"></span>
                </button>
              </div>
            </section>

            <section class="pv-ah-card pv-ah-channel-card" aria-labelledby="pv-ah-channel-title">
              <div class="pv-ah-card-head">
                <div class="pv-ah-card-title">
                  <h2 id="pv-ah-channel-title">渠道 ROI 对比</h2>
                  <p>近 7 日 · 目标 {{ channelTarget.toFixed(2) }}</p>
                </div>
              </div>
              <div class="pv-ah-channel-wrap">
                <div ref="channelChart" class="pv-ah-channel-chart" data-test="ai-channel-chart" role="img" aria-label="各渠道近 7 日 ROI 对比条形图"></div>
                <p v-if="chartErrors.channel" class="pv-ah-chart-fallback">图表暂时无法渲染</p>
              </div>
              <div class="pv-ah-channel-note">
                <span class="pv-ah-channel-flag">!</span>
                <p>新媒体 ROI <b>{{ channelLow.valueText }}</b>，{{ channelNoteRest }}</p>
                <button type="button" class="pv-ah-textbtn" @click="openIssue(channelIssue)">查看洞察<span v-html="icons.arrowRight"></span></button>
              </div>
            </section>
          </div>

          <footer class="pv-ah-foot">
            <span><i class="pv-ah-live-dot"></i>数据更新于{{ today.updatedText }} · 指标口径与数据看板保持一致</span>
            <span>AI 生成内容仅供决策参考 · 当前页面为原型演示数据</span>
          </footer>

          <el-dialog v-model="followOpen" width="600px" append-to-body align-center class="pv-ah-follow-dialog" :show-close="false" data-test="ai-follow-dialog">
            <template #header>
              <div class="pv-ah-dialog-head">
                <div>
                  <span class="pv-ah-dialog-eyebrow">关注指标</span>
                  <strong>调整 AI 主页的关注指标</strong>
                  <p>已选 {{ draftFollowed.length }} / {{ maxFollowed }} 项。AI 日报、趋势图和下钻详情会跟随你的选择。</p>
                </div>
                <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="followOpen = false" v-html="icons.close"></button>
              </div>
            </template>
            <div class="pv-ah-follow-list">
              <button
                v-for="m in allMetrics"
                :key="m.id"
                type="button"
                class="pv-ah-follow-row"
                :class="{ 'is-on': draftFollowed.includes(m.id) }"
                :aria-pressed="draftFollowed.includes(m.id)"
                :data-test="'ai-follow-' + m.id"
                @click="toggleFollow(m.id)"
              >
                <span class="pv-ah-follow-check" aria-hidden="true"><span v-if="draftFollowed.includes(m.id)" v-html="icons.check"></span></span>
                <span class="pv-ah-follow-info">
                  <strong>{{ m.label }}</strong>
                  <small>{{ m.description }}</small>
                </span>
                <span class="pv-ah-follow-value">
                  <strong>{{ m.kpiText }}</strong>
                  <em :class="'is-' + m.deltaInfo.tone">{{ m.deltaInfo.text }}</em>
                </span>
              </button>
            </div>
            <template #footer>
              <div class="pv-ah-dialog-foot">
                <button type="button" class="pv-ah-btn is-quiet" @click="resetFollowed">恢复默认</button>
                <div class="pv-ah-dialog-actions">
                  <button type="button" class="pv-ah-btn" @click="followOpen = false">取消</button>
                  <button type="button" class="pv-ah-btn is-primary" data-test="ai-follow-save" @click="saveFollowed">保存关注</button>
                </div>
              </div>
            </template>
          </el-dialog>

          <el-dialog
            v-model="drawerOpen"
            width="820px"
            append-to-body
            align-center
            :show-close="false"
            :close-on-click-modal="true"
            class="pv-ah-drawer pv-ah-detail-dialog"
            data-test="ai-detail-drawer"
            @opened="onDrawerOpened"
            @closed="onDrawerClosed"
          >
            <div v-if="activeData" class="pv-ah-drawer-inner">
              <template v-if="activeKind === 'metric' && drawerMetric">
                <header class="pv-ah-drawer-head">
                  <div class="pv-ah-drawer-head-top">
                    <div class="pv-ah-drawer-eyebrow"><span class="pv-ah-drawer-glyph" v-html="icons.trend"></span>指标详情<span class="pv-ah-drawer-sep"></span>近 7 日</div>
                    <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="drawerOpen = false" v-html="icons.close"></button>
                  </div>
                  <div class="pv-ah-drawer-metric-head">
                    <div>
                      <h2>{{ drawerMetric.label }}</h2>
                      <p>{{ drawerMetric.description }}</p>
                    </div>
                    <div class="pv-ah-drawer-metric-value">
                      <strong>{{ drawerMetric.kpiText }}</strong>
                      <div class="pv-ah-drawer-metric-sub">
                        <span class="pv-ah-delta" :class="['is-' + drawerMetric.deltaInfo.tone, { 'is-down': drawerMetric.deltaInfo.diff < 0, 'is-flat': drawerMetric.deltaInfo.tone === 'flat' }]"><span v-html="icons.arrowUp"></span>{{ drawerMetric.deltaInfo.text }}</span>
                        <span class="pv-ah-status-pill" :class="'is-' + drawerMetric.status.tone"><i></i>{{ drawerMetric.status.text }}</span>
                      </div>
                    </div>
                  </div>
                </header>
                <div class="pv-ah-drawer-scroll">
                  <section class="pv-ah-drawer-card pv-ah-drawer-trend">
                    <div class="pv-ah-drawer-card-head">
                      <div><h3>趋势表现</h3><span>按日走势</span></div>
                      <div class="pv-ah-seg is-small" role="tablist" aria-label="趋势时间范围">
                        <button v-for="r in drawerRanges" :key="r.value" type="button" :class="{ active: drawerRange === r.value }" @click="drawerRange = r.value">{{ r.label }}</button>
                      </div>
                    </div>
                    <div ref="drawerChart" class="pv-ah-drawer-chart" data-test="ai-drawer-chart"></div>
                    <p v-if="chartErrors.drawer" class="pv-ah-chart-fallback">图表暂时无法渲染，指标数据仍可在下方查看</p>
                  </section>
                  <div class="pv-ah-stat-grid">
                    <div class="pv-ah-stat"><span>当前值（近 7 日）</span><strong>{{ drawerMetric.kpiText }}</strong></div>
                    <div class="pv-ah-stat"><span>上周期</span><strong>{{ drawerMetric.prevText }}</strong></div>
                    <div class="pv-ah-stat"><span>环比变化</span><strong :class="'is-' + drawerMetric.deltaInfo.tone">{{ drawerMetric.deltaInfo.text }}</strong></div>
                    <div class="pv-ah-stat"><span>目标值</span><strong>{{ metricTargetText(drawerMetric) }}</strong></div>
                  </div>
                  <div class="pv-ah-rule-box" data-test="ai-metric-rule">
                    <div class="pv-ah-rule-info">
                      <div class="pv-ah-rule-head"><span>计算规则</span><strong>{{ drawerMetric.rule.label }}</strong></div>
                      <code>{{ drawerMetric.rule.expression }}</code>
                      <p>{{ drawerMetric.rule.description }}</p>
                    </div>
                    <button v-if="canEditCurrent" type="button" class="pv-ah-rule-edit" data-test="ai-metric-edit" @click="openAiEdit(drawerMetric.id)"><span v-html="icons.spark"></span>AI 修改</button>
                  </div>
                  <section class="pv-ah-ai-note">
                    <div class="pv-ah-ai-note-head"><span class="pv-ah-ai-mark" v-html="icons.spark"></span><strong>灵犀解读</strong><span class="pv-ah-ai-note-tag">AI 生成</span></div>
                    <p>{{ drawerMetric.aiInsight }}</p>
                    <div class="pv-ah-ai-action"><span>建议</span>{{ drawerMetric.aiAction }}</div>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>变化来自哪里</h3><span>按影响程度排序</span></div>
                    <div class="pv-ah-driver-list">
                      <div v-for="d in drawerMetric.drivers" :key="d.name" class="pv-ah-driver">
                        <div class="pv-ah-driver-top">
                          <strong>{{ d.name }}</strong>
                          <span :class="'is-' + (d.tone || 'primary')">{{ d.impact }}</span>
                        </div>
                        <div class="pv-ah-driver-bar"><span :class="'is-' + (d.tone || 'primary')" :style="{ width: Math.max(8, d.weight) + '%' }"></span></div>
                        <p>{{ d.detail }}</p>
                      </div>
                    </div>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>关联告警</h3><span>{{ drawerMetricAlerts.length ? drawerMetricAlerts.length + ' 条' : '暂无' }}</span></div>
                    <div v-if="drawerMetricAlerts.length" class="pv-ah-related-list">
                      <button v-for="a in drawerMetricAlerts" :key="a.id" type="button" class="pv-ah-related" @click="switchToAlert(a.id)">
                        <span class="pv-ah-related-dot" :class="'is-' + a.tone"></span>
                        <span class="pv-ah-related-main">
                          <strong>{{ a.title }}</strong>
                          <small>{{ a.time }} · {{ a.category }} · {{ ackMap[a.id] ? '已确认' : a.status }}</small>
                        </span>
                        <span class="pv-ah-related-arrow" v-html="icons.chevron"></span>
                      </button>
                    </div>
                    <p v-else class="pv-ah-muted-note">该指标近期没有触发告警，运行平稳。</p>
                    <div v-if="drawerMetricIssues.length" class="pv-ah-related-issues">
                      <span class="pv-ah-sub-label">相关问题</span>
                      <button v-for="issue in drawerMetricIssues" :key="issue.id" type="button" class="pv-ah-chipbtn" @click="switchToIssue(issue.id)"><i :class="'is-' + issue.tone"></i>{{ issue.title }}</button>
                    </div>
                    <div class="pv-ah-board-list">
                      <span class="pv-ah-sub-label">关联看板</span>
                      <span v-for="name in drawerMetric.boards" :key="name" class="pv-ah-board-chip"><span v-html="icons.board"></span>{{ name }}</span>
                    </div>
                  </section>
                </div>
                <footer class="pv-ah-drawer-foot">
                  <button type="button" class="pv-ah-btn is-quiet" @click="goBoard">打开数据看板<span v-html="icons.external"></span></button>
                  <button type="button" class="pv-ah-btn is-primary" @click="ask(drawerMetric.question)"><span v-html="icons.spark"></span>让灵犀深度分析</button>
                </footer>
              </template>

              <template v-else-if="activeKind === 'issue' && drawerIssue">
                <header class="pv-ah-drawer-head">
                  <div class="pv-ah-drawer-head-top">
                    <div class="pv-ah-drawer-eyebrow"><span class="pv-ah-drawer-glyph is-spark" v-html="icons.spark"></span>AI 洞察<span class="pv-ah-drawer-sep"></span>{{ drawerIssue.category }}</div>
                    <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="drawerOpen = false" v-html="icons.close"></button>
                  </div>
                  <div class="pv-ah-drawer-tags">
                    <span class="pv-ah-sev" :class="'is-' + drawerIssue.tone"><i></i>{{ drawerIssue.severityLabel }} · {{ drawerIssue.severityText }}</span>
                    <span class="pv-ah-drawer-meta">{{ drawerIssue.time }}</span>
                  </div>
                  <h2 class="pv-ah-drawer-title">{{ drawerIssue.title }}</h2>
                  <p class="pv-ah-drawer-impact"><span>影响评估</span>{{ drawerIssue.impact }}</p>
                </header>
                <div class="pv-ah-drawer-scroll">
                  <section class="pv-ah-ai-note is-issue">
                    <div class="pv-ah-ai-note-head"><span class="pv-ah-ai-mark" v-html="icons.spark"></span><strong>AI 摘要</strong><span class="pv-ah-ai-note-tag">基于指标与告警归因</span></div>
                    <p>{{ drawerIssue.summary }}</p>
                    <p class="pv-ah-finding-text">{{ drawerIssue.finding }}</p>
                  </section>
                  <section v-if="drawerIssue.chart" class="pv-ah-drawer-card pv-ah-drawer-trend">
                    <div class="pv-ah-drawer-card-head">
                      <div><h3>数据证据</h3><span>{{ drawerIssue.chart.symbol }} · 近 {{ drawerIssue.chart.days }} 天 · {{ drawerIssue.chart.compareLabel }}</span></div>
                    </div>
                    <div ref="drawerChart" class="pv-ah-drawer-chart is-short" data-test="ai-drawer-chart"></div>
                    <p v-if="chartErrors.drawer" class="pv-ah-chart-fallback">图表暂时无法渲染，关键数据见下方证据卡片</p>
                  </section>
                  <div class="pv-ah-evidence-grid" :class="{ 'is-two': drawerIssue.evidence.length === 2 }">
                    <div v-for="e in drawerIssue.evidence" :key="e.label" class="pv-ah-evidence">
                      <span>{{ e.label }}</span>
                      <strong>{{ e.value }}</strong>
                      <small>{{ e.hint }}</small>
                    </div>
                  </div>
                  <section v-if="drawerIssue.boards" class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>涉及看板</h3><span>{{ drawerIssue.boards.length }} 张</span></div>
                    <div class="pv-ah-idle-list">
                      <div v-for="b in drawerIssue.boards" :key="b.name" class="pv-ah-idle-row">
                        <div><strong>{{ b.name }}</strong><small>最后访问 {{ b.lastVisit }} · 负责人 {{ b.owner }}</small></div>
                        <span class="pv-ah-idle-users">{{ b.users }} 人授权</span>
                        <span class="pv-ah-idle-suggest">{{ b.suggest }}</span>
                      </div>
                    </div>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>可能的原因</h3><span>AI 归因</span></div>
                    <ul class="pv-ah-finding-list">
                      <li v-for="(c, i) in drawerIssue.causes" :key="c"><span>{{ i + 1 }}</span><p>{{ c }}</p></li>
                    </ul>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>建议动作</h3><span>按优先级执行</span></div>
                    <ol class="pv-ah-action-list">
                      <li v-for="(r, i) in drawerIssue.recommendations" :key="r"><span>{{ i + 1 }}</span><p>{{ r }}</p></li>
                    </ol>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>关联信息</h3><span></span></div>
                    <div v-if="drawerIssueAlerts.length" class="pv-ah-related-list">
                      <button v-for="a in drawerIssueAlerts" :key="a.id" type="button" class="pv-ah-related" @click="switchToAlert(a.id)">
                        <span class="pv-ah-related-dot" :class="'is-' + a.tone"></span>
                        <span class="pv-ah-related-main">
                          <strong>{{ a.title }}</strong>
                          <small>{{ a.time }} · {{ a.category }} · {{ ackMap[a.id] ? '已确认' : a.status }}</small>
                        </span>
                        <span class="pv-ah-related-arrow" v-html="icons.chevron"></span>
                      </button>
                    </div>
                    <p v-else class="pv-ah-muted-note">暂无关联告警。</p>
                    <div v-if="drawerIssueMetricObjs.length" class="pv-ah-related-issues">
                      <span class="pv-ah-sub-label">关联指标</span>
                      <button v-for="m in drawerIssueMetricObjs" :key="m.id" type="button" class="pv-ah-chipbtn" @click="switchToMetric(m.id)"><i :class="'is-' + m.status.tone"></i>{{ m.label }} · {{ m.kpiText }}</button>
                    </div>
                  </section>
                </div>
                <footer class="pv-ah-drawer-foot">
                  <button type="button" class="pv-ah-btn is-quiet" @click="goBoardFor(drawerIssue.board)">{{ issueBoardButtonText }}<span v-html="icons.external"></span></button>
                  <button type="button" class="pv-ah-btn is-primary" @click="ask(drawerIssue.question)"><span v-html="icons.spark"></span>让灵犀帮我归因</button>
                </footer>
              </template>

              <template v-else-if="activeKind === 'alert' && drawerAlert">
                <header class="pv-ah-drawer-head">
                  <div class="pv-ah-drawer-head-top">
                    <div class="pv-ah-drawer-eyebrow"><span class="pv-ah-drawer-glyph is-bell" v-html="icons.bell"></span>告警详情<span class="pv-ah-drawer-sep"></span>{{ drawerAlert.category }}</div>
                    <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="drawerOpen = false" v-html="icons.close"></button>
                  </div>
                  <div class="pv-ah-drawer-tags">
                    <span class="pv-ah-sev" :class="'is-' + drawerAlert.tone"><i></i>{{ drawerAlert.severityLabel }}优先级</span>
                    <span class="pv-ah-status-pill" :class="'is-' + (ackMap[drawerAlert.id] ? 'ok' : drawerAlert.statusTone)"><i></i>{{ ackMap[drawerAlert.id] ? '已确认' : drawerAlert.status }}</span>
                    <span class="pv-ah-drawer-meta">{{ drawerAlert.time }}</span>
                  </div>
                  <h2 class="pv-ah-drawer-title">{{ drawerAlert.title }}</h2>
                  <p class="pv-ah-drawer-summary">{{ drawerAlert.summary }}</p>
                </header>
                <div class="pv-ah-drawer-scroll">
                  <div class="pv-ah-fact-grid">
                    <div><span>触发时间</span><strong>{{ drawerAlert.triggeredAt }}</strong></div>
                    <div><span>负责人</span><strong>{{ drawerAlert.owner }}</strong></div>
                    <div><span>来源规则</span><strong>{{ drawerAlert.source }}</strong></div>
                    <div><span>规则编号</span><strong>{{ drawerAlert.ruleId }}</strong></div>
                    <div class="is-wide"><span>通知渠道</span><strong>{{ drawerAlert.channel }}</strong></div>
                  </div>
                  <section class="pv-ah-ai-note is-alert">
                    <div class="pv-ah-ai-note-head"><span class="pv-ah-ai-mark" v-html="icons.spark"></span><strong>灵犀分析</strong><span class="pv-ah-ai-note-tag">AI 生成</span></div>
                    <p>{{ drawerAlert.aiNote }}</p>
                    <div class="pv-ah-ai-action"><span>建议</span>{{ drawerAlert.suggestion }}</div>
                  </section>
                  <section class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>处理进展</h3><span>{{ drawerAlert.timeline.length }} 个节点</span></div>
                    <ol class="pv-ah-timeline">
                      <li v-for="(t, i) in drawerAlert.timeline" :key="i" :class="{ 'is-done': t.done, 'is-current': !t.done }">
                        <span class="pv-ah-timeline-dot"></span>
                        <div><time>{{ t.time }}</time><p>{{ t.text }}</p></div>
                      </li>
                    </ol>
                  </section>
                  <section v-if="drawerAlertMetricObjs.length || drawerAlertIssueObjs.length" class="pv-ah-drawer-section">
                    <div class="pv-ah-drawer-section-head"><h3>关联内容</h3><span>可继续下钻</span></div>
                    <div v-if="drawerAlertIssueObjs.length" class="pv-ah-related-issues">
                      <span class="pv-ah-sub-label">关联问题</span>
                      <button v-for="issue in drawerAlertIssueObjs" :key="issue.id" type="button" class="pv-ah-chipbtn" @click="switchToIssue(issue.id)"><i :class="'is-' + issue.tone"></i>{{ issue.title }}</button>
                    </div>
                    <div v-if="drawerAlertMetricObjs.length" class="pv-ah-related-issues">
                      <span class="pv-ah-sub-label">关联指标</span>
                      <button v-for="m in drawerAlertMetricObjs" :key="m.id" type="button" class="pv-ah-chipbtn" @click="switchToMetric(m.id)"><i :class="'is-' + m.status.tone"></i>{{ m.label }} · {{ m.kpiText }}</button>
                    </div>
                  </section>
                  <button type="button" class="pv-ah-center-link" @click="goAlerts">进入告警中心，查看全部告警与规则<span v-html="icons.arrowRight"></span></button>
                </div>
                <footer class="pv-ah-drawer-foot">
                  <button type="button" class="pv-ah-btn is-quiet" :class="{ 'is-acked': ackMap[drawerAlert.id], 'is-disabled': !canEditCurrent }" :disabled="!canEditCurrent" data-test="ai-ack-alert" @click="toggleAck(drawerAlert)">
                    <span class="pv-ah-checkbox-dot" :class="{ 'is-on': ackMap[drawerAlert.id] }"><span v-if="ackMap[drawerAlert.id]" v-html="icons.check"></span></span>{{ !canEditCurrent ? '仅本人可确认' : (ackMap[drawerAlert.id] ? '已确认关注' : '确认已关注') }}
                  </button>
                  <button type="button" class="pv-ah-btn is-primary" @click="ask(drawerAlert.question)"><span v-html="icons.spark"></span>问灵犀怎么处理</button>
                </footer>
              </template>
            </div>
          </el-dialog>

          <el-dialog v-model="viewerOpen" width="600px" append-to-body align-center class="pv-ah-viewer-dialog" :show-close="false" data-test="ai-viewer-dialog">
            <template #header>
              <div class="pv-ah-dialog-head">
                <div>
                  <span class="pv-ah-dialog-eyebrow">查看视角</span>
                  <strong>切换查看成员看板</strong>
                  <p>仅可查看管理范围内的成员。管理范围：{{ managerScopeText }} · 当前可选 {{ memberRows.length }} 位成员。</p>
                </div>
                <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="viewerOpen = false" v-html="icons.close"></button>
              </div>
            </template>
            <div class="pv-ah-viewer-list">
              <button type="button" class="pv-ah-viewer-row" :class="{ 'is-active': !isViewingOther }" data-test="ai-view-self" @click="setViewer(selfName)">
                <span class="pv-ah-viewer-avatar">{{ selfInitial }}</span>
                <span class="pv-ah-viewer-info">
                  <strong>{{ selfName }} <em>我的看板</em></strong>
                  <small>{{ selfDept }} · {{ selfRole }}</small>
                </span>
                <span v-if="!isViewingOther" class="pv-ah-viewer-check" v-html="icons.check"></span>
              </button>
              <button v-for="m in memberRows" :key="m.name" type="button" class="pv-ah-viewer-row" :class="{ 'is-active': isViewingOther && ownerName === m.name }" :data-test="'ai-view-member-' + m.name" @click="setViewer(m.name)">
                <span class="pv-ah-viewer-avatar is-member">{{ m.name.slice(0, 1) }}</span>
                <span class="pv-ah-viewer-info">
                  <strong>{{ m.name }} <em>{{ m.role }}</em></strong>
                  <small>{{ m.dept }} · {{ m.group }}</small>
                  <span class="pv-ah-viewer-metrics"><i v-for="x in m.metrics" :key="x">{{ x }}</i></span>
                </span>
                <span v-if="isViewingOther && ownerName === m.name" class="pv-ah-viewer-check" v-html="icons.check"></span>
              </button>
              <p v-if="!memberRows.length" class="pv-ah-muted-note">当前账号未配置管理范围，暂时没有可切换的成员。可在「用户管理 → 配置权限 → 管理范围」中配置。</p>
            </div>
            <template #footer>
              <div class="pv-ah-dialog-foot">
                <span class="pv-ah-dialog-foot-note">成员看板为只读查看；返回我的看板后可继续用 AI 调整。</span>
                <button type="button" class="pv-ah-btn" @click="viewerOpen = false">关闭</button>
              </div>
            </template>
          </el-dialog>

          <el-drawer v-model="aiOpen" :with-header="false" size="600px" append-to-body :close-on-click-modal="true" class="pv-ah-drawer pv-ah-config-drawer" data-test="ai-config-drawer" @closed="onAiClosed">
            <div class="pv-ah-config-inner">
              <header class="pv-ah-config-head">
                <div class="pv-ah-config-head-top">
                  <div class="pv-ah-drawer-eyebrow"><span class="pv-ah-ai-mark" v-html="icons.spark"></span>灵犀 · 看板配置助手</div>
                  <button type="button" class="pv-ah-iconbtn" aria-label="关闭" @click="aiOpen = false" v-html="icons.close"></button>
                </div>
                <h2>用一句话改看板</h2>
                <p>改达标值、改计算口径，或增删关注指标；每次修改先预览影响，确认后生效。</p>
                <div class="pv-ah-config-scope">
                  <span class="pv-ah-config-avatar">{{ ownerInitial }}</span>
                  <span><b>{{ ownerName }}</b> 的看板 · {{ ownerRole }}</span>
                  <span class="pv-ah-config-demo">原型演示 · 规则解析</span>
                </div>
              </header>
              <div class="pv-ah-config-body">
              <div ref="aiScroll" class="pv-ah-config-scroll">
                <div v-for="(msg, idx) in aiMessages" :key="idx" class="pv-ah-chat-msg" :class="'is-' + msg.role">
                  <template v-if="msg.role === 'assistant'">
                    <div class="pv-ah-chat-avatar" v-html="icons.spark"></div>
                    <div class="pv-ah-chat-body">
                      <div class="pv-ah-chat-bubble">
                        <p v-if="msg.text">{{ msg.text }}</p>
                        <div v-if="msg.proposal" class="pv-ah-proposal">
                          <div class="pv-ah-proposal-title"><span>我理解你要做这些修改</span><time>{{ msg.proposal.at }}</time></div>
                          <div class="pv-ah-change-list">
                            <div v-for="(ch, ci) in msg.proposal.changes" :key="ci" class="pv-ah-change">
                              <div class="pv-ah-change-kind">{{ ch.kindLabel }}</div>
                              <div class="pv-ah-change-main">
                                <strong>{{ ch.title }}</strong>
                                <div v-if="ch.fromText || ch.toText" class="pv-ah-change-diff" :class="{ 'is-long': ((ch.fromText || '').length + (ch.toText || '').length) > 24 }">
                                  <span class="pv-ah-diff-old">{{ ch.fromText }}</span>
                                  <span class="pv-ah-diff-arrow">→</span>
                                  <span class="pv-ah-diff-new">{{ ch.toText }}</span>
                                </div>
                                <p v-if="ch.note">{{ ch.note }}</p>
                              </div>
                            </div>
                          </div>
                          <div v-if="msg.proposal.previewRows.length || msg.proposal.followNote" class="pv-ah-preview">
                            <div class="pv-ah-preview-title">应用后影响预览<span>基于近 7 日演示数据</span></div>
                            <div v-for="row in msg.proposal.previewRows" :key="row.metricId" class="pv-ah-preview-row">
                              <span class="pv-ah-preview-name">{{ row.label }}</span>
                              <span class="pv-ah-preview-values"><b>{{ row.beforeText }}</b><i>→</i><b>{{ row.afterText }}</b></span>
                              <span class="pv-ah-preview-status" :class="'is-' + row.afterTone">{{ row.afterStatus }}</span>
                            </div>
                            <p v-if="msg.proposal.followNote" class="pv-ah-preview-follow">{{ msg.proposal.followNote }}</p>
                          </div>
                          <div v-if="msg.proposal.status === 'pending'" class="pv-ah-proposal-actions">
                            <button type="button" class="pv-ah-btn is-primary" data-test="ai-config-apply" @click="applyProposal(idx)">应用到看板</button>
                            <button type="button" class="pv-ah-btn is-quiet" data-test="ai-config-cancel" @click="cancelProposal(idx)">取消</button>
                          </div>
                          <div v-else class="pv-ah-proposal-done" :class="'is-' + msg.proposal.status">
                            <span v-if="msg.proposal.status === 'applied'" v-html="icons.check"></span>{{ msg.proposal.status === 'applied' ? ('已应用到「' + ownerName + '」的看板') : '已取消，本次未修改看板' }}
                          </div>
                        </div>
                      </div>
                      <div v-if="msg.suggestions && msg.suggestions.length" class="pv-ah-chat-suggest">
                        <button v-for="s in msg.suggestions" :key="s" type="button" class="pv-ah-quick-chip is-plain" @click="sendAiMessage(s)">{{ s }}</button>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <div class="pv-ah-chat-user">{{ msg.text }}</div>
                  </template>
                </div>
                <div v-if="aiBusy" class="pv-ah-chat-msg is-assistant">
                  <div class="pv-ah-chat-avatar" v-html="icons.spark"></div>
                  <div class="pv-ah-chat-bubble pv-ah-chat-typing"><i></i><i></i><i></i></div>
                </div>
              </div>
                <span class="pv-ah-config-fade" aria-hidden="true"></span>
              </div>
              <footer class="pv-ah-config-foot">
                <div v-if="aiContextMetricId" class="pv-ah-config-context">
                  <span>正在修改：{{ aiContextLabel }}</span>
                  <button type="button" @click="clearAiContext">切换为整体看板</button>
                </div>
                <form class="pv-ah-config-form" @submit.prevent="sendAiMessage()">
                  <textarea ref="aiInput" v-model="aiInput" rows="1" :disabled="aiHasPending" :placeholder="aiHasPending ? '请先应用或取消上面的修改预览' : aiPlaceholder" aria-label="告诉灵犀想怎么改看板" @keydown="onAiKeydown" @input="autoGrowAiInput"></textarea>
                  <button type="submit" class="pv-ah-config-send" :disabled="!aiInput.trim() || aiBusy || aiHasPending" aria-label="发送给灵犀配置助手" v-html="icons.arrowUp"></button>
                </form>
                <div class="pv-ah-config-hint">修改只影响当前账号自己的看板；应用后指标卡、趋势图、达标状态和 AI 问题会立即按新口径重算。</div>
              </footer>
            </div>
          </el-drawer>
        </div>
      </el-config-provider>
    `,
    data: () => ({
      icons: ICONS,
      question: "",
      hour: new Date().getHours(),
      today: D.todayMeta(),
      profile: { followed: D.DEFAULT_FOLLOWED.slice(), targets: {}, rules: {} },
      profileVersion: 0,
      businessLine: D.ALL_LINES,
      viewerName: "",
      viewerOpen: false,
      aiOpen: false,
      aiInput: "",
      aiMessages: [],
      aiContextMetricId: "",
      aiBusy: false,
      chartMetricId: "spend",
      range: 7,
      ranges: [{ value: 7, label: "7 天" }, { value: 14, label: "14 天" }, { value: 30, label: "30 天" }],
      drawerRanges: [{ value: 14, label: "14 天" }, { value: 30, label: "30 天" }],
      followOpen: false,
      draftFollowed: [],
      drawerOpen: false,
      active: null,
      drawerRange: 14,
      ackMap: {},
      chartErrors: { trend: false, channel: false, drawer: false }
    }),
    computed: {
      selfName() { refreshTick.value; return loginUser()?.name || ""; },
      selfUser() { refreshTick.value; return loginUser(); },
      selfInitial() { return (this.selfName || "我").slice(0, 1); },
      selfDept() { return this.selfUser?.dept || ""; },
      selfRole() { return this.selfUser?.role || "成员"; },
      ownerName() { return this.viewerName || this.selfName || "访客"; },
      ownerUser() {
        refreshTick.value;
        return state.users.find(user => user.name === this.ownerName) || this.selfUser;
      },
      ownerInitial() { return (this.ownerName || "访").slice(0, 1); },
      ownerDept() { return this.ownerUser?.dept || ""; },
      ownerRole() { return this.ownerUser?.role || "成员"; },
      isViewingOther() { return Boolean(this.selfName) && this.ownerName !== this.selfName; },
      canEditCurrent() { return !this.isViewingOther; },
      businessLines() { return D.BUSINESS_LINES.slice(); },
      lineScopeText() { return this.businessLine === D.ALL_LINES ? "全部业务线" : this.businessLine + "业务线"; },
      hello() { return greeting(this.hour); },
      briefPrefix() { return this.isViewingOther ? "TA 的" : "今天"; },
      quickAsks() {
        const attention = this.followedMetrics.find(metric => metric.status.tone !== "ok");
        const first = attention || this.followedMetrics[0];
        const list = [];
        if (first) list.push(first.id === "roi" ? "为什么 ROI 下降了？" : ("为什么" + first.short + "有变化？"));
        list.push("生成本周经营简报");
        list.push("哪些渠道需要调预算？");
        return [...new Set(list)];
      },
      askPlaceholder() {
        const attention = this.followedMetrics.find(metric => metric.status.tone !== "ok") || this.followedMetrics[0];
        return attention ? ("问问灵犀：" + attention.short + "最近怎么样？") : "问问灵犀，例如：帮我看看本周经营情况";
      },
      allMetrics() { return D.METRICS; },
      maxFollowed() { return D.MAX_FOLLOWED; },
      channelTarget() {
        const roi = this.effectiveMap.roi;
        return roi && roi.target !== null && roi.target !== undefined ? roi.target : D.CHANNEL_ROI_TARGET;
      },
      effectiveChannel() {
        const roi = this.effectiveMap.roi;
        const factor = roi && roi.rule && Number(roi.rule.factor) ? Number(roi.rule.factor) : 1;
        const target = this.channelTarget;
        return D.channelsForLine(this.businessLine).map(item => {
          const value = Number((item.value * factor).toFixed(2));
          const below = value < target;
          return { category: item.category, value, below, group: below ? "低于目标" : "达标", valueText: value.toFixed(2) };
        });
      },
      channelLow() {
        return this.effectiveChannel.find(item => item.category === "新媒体") || this.effectiveChannel[0] || { valueText: "—", below: false };
      },
      channelNoteRest() {
        const low = this.channelLow;
        const target = this.channelTarget;
        if (low.below) return "低于目标 " + Math.max(1, Math.round((1 - low.value / target) * 100)) + "%，是整体 ROI 下滑的主要来源。";
        return "已达到目标 " + target.toFixed(2) + "，保持当前投放结构。";
      },
      followed() { return this.profile.followed; },
      effectiveMetrics() { return P.metricsForProfile(this.profile, this.businessLine); },
      effectiveMap() {
        const map = {};
        this.effectiveMetrics.forEach(metric => { map[metric.id] = metric; });
        return map;
      },
      followedMetrics() {
        return this.profile.followed.map(id => this.effectiveMap[id]).filter(Boolean);
      },
      attentionMetrics() {
        return this.followedMetrics.filter(metric => metric.status.tone !== "ok");
      },
      gridClass() {
        const count = this.followedMetrics.length;
        if (count === 2 || count === 1) return "cols-2";
        if (count === 5) return "cols-5";
        if (count === 3 || count > 5) return "cols-3";
        return "cols-4";
      },
      chartMetric() {
        return this.effectiveMap[this.chartMetricId] || this.followedMetrics[0] || this.effectiveMetrics[0];
      },
      issues() { return P.issuesForProfile(this.profile, this.businessLine); },
      issueMap() {
        const map = {};
        this.issues.forEach(issue => { map[issue.id] = issue; });
        return map;
      },
      channelIssue() { return this.issues.find(issue => issue.id === "roi-xinmeiti") || D.ISSUE_MAP["roi-xinmeiti"]; },
      alerts() {
        let list = this.isViewingOther ? D.ALERTS.filter(alert => alert.id !== "alert-login") : D.ALERTS.slice();
        if (this.businessLine !== D.ALL_LINES) {
          const allowed = D.lineScope(this.businessLine).alerts;
          list = list.filter(alert => allowed.indexOf(alert.id) >= 0);
        }
        const roi = this.effectiveMap.roi;
        if (roi && roi.target !== null && roi.target !== undefined) {
          if (roi.status.tone === "ok") {
            list = list.filter(alert => alert.id !== "alert-roi");
          } else {
            const scopeName = this.businessLine === D.ALL_LINES ? "整体" : this.businessLine;
            list = list.map(alert => alert.id === "alert-roi" ? {
              ...alert,
              title: scopeName + " ROI " + roi.status.text,
              summary: "近 7 日" + scopeName + " ROI 为 " + roi.kpiText + "，" + roi.status.text + "（目标 " + D.formatMetricValue(roi, roi.target) + "）；新媒体渠道近 3 日持续走弱。",
              timeline: alert.timeline.map((node, index) => index === 0 ? { ...node, text: "规则命中：近 7 日 ROI " + roi.kpiText + "，" + roi.status.text } : node)
            } : alert);
          }
        }
        return list;
      },
      alertMap() {
        const map = {};
        this.alerts.forEach(alert => { map[alert.id] = alert; });
        return map;
      },
      todayIssues() { return this.issues.filter(issue => issue.severity !== "low").length; },
      activeKind() { return this.active ? this.active.kind : ""; },
      activeData() { return this.active ? this.active.data : null; },
      drawerMetric() { return this.activeKind === "metric" ? this.activeData : null; },
      drawerIssue() { return this.activeKind === "issue" ? this.activeData : null; },
      drawerAlert() { return this.activeKind === "alert" ? this.activeData : null; },
      drawerMetricAlerts() {
        return ((this.drawerMetric && this.drawerMetric.relatedAlerts) || [])
          .map(id => this.alertMap[id] || (this.businessLine === D.ALL_LINES ? D.ALERT_MAP[id] : null)).filter(Boolean);
      },
      drawerMetricIssues() {
        return ((this.drawerMetric && this.drawerMetric.relatedIssues) || [])
          .map(id => this.issueMap[id] || (this.businessLine === D.ALL_LINES ? D.ISSUE_MAP[id] : null)).filter(Boolean);
      },
      drawerIssueAlerts() {
        return ((this.drawerIssue && this.drawerIssue.relatedAlerts) || [])
          .map(id => this.alertMap[id] || (this.businessLine === D.ALL_LINES ? D.ALERT_MAP[id] : null)).filter(Boolean);
      },
      drawerIssueMetricObjs() { return ((this.drawerIssue && this.drawerIssue.relatedMetrics) || []).map(id => this.effectiveMap[id]).filter(Boolean); },
      drawerAlertMetricObjs() { return ((this.drawerAlert && this.drawerAlert.relatedMetrics) || []).map(id => this.effectiveMap[id]).filter(Boolean); },
      drawerAlertIssueObjs() {
        return ((this.drawerAlert && this.drawerAlert.relatedIssues) || [])
          .map(id => this.issueMap[id] || (this.businessLine === D.ALL_LINES ? D.ISSUE_MAP[id] : null)).filter(Boolean);
      },
      issueBoardButtonText() {
        if (!this.drawerIssue) return "打开数据看板";
        return this.drawerIssue.board === "看板管理" ? "前往看板管理" : "打开数据看板";
      },
      availableMembers() {
        refreshTick.value;
        return P.scopeMembers(loginUser(), state.users);
      },
      memberRows() {
        refreshTick.value;
        this.profileVersion;
        const rows = [];
        this.availableMembers.forEach(user => {
          const p = loadProfileFor(user.name, user, this.businessLine);
          const metrics = P.followedMetricsForProfile(p, this.businessLine);
          rows.push({ name: user.name, dept: user.dept || "", role: user.role || "成员", group: user.group || "", metrics: metrics.map(m => m.short) });
        });
        return rows;
      },
      hasSwitchableMembers() { return this.memberRows.length > 0; },
      isManagerView() { return this.hasSwitchableMembers || this.isViewingOther; },
      managerScopeText() {
        refreshTick.value;
        const manager = loginUser();
        return manager ? manageScopeSummary(manager) : "未配置（仅自己）";
      },
      aiContextLabel() { return this.aiContextMetricId ? (this.effectiveMap[this.aiContextMetricId]?.label || "") : ""; },
      aiHasPending() { return this.aiMessages.some(msg => msg.proposal && msg.proposal.status === "pending"); },
      aiPlaceholder() {
        if (this.aiContextMetricId) {
          const metric = this.effectiveMap[this.aiContextMetricId];
          if (!metric) return "例如：把达标值调到 2.30，或改成 订单金额 ÷ 消耗";
          const rules = metric.rules || [];
          const target = metric.target !== null && metric.target !== undefined ? ("把达标值调到 " + D.formatMetricValue(metric, metric.target)) : "改成 " + ((rules[1] || rules[0] || {}).label || "另一口径");
          return "例如：" + target + (rules.length > 1 ? "，或改成 " + rules[1].label : "");
        }
        return "例如：把 ROI 达标值调到 2.30，或把 ROI 改成 订单金额 ÷ 消耗";
      }
    },
    watch: {
      chartMetricId() { this.$nextTick(() => this.renderTrendChart()); },
      range() { this.$nextTick(() => this.renderTrendChart()); },
      drawerRange() {
        if (this.drawerOpen && this.activeKind === "metric") this.$nextTick(() => this.renderDrawerChart());
      }
    },
    created() {
      this._charts = {};
      this._aiTimers = [];
      const self = loginUser()?.name || "访客";
      this.viewerName = self;
      this.businessLine = D.ALL_LINES;
      this.profile = loadProfileFor(self, loginUser(), this.businessLine);
      if (!this.profile.followed.includes(this.chartMetricId)) this.chartMetricId = this.profile.followed[0];
      const storedAck = readStore("ack", {}, self);
      this.ackMap = storedAck && typeof storedAck === "object" && !Array.isArray(storedAck) ? storedAck : {};
    },
    mounted() {
      this.$nextTick(() => {
        this.renderAllCharts();
        this.observeCharts();
      });
      this.themeObserver = new MutationObserver(() => this.scheduleRedraw());
      this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
      this.windowResizeHandler = () => this.scheduleRedraw();
      window.addEventListener("resize", this.windowResizeHandler);
      this.pageChangeHandler = event => {
        if (event.detail?.page !== "AI 主页") return;
        this.hour = new Date().getHours();
        this.today = D.todayMeta();
        this.ackMap = readStore("ack", {}, this.ownerName);
        this.syncProfilesForCurrentLine();
        this.$nextTick(() => this.renderAllCharts());
      };
      window.addEventListener("portal:page-change", this.pageChangeHandler);
      // 首次进入 AI 主页：拉取服务端生效看板（个人修改 > 成员模板 > 权限组模板 > 内置默认）
      this.syncProfilesForCurrentLine();
    },
    beforeUnmount() {
      clearTimeout(this._redrawTimer);
      (this._aiTimers || []).forEach(timer => clearTimeout(timer));
      if (this.resizeObserver) this.resizeObserver.disconnect();
      if (this.themeObserver) this.themeObserver.disconnect();
      if (this.windowResizeHandler) window.removeEventListener("resize", this.windowResizeHandler);
      if (this.pageChangeHandler) window.removeEventListener("portal:page-change", this.pageChangeHandler);
      Object.keys(this._charts || {}).forEach(key => this.destroyChart(key));
    },
    methods: {
      /* ===== 导航与详情 ===== */
      openMetric(metric) {
        if (!metric) return;
        this.drawerRange = 14;
        this.showDrawer("metric", metric);
      },
      openIssue(issue) {
        if (!issue) return;
        this.showDrawer("issue", issue);
      },
      openAlert(alert) {
        if (!alert) return;
        this.showDrawer("alert", alert);
      },
      showDrawer(kind, data) {
        const wasOpen = this.drawerOpen;
        this.active = { kind, data };
        if (wasOpen) {
          this.destroyChart("drawer");
          this.$nextTick(() => {
            setTimeout(() => { if (this.drawerOpen) this.renderDrawerChart(); }, 80);
          });
        } else {
          this.drawerOpen = true;
        }
      },
      switchToAlert(id) {
        const alert = this.alertMap[id] || D.ALERT_MAP[id];
        if (alert) this.showDrawer("alert", alert);
      },
      switchToIssue(id) {
        const issue = this.issueMap[id] || D.ISSUE_MAP[id];
        if (issue) this.showDrawer("issue", issue);
      },
      switchToMetric(id) {
        const metric = this.effectiveMap[id];
        if (metric) {
          this.drawerRange = 14;
          this.showDrawer("metric", metric);
        }
      },
      onDrawerOpened() {
        this.renderDrawerChart();
      },
      onDrawerClosed() {
        this.destroyChart("drawer");
        this.chartErrors.drawer = false;
        this.active = null;
      },
      toggleAck(alert) {
        if (!alert || !this.canEditCurrent) return;
        const next = { ...this.ackMap };
        const acked = !next[alert.id];
        if (acked) next[alert.id] = true;
        else delete next[alert.id];
        this.ackMap = next;
        writeStore("ack", next, this.ownerName);
        this.$nextTick(() => {
          if (ep?.ElMessage) {
            if (acked) ep.ElMessage.success("已确认关注该告警");
            else ep.ElMessage.info("已取消确认");
          }
        });
      },
      goAlerts() {
        this.drawerOpen = false;
        this.$nextTick(() => bridge.setPage("数据告警"));
      },
      goBoard() {
        this.drawerOpen = false;
        this.$nextTick(() => bridge.setPage("数据看板"));
      },
      goBoardFor(board) {
        this.drawerOpen = false;
        this.$nextTick(() => bridge.setPage(board === "看板管理" ? "看板管理" : "数据看板"));
      },
      ask(text) {
        const question = String(text ?? this.question).trim();
        if (!question) return;
        this.question = "";
        this.drawerOpen = false;
        bridge.setPage("灵犀智析");
        const runSend = () => {
          const chat = window.analysisWorkbenchVueApi;
          if (!chat) return;
          if (chat.thinking) { chat.input = question; return; }
          chat.newSession?.();
          this.$nextTick(() => chat.sendMessage({ question }));
        };
        const maybePromise = window.PortalVue?.ensurePageMounted?.("灵犀智析");
        if (maybePromise && typeof maybePromise.then === "function") maybePromise.then(() => this.$nextTick(runSend));
        else runSend();
      },

      /* ===== 关注指标 ===== */
      openFollowDialog() {
        if (!this.canEditCurrent) return;
        this.draftFollowed = this.profile.followed.slice();
        this.followOpen = true;
      },
      toggleFollow(id) {
        if (!D.METRIC_MAP[id]) return;
        const index = this.draftFollowed.indexOf(id);
        if (index >= 0) {
          if (this.draftFollowed.length <= 1) {
            if (ep?.ElMessage) ep.ElMessage.warning("至少保留 1 项关注指标");
            return;
          }
          this.draftFollowed.splice(index, 1);
          return;
        }
        if (this.draftFollowed.length >= D.MAX_FOLLOWED) {
          if (ep?.ElMessage) ep.ElMessage.warning("最多关注 " + D.MAX_FOLLOWED + " 项指标，可先取消一项");
          return;
        }
        this.draftFollowed.push(id);
      },
      resetFollowed() {
        const seed = P.profileSeedFor(this.selfUser || loginUser());
        this.draftFollowed = seed.followed.slice();
      },
      saveFollowed() {
        if (!this.canEditCurrent) return;
        if (!this.draftFollowed.length) {
          if (ep?.ElMessage) ep.ElMessage.warning("至少保留 1 项关注指标");
          return;
        }
        const seed = P.profileSeedFor(this.selfUser || loginUser());
        this.profile = P.sanitizeProfile({ ...this.profile, followed: D.sanitizeFollowed(this.draftFollowed) }, seed);
        this.persistProfile();
        if (!this.profile.followed.includes(this.chartMetricId)) this.chartMetricId = this.profile.followed[0];
        this.followOpen = false;
        if (ep?.ElMessage) ep.ElMessage.success("已更新关注指标");
        this.$nextTick(() => this.scheduleRedraw());
      },
      metricTargetText(metric) {
        if (!metric || metric.target === null || metric.target === undefined) return "—";
        return (metric.targetMode === "max" ? "≤ " : "") + D.formatMetricValue(metric, metric.target);
      },

      /* ===== 我的看板配置：保存、切换查看视角 ===== */
      /* 服务端看板配置读写（网关自动带登录令牌）：GET 返回生效配置及来源，PUT 只允许写本人当前业务线的个人覆盖 */
      async fetchServerProfile(ownerName, line) {
        try {
          const { response } = await fetchGateway("/v1/ai-home/profile?owner=" + encodeURIComponent(ownerName) + "&line=" + encodeURIComponent(D.normalizeLine(line)));
          if (!response || !response.ok) return null;
          const data = await response.json().catch(() => null);
          return data && data.profile ? data : null;
        } catch (error) { return null; }
      },
      async putServerProfile(line, profile) {
        try {
          const { response, error } = await fetchGateway("/v1/ai-home/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ line: D.normalizeLine(line), profile: { followed: profile.followed, targets: profile.targets, rules: profile.rules } })
          });
          if (!response) return { ok: false, error: error === "timeout" ? "请求超时" : "无法连接分析网关" };
          const data = await response.json().catch(() => ({}));
          if (!response.ok) return { ok: false, error: data.error || "HTTP " + response.status };
          return { ok: true, view: data };
        } catch (error) { return { ok: false, error: "网络异常" }; }
      },
      readLocalProfileDraft(ownerName, line) {
        const scope = D.normalizeLine(line);
        return (scope !== D.ALL_LINES ? readProfileStore(profileStoreKey(ownerName, scope)) : null) || readProfileStore(profileStoreKey(ownerName));
      },
      /* 拉取当前业务线：当前查看成员（含自己）与可切换成员的生效配置。切换业务线/成员后旧请求作废，避免把过期结果写回。
         旧版本留在本机的个人修改，在服务端尚无个人覆盖时自动迁移为个人配置，避免升级后丢失。 */
      async syncProfilesForCurrentLine() {
        if (!window.portalAuth?.token()) return;
        const seq = (this._profileSeq || 0) + 1;
        this._profileSeq = seq;
        const line = this.businessLine;
        const ownerName = this.ownerName;
        const stale = () => seq !== this._profileSeq || line !== this.businessLine || ownerName !== this.ownerName;
        let current = await this.fetchServerProfile(ownerName, line);
        if (stale()) return;
        if (current && current.source !== "personal" && ownerName === this.selfName && this.canEditCurrent) {
          const local = this.readLocalProfileDraft(ownerName, line);
          if (local) {
            const seed = P.profileSeedFor(this.selfUser || loginUser());
            const draft = P.sanitizeProfile(local, seed);
            const migrated = await this.putServerProfile(line, draft);
            if (stale()) return;
            if (migrated.ok && migrated.view?.profile) current = migrated.view;
          }
        }
        if (current?.profile) {
          serverProfiles.set(profileCacheKey(ownerName, line), { profile: current.profile, source: current.source || "personal" });
          this.refreshCurrentProfileFromCache();
        }
        const members = this.availableMembers || [];
        const others = members.filter(user => user.name !== ownerName);
        if (!others.length) { this.profileVersion += 1; return; }
        const loaded = await Promise.all(others.map(user => this.fetchServerProfile(user.name, line).then(result => ({ name: user.name, result })).catch(() => null)));
        if (stale()) return;
        loaded.forEach(item => {
          if (item?.result?.profile) serverProfiles.set(profileCacheKey(item.name, line), { profile: item.result.profile, source: item.result.source || "default" });
        });
        this.profileVersion += 1;
      },
      refreshCurrentProfileFromCache() {
        const hit = cachedProfile(this.ownerName, this.businessLine);
        if (!hit) return;
        const seed = P.profileSeedFor(this.ownerUser || loginUser());
        this.profile = P.sanitizeProfile(hit.profile, seed);
        if (!this.profile.followed.includes(this.chartMetricId)) this.chartMetricId = this.profile.followed[0];
        this.profileVersion += 1;
        this.$nextTick(() => this.scheduleRedraw());
      },
      persistProfile() {
        if (!this.canEditCurrent) return;
        const payload = {
          followed: this.profile.followed,
          targets: this.profile.targets,
          rules: this.profile.rules,
          updatedAt: new Date().toISOString(),
          updatedBy: this.selfName
        };
        try { localStorage.setItem(profileStoreKey(this.ownerName, this.businessLine), JSON.stringify(payload)); } catch (error) { /* 无存储时忽略 */ }
        // 立即更新本地缓存，界面先按新配置展示；随后写入服务端个人覆盖（失败时保留本机修改并提示）
        const owner = this.ownerName;
        const line = this.businessLine;
        serverProfiles.set(profileCacheKey(owner, line), { profile: P.sanitizeProfile(payload, P.profileSeedFor(this.selfUser || loginUser())), source: "personal" });
        this.profileVersion += 1;
        if (!window.portalAuth?.token()) return Promise.resolve(false);
        return this.putServerProfile(line, payload).then(result => {
          if (result.ok && result.view?.profile) {
            serverProfiles.set(profileCacheKey(owner, line), { profile: result.view.profile, source: result.view.source || "personal" });
            this.profileVersion += 1;
            return true;
          }
          if (ep?.ElMessage) ep.ElMessage.warning("当前修改仅保存在本机：云端同步失败" + (result.error ? "（" + result.error + "）" : ""));
          return false;
        });
      },
      /** 切换 AI 工作台的业务线视角：每个业务线独立保存关注指标与达标配置，全部业务线使用基础配置 */
      setBusinessLine(line) {
        const next = D.normalizeLine(line);
        if (next === this.businessLine) return;
        this.businessLine = next;
        this.drawerOpen = false;
        this.followOpen = false;
        this.aiOpen = false;
        this.aiMessages = [];
        this.aiInput = "";
        this.aiContextMetricId = "";
        (this._aiTimers || []).forEach(timer => clearTimeout(timer));
        this._aiTimers = [];
        this.profile = loadProfileFor(this.ownerName, this.ownerUser, this.businessLine);
        if (!this.profile.followed.includes(this.chartMetricId)) this.chartMetricId = this.profile.followed[0];
        this.chartErrors.drawer = false;
        this.active = null;
        this.profileVersion += 1;
        this.syncProfilesForCurrentLine();
        this.$nextTick(() => this.scheduleRedraw());
      },
      setViewer(name) {
        const target = name || this.selfName;
        if (target !== this.selfName && this.availableMembers.every(user => user.name !== target)) {
          if (ep?.ElMessage) ep.ElMessage.warning("该成员不在你的管理范围内");
          return;
        }
        this.viewerName = target;
        this.viewerOpen = false;
        this.drawerOpen = false;
        this.followOpen = false;
        this.aiOpen = false;
        this.aiMessages = [];
        this.aiInput = "";
        this.aiContextMetricId = "";
        (this._aiTimers || []).forEach(timer => clearTimeout(timer));
        this._aiTimers = [];
        this.profile = loadProfileFor(target, state.users.find(user => user.name === target) || loginUser(), this.businessLine);
        this.ackMap = readStore("ack", {}, target);
        if (!this.profile.followed.includes(this.chartMetricId)) this.chartMetricId = this.profile.followed[0];
        this.chartErrors.drawer = false;
        this.active = null;
        this.profileVersion += 1;
        this.syncProfilesForCurrentLine();
        this.$nextTick(() => this.scheduleRedraw());
      },

      /* ===== AI 看板配置助手 ===== */
      suggestedTargetText(metric) {
        const target = metric.target;
        if (target === null || target === undefined) return "";
        if (String(metric.format || "").indexOf("percent") === 0) {
          return (target * 100).toFixed(metric.format === "percent1" ? 1 : 2) + "%";
        }
        if (metric.id === "orders") return String(Math.round(target * 1.08 / 100) * 100);
        return String(Number((target * 1.05).toFixed(2)));
      },
      aiWelcomeMessage(contextMetricId) {
        const context = contextMetricId ? this.effectiveMap[contextMetricId] : null;
        if (context) {
          const rules = context.rules || [];
          const suggestions = [];
          if (context.target !== null && context.target !== undefined) suggestions.push("达标值调到 " + this.suggestedTargetText(context));
          if (rules.length > 1) suggestions.push("改成 " + rules[1].label);
          if (rules.length > 2) suggestions.push("改成 " + rules[2].label);
          if (context.id !== "spend") suggestions.push("从看板移除");
          return { role: "assistant", text: "要修改「" + context.label + "」的什么？可以调达标值、换计算规则，或把它从看板移除。", suggestions: suggestions.slice(0, 4) };
        }
        return {
          role: "assistant",
          text: "你好，我是灵犀看板配置助手。指标、口径或目标都可以直接告诉我，我会先给出修改预览。",
          suggestions: ["把 ROI 达标值调到 2.30", "把 ROI 改成 订单金额 ÷ 消耗", "把首购转化率换成退单率", "加上客服投诉率"]
        };
      },
      openAiEdit(metricId) {
        if (!this.canEditCurrent) return;
        const contextId = metricId || "";
        const fromDetail = this.drawerOpen || Boolean(this.active);
        this.drawerOpen = false;
        this.followOpen = false;
        this.viewerOpen = false;
        const open = () => {
          this.aiContextMetricId = contextId;
          this.aiOpen = true;
          if (!this.aiMessages.length) this.aiMessages = [this.aiWelcomeMessage(contextId)];
          else if (contextId) this.aiMessages.push(this.aiWelcomeMessage(contextId));
          this.aiInput = "";
          this.$nextTick(() => {
            this.autoGrowAiInput();
            this.focusAiInput();
            this.scrollAiToBottom();
          });
        };
        if (fromDetail) {
          const timer = setTimeout(open, 240);
          this._aiTimers.push(timer);
        } else {
          open();
        }
      },
      clearAiContext() {
        this.aiContextMetricId = "";
        this.focusAiInput();
      },
      onAiClosed() {
        this.aiContextMetricId = "";
        this.aiInput = "";
        this.aiBusy = false;
        (this._aiTimers || []).forEach(timer => clearTimeout(timer));
        this._aiTimers = [];
      },
      scrollAiToBottom() {
        const el = this.$refs.aiScroll;
        if (el) el.scrollTop = el.scrollHeight;
      },
      focusAiInput() {
        const el = this.$refs.aiInput;
        if (el && typeof el.focus === "function") { try { el.focus(); } catch (error) { /* 忽略 */ } }
      },
      autoGrowAiInput() {
        const el = this.$refs.aiInput;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = Math.min(96, Math.max(24, el.scrollHeight)) + "px";
      },
      onAiKeydown(event) {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          this.sendAiMessage();
        }
      },
      sendAiMessage(preset) {
        if (this.aiBusy || this.aiHasPending || !this.canEditCurrent) return;
        const text = String(preset === undefined || preset === null ? this.aiInput : preset).trim();
        if (!text) return;
        if (preset === undefined || preset === null) {
          this.aiInput = "";
          this.$nextTick(() => this.autoGrowAiInput());
        }
        this.aiMessages.push({ role: "user", text });
        this.aiBusy = true;
        this.$nextTick(() => this.scrollAiToBottom());
        const timer = setTimeout(() => {
          this.aiBusy = false;
          let result;
          try {
            result = P.parseInstruction(text, {
              profile: this.profile,
              ownerName: this.ownerName,
              contextMetricId: this.aiContextMetricId,
              seed: P.profileSeedFor(this.ownerUser || this.selfUser),
              line: this.businessLine
            });
          } catch (error) {
            result = { ok: false, reply: "解析时出了点问题，可以换一种说法再试一次。" };
          }
          if (result.ok && result.proposal) this.aiMessages.push({ role: "assistant", text: result.reply, proposal: result.proposal, suggestions: result.suggestions || [] });
          else this.aiMessages.push({ role: "assistant", text: result.reply || "我没太理解这句话，可以换一种说法再试一次。", suggestions: result.suggestions || [] });
          this.$nextTick(() => this.scrollAiToBottom());
        }, 320);
        this._aiTimers.push(timer);
      },
      applyProposal(idx) {
        if (!this.canEditCurrent) return;
        const msg = this.aiMessages[idx];
        const proposal = msg && msg.proposal;
        if (!proposal || proposal.status !== "pending") return;
        const seed = P.profileSeedFor(this.selfUser || loginUser());
        const next = P.sanitizeProfile(proposal.nextProfile, seed);
        this.profile = next;
        this.persistProfile();
        if (!next.followed.includes(this.chartMetricId)) this.chartMetricId = next.followed[0];
        this.aiMessages.splice(idx, 1, { ...msg, proposal: { ...proposal, status: "applied" } });
        this.$nextTick(() => {
          this.renderAllCharts();
          this.scrollAiToBottom();
        });
        if (ep?.ElMessage) ep.ElMessage.success("已按新配置更新看板");
      },
      cancelProposal(idx) {
        if (!this.canEditCurrent) return;
        const msg = this.aiMessages[idx];
        const proposal = msg && msg.proposal;
        if (!proposal || proposal.status !== "pending") return;
        this.aiMessages.splice(idx, 1, { ...msg, proposal: { ...proposal, status: "cancelled" } });
        this.$nextTick(() => this.scrollAiToBottom());
      },

      /* ===== GPT-Vis 图表 ===== */
      chartColors() {
        const root = document.querySelector("#aiHomeView .pv-aihome") || this.$el;
        const styles = getComputedStyle(root);
        const pick = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
        return {
          mode: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
          bg: pick("--pv-ah-chart-bg", "#ffffff"),
          surface: pick("--pv-ah-chart-surface", "#ffffff"),
          text: pick("--pv-ah-chart-text", "#18181b"),
          axis: pick("--pv-ah-chart-axis", "#6b7280"),
          grid: pick("--pv-ah-chart-grid", "rgba(15, 23, 42, 0.07)"),
          line: pick("--pv-ah-chart-line", "#e5e7eb"),
          main: pick("--pv-ah-chart-main", "#0066ff"),
          prev: pick("--pv-ah-chart-prev", "#a1a1aa"),
          warn: pick("--pv-ah-chart-warn", "#f97316"),
          danger: pick("--pv-ah-chart-danger", "#e5484d"),
          good: pick("--pv-ah-chart-good", "#12b76a")
        };
      },
      chartTheme() {
        const c = this.chartColors();
        return {
          id: "observatory-ai-home-" + c.mode,
          label: "观星台 AI 主页",
          description: "与观星台 HeroUI 主题一致的浅色 / 深色图表主题",
          baseTheme: c.mode === "dark" ? "dark" : "light",
          tokens: {
            colorDefault: c.main,
            colorBackground: c.bg,
            colorSurface: c.surface,
            colorText: c.text,
            colorTextSecondary: c.axis,
            colorTextInverse: "#ffffff",
            colorStroke: c.line,
            colorPositive: c.good,
            colorNegative: c.danger,
            colorNeutral: c.axis,
            category10: [c.main, c.prev, c.warn, c.good, c.danger],
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
            fontSize: 12,
            lineHeight: 18,
            spacingSmall: 6,
            spacingMedium: 10,
            lineWidth: 1,
            radius: 8
          },
          style: {
            backgroundColor: c.bg,
            axis: {
              line: false,
              tick: false,
              grid: true,
              gridStroke: c.grid,
              gridLineWidth: 1,
              gridLineDash: [3, 3],
              labelFill: c.axis,
              labelFontSize: 11,
              labelSpacing: 8
            },
            legend: {
              itemLabelFill: c.axis,
              itemLabelFontSize: 12,
              itemLabelFontWeight: 500,
              itemMarkerSize: 14,
              itemSpacing: 6,
              rowPadding: 6
            },
            mark: {
              line: { lineWidth: 2.4, lineCap: "round", lineJoin: "round" },
              point: { size: 3, stroke: c.bg }
            },
            label: { fill: c.text, fontSize: 11, fontWeight: 500 }
          }
        };
      },
      destroyChart(key) {
        const charts = this._charts || (this._charts = {});
        const chart = charts[key];
        if (chart) {
          try { chart.destroy(); } catch (error) { /* 已销毁时忽略 */ }
          delete charts[key];
        }
        const refs = this.$refs || {};
        const el = key === "trend" ? refs.trendChart : key === "channel" ? refs.channelChart : refs.drawerChart;
        if (el) el.innerHTML = "";
      },
      drawGPTVis(key, el, config, height) {
        if (!el) return;
        const Ctor = window.GPTVis && window.GPTVis.GPTVis;
        if (!Ctor) {
          this.chartErrors[key] = true;
          return;
        }
        const width = Math.floor(el.clientWidth || 0);
        if (width < 40) return;
        this.destroyChart(key);
        try {
          const chart = new Ctor({ container: el, width, height, theme: this.chartTheme(), locale: "zh-CN", wrapper: false });
          chart.render(config);
          // 折线/面积图首次 render 会触发入场动画；同一实例再 render 一次直接画最终态，首屏不出现半截线。
          if (config.type === "line" || config.type === "area") chart.render(config);
          this._charts[key] = chart;
          this.chartErrors[key] = false;
        } catch (error) {
          this.chartErrors[key] = true;
          this.destroyChart(key);
          if (window.console && console.warn) console.warn("[AI 主页] GPT-Vis 图表渲染失败：" + key, error);
        }
      },
      trendConfig(metric, trend) {
        const colors = this.chartColors();
        const config = {
          type: "area",
          data: trend.labels.map((time, index) => ({ time, value: trend.current[index] })),
          tooltip: { format: metric.tooltipFormat },
          style: {
            palette: [colors.main],
            mark: { area: { fillOpacity: 0.2 }, line: { lineWidth: 2.4, lineCap: "round", lineJoin: "round" } }
          }
        };
        if (metric.axisFormat) config.axisYFormat = metric.axisFormat;
        // 日粒度均值型指标可直接画目标线（汇总型指标的目标是周合计，不能画到日走势上）
        if (metric.agg !== "sum" && metric.target !== null && metric.target !== undefined) {
          config.annotations = [{
            type: "target",
            target: metric.target,
            label: "目标 " + D.formatMetricValue(metric, metric.target),
            style: { stroke: colors.prev, lineWidth: 1.2, labelFill: colors.axis, labelFontSize: 11 }
          }];
        }
        return config;
      },
      channelConfig() {
        const colors = this.chartColors();
        const barWarn = colors.mode === "dark" ? colors.warn : "#b45309";
        const items = this.effectiveChannel;
        const groups = [];
        items.forEach(item => { if (groups.indexOf(item.group) < 0) groups.push(item.group); });
        const palette = groups.map(group => group === "低于目标" ? barWarn : colors.main);
        return {
          type: "bar",
          data: items.map(item => ({ category: item.category, value: item.value, group: item.group })),
          group: false,
          stack: false,
          tooltip: { format: ".2f" },
          label: { format: ".2f" },
          axisYFormat: ".2f",
          annotations: [{
            type: "target",
            target: this.channelTarget,
            label: "目标 " + this.channelTarget.toFixed(2),
            style: { stroke: colors.axis, lineWidth: 1, labelFill: colors.axis, labelFontSize: 11 }
          }],
          style: {
            palette,
            label: { fill: colors.mode === "dark" ? "#0b1220" : "#ffffff", fontSize: 12, fontWeight: 600 },
            mark: { interval: { radiusTopRight: 5, radiusBottomRight: 5 } }
          }
        };
      },
      renderTrendChart() {
        const metric = this.chartMetric;
        if (!metric) return;
        const trend = D.buildTrend(metric, this.range);
        const el = this.$refs.trendChart;
        this.drawGPTVis("trend", el, this.trendConfig(metric, trend), el && el.clientHeight > 100 ? el.clientHeight : 286);
      },
      renderChannelChart() {
        this.drawGPTVis("channel", this.$refs.channelChart, this.channelConfig(), 214);
      },
      renderAllCharts() {
        this.renderTrendChart();
        this.renderChannelChart();
      },
      renderDrawerChart() {
        if (!this.drawerOpen) return;
        const kind = this.activeKind;
        const el = this.$refs.drawerChart;
        if (kind === "metric" && this.drawerMetric && el) {
          const trend = D.buildMetricDrawerTrend(this.drawerMetric, this.drawerRange);
          this.drawGPTVis("drawer", el, this.trendConfig(this.drawerMetric, trend), 232);
          return;
        }
        if (kind === "issue" && this.drawerIssue && this.drawerIssue.chart && el) {
          const colors = this.chartColors();
          const built = D.buildIssueChart(this.drawerIssue, new Date());
          const chart = this.drawerIssue.chart;
          const actualColor = this.drawerIssue.tone === "info" ? colors.main : colors.warn;
          const config = {
            type: "line",
            data: built.data.filter(point => point.group === built.symbol),
            tooltip: { format: chart.format || ".2f" },
            annotations: [{
              type: "target",
              target: chart.compareValue,
              label: "",
              style: { stroke: colors.prev, lineWidth: 1.2, labelFill: colors.axis, labelFontSize: 11 }
            }],
            style: {
              palette: [actualColor],
              mark: { line: { lineWidth: 2.4 } }
            }
          };
          if (chart.axisFormat) config.axisYFormat = chart.axisFormat;
          this.drawGPTVis("drawer", el, config, 206);
          return;
        }
        this.destroyChart("drawer");
      },
      scheduleRedraw() {
        clearTimeout(this._redrawTimer);
        this._redrawTimer = setTimeout(() => {
          this.renderAllCharts();
          if (this.drawerOpen) this.renderDrawerChart();
        }, 140);
      },
      observeCharts() {
        if (typeof ResizeObserver === "undefined") return;
        if (this.resizeObserver) this.resizeObserver.disconnect();
        this.resizeObserver = new ResizeObserver(() => this.scheduleRedraw());
        [this.$refs.trendChart, this.$refs.channelChart].forEach(el => { if (el) this.resizeObserver.observe(el); });
      }
    }
  };

  mount("#aiHomeView", AiHomeApp, "ai-home");
})();
