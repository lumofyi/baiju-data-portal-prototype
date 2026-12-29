/**
 * 页面：星图集市（Data Atlas · 数据表与数据看板全景发现、智能推荐与飞书一键开权中心）
 * - 数据表视角：数据源实时同步自「表管理」（state.assets）
 * - 数据看板视角：数据源实时同步自「看板管理」（state.boards），支持查看可见成员名单与一键申权
 * - 统一支持自然语言需求搜索智能推荐、顶部批量勾选模式，以及飞书「数据小助手」一键审批与自动开权闭环。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    bridge, effectiveBoardNames, ep, groupOfUser, loginUser, mount, refreshTick, state
  } = window.PortalVue;
  const icon = window.PortalVue.aiUi?.icon || (() => "");

  const APV_STORE_KEY = () => `portalAtlasApprovals:${loginUser()?.name || "anon"}`;
  function readApprovals() { try { const obj = JSON.parse(localStorage.getItem(APV_STORE_KEY()) || "{}"); return obj && typeof obj === "object" ? obj : {}; } catch { return {}; } }
  function writeApprovals(obj) { try { localStorage.setItem(APV_STORE_KEY(), JSON.stringify(obj)); } catch { /* 忽略 */ } }

  const BIZ_ENRICH = {
    "广告计划日报表": {
      bizDesc: "最常用的投放效果核心宽表：按天汇总各媒体、账户、计划维度的广告消耗、曝光点击、激活注册与 CPA / ROI，一站式看清投放花钱效率。",
      scenarios: ["每日投放消耗复盘", "CPA 异常上涨归因", "分媒体 ROI 对比"],
      keywords: ["消耗", "花费", "投放", "媒体", "巨量", "广点通", "快手", "cpa", "roi", "点击", "曝光", "激活", "计划", "日报", "归因"],
      sampleQuestion: "帮我分析近 7 天各媒体的消耗趋势、CPA 和 ROI 变化"
    },
    "用户画像标签明细表": {
      bizDesc: "用户级全量画像与标签宽表：覆盖年龄、地域、设备、消费偏好、活跃分层等核心标签，专为精准人群圈选、用户分层洞察和外部营销触达设计。",
      scenarios: ["高价值人群包圈选", "用户分层与画像洞察", "存量促活定向分析"],
      keywords: ["用户", "画像", "标签", "人群", "人群包", "圈选", "存量", "分层", "活跃", "tag_value", "设备"],
      sampleQuestion: "帮我看看用户画像标签明细表里有哪些高价值消费分层标签？"
    },
    "RTA 请求小时监控表": {
      bizDesc: "广告实时竞价（RTA）接口小时级健康度监控表：记录各渠道每小时请求量、响应 P99 耗时、超时率与参竞率，用于快速定位投放掉量或接口抖动。",
      scenarios: ["RTA 超时与掉量排查", "小时级接口耗时巡检", "渠道参竞效率对比"],
      keywords: ["rta", "请求", "耗时", "超时", "监控", "接口", "小时", "参竞", "号卡", "抖动"],
      sampleQuestion: "近 24 小时 RTA 请求超时率和 P99 耗时有没有异常波动？"
    },
    "渠道归因明细": {
      bizDesc: "精细化渠道归因明细表：记录每次广告点击到激活、注册、首付的完整归因链路与归因窗口，是核对各渠道真实转化效果与防作弊排查的标准口径表。",
      scenarios: ["渠道真实转化核对", "跨媒体归因口径排查", "激活到付费漏斗分析"],
      keywords: ["渠道", "归因", "转化", "漏斗", "激活", "注册", "付费", "首付", "点击"],
      sampleQuestion: "近 7 天各渠道从点击、激活到付费的归因转化漏斗怎么样？"
    },
    "渠道维表": {
      bizDesc: "全站统一的媒体与推广渠道字典维表：维护渠道编码、渠道中文名、渠道分组与结算类型，用于多表关联统一渠道口径。",
      scenarios: ["渠道口径统一映射", "多表关联维表", "结算渠道分类查询"],
      keywords: ["渠道", "维表", "字典", "编码", "媒体", "分组", "口径"],
      sampleQuestion: "渠道维表里目前维护了哪些媒体分组和渠道口径？"
    },
    "产品维表": {
      bizDesc: "业务产品主数据维表：记录全站产品 ID、产品名称、所属业务线、上线状态与负责人，便于按产品线汇总经营与投放指标。",
      scenarios: ["按产品线汇总经营指标", "产品负责人查询", "新上线产品盘点"],
      keywords: ["产品", "维表", "业务线", "负责人", "号卡", "短剧", "权益"],
      sampleQuestion: "帮我列出产品维表里各业务线当前在投的产品清单"
    },
    "权益-账号维度消耗统计表": {
      bizDesc: "权益业务线专属的账号级消耗与自营 ROI 核算表：精细到投放人员、部门、账号维度的日消耗、签约率与回本表现。",
      scenarios: ["权益部门消耗与 ROI 复盘", "自营签约率下滑归因", "投手账号绩效核算"],
      keywords: ["权益", "账号", "自营", "签约", "签约率", "部门", "消耗", "roi", "回本"],
      sampleQuestion: "近 7 天权益业务线各部门的消耗和自营 ROI 表现如何？"
    }
  };

  const QUICK_INTENTS_TABLES = [
    { label: "查投放消耗与 CPA/ROI", query: "想看昨天各媒体和计划的消耗、CPA 和 ROI 趋势" },
    { label: "圈选用户画像人群", query: "想根据用户标签和活跃分层圈选高价值人群包" },
    { label: "排查渠道归因转化", query: "核对各渠道从点击、激活到付费的归因转化口径" },
    { label: "监控 RTA 接口耗时", query: "排查近 24 小时 RTA 请求超时率和耗时异常" }
  ];

  const QUICK_INTENTS_BOARDS = [
    { label: "存量经营大盘", query: "存量经营分析与全渠道收入大盘" },
    { label: "号卡订单与提单", query: "号卡订单数据和提单转化看板" },
    { label: "权益订单与消耗", query: "权益订单数据与自营消耗分析" },
    { label: "信息流财务对账", query: "信息流广告账户流水与财务对账看板" }
  ];

  function tokenize(text) {
    const raw = String(text || "").toLowerCase().trim();
    if (!raw) return [];
    const tokens = new Set();
    raw.split(/[\s,，。、？！?!；;：:/|+]+/).filter(Boolean).forEach(part => {
      tokens.add(part);
      if (/[\u4e00-\u9fa5]{3,}/.test(part)) {
        for (let i = 0; i < part.length - 1; i += 1) tokens.add(part.slice(i, i + 2));
      }
    });
    return [...tokens].filter(t => t.length >= 2 || /^[a-z0-9]+$/i.test(t));
  }

  function enrichAsset(asset) {
    const extra = BIZ_ENRICH[asset.cnName] || {};
    const fields = Array.isArray(asset.fields) ? asset.fields : [];
    const autoScenarios = [];
    if (asset.dimension) autoScenarios.push("公共维度关联");
    if (asset.bizLine) autoScenarios.push(`${asset.bizLine}业务分析`);
    if (fields.some(f => /cost|cpa|roi/i.test(f.name))) autoScenarios.push("投放与 ROI 复盘");
    if (fields.some(f => /user|tag|profile/i.test(f.name))) autoScenarios.push("用户画像分析");
    if (!autoScenarios.length) autoScenarios.push("日常查数与报表取数");

    return {
      ...asset,
      _kind: "table",
      _key: `table:${asset.cnName}`,
      bizDesc: extra.bizDesc || asset.desc || `${asset.cnName}（${asset.database}.${asset.table}），沉淀自 StarRocks 的标准化业务数据表。`,
      scenarios: extra.scenarios || autoScenarios,
      keywords: extra.keywords || [],
      sampleQuestion: extra.sampleQuestion || `帮我分析「${asset.cnName}」近 7 天的核心指标表现`,
      fields
    };
  }

  function scoreTableForQuery(item, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return { score: 0, pct: 0, reasons: [] };
    const tokens = tokenize(q);
    let score = 0;
    const hitFields = [];
    const hitScenarios = [];
    const nameLow = `${item.cnName} ${item.table} ${item.bizLine || ""}`.toLowerCase();
    const descLow = `${item.bizDesc} ${item.desc || ""}`.toLowerCase();

    if (nameLow.includes(q)) score += 60;
    if (descLow.includes(q)) score += 35;

    tokens.forEach(tok => {
      if (nameLow.includes(tok)) score += 18;
      if (descLow.includes(tok)) score += 10;
      if (item.keywords.some(k => k.toLowerCase().includes(tok) || tok.includes(k.toLowerCase()))) score += 16;
      item.scenarios.forEach(sc => {
        if (sc.toLowerCase().includes(tok) && !hitScenarios.includes(sc)) { score += 14; hitScenarios.push(sc); }
      });
      item.fields.forEach(f => {
        const fText = `${f.name || ""} ${f.comment || ""} ${f.remark || ""}`.toLowerCase();
        if (fText.includes(tok)) {
          score += 9;
          const label = f.comment ? `${f.comment}(${f.name})` : f.name;
          if (!hitFields.includes(label)) hitFields.push(label);
        }
      });
    });

    const reasons = [];
    if (hitScenarios.length) reasons.push(`匹配场景：${hitScenarios.slice(0, 2).join("、")}`);
    if (hitFields.length) reasons.push(`命中字段：${hitFields.slice(0, 3).join("、")}`);
    if (!reasons.length && score > 0) reasons.push("匹配表描述与业务域关键词");
    const pct = score > 0 ? Math.min(99, Math.max(62, Math.round(58 + score * 0.48))) : 0;
    return { score, pct, reasons };
  }

  function scoreBoardForQuery(board, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return { score: 0, pct: 0, reasons: [] };
    const tokens = tokenize(q);
    let score = 0;
    const text = `${board.name} ${board.category || ""} ${board.desc || ""} ${board.owner || ""}`.toLowerCase();
    if (text.includes(q)) score += 60;
    tokens.forEach(tok => {
      if ((board.name || "").toLowerCase().includes(tok)) score += 22;
      if ((board.category || "").toLowerCase().includes(tok)) score += 14;
      if ((board.desc || "").toLowerCase().includes(tok)) score += 10;
    });
    const reasons = score > 0 ? [`匹配分类「${board.category || "综合大盘"}」与看板主题`] : [];
    const pct = score > 0 ? Math.min(99, Math.max(64, Math.round(60 + score * 0.52))) : 0;
    return { score, pct, reasons };
  }

  const TableMapApp = {
    template: `
      <el-config-provider :locale="locale">
        <div class="tm-page" data-test="table-map">
          <!-- 顶部紧凑标题与资产视角切换（去掉多余间隙） -->
          <section class="tm-hero is-compact">
            <div class="tm-hero-top">
              <div>
                <div class="tm-title-row">
                  <h1>星图集市</h1>
                  <div class="tm-kind-tabs" role="tablist" aria-label="资产类型切换" data-test="tm-kind-tabs">
                    <button type="button" :class="{ active: activeTab === 'tables' }" @click="switchTab('tables')">
                      <span class="ai-ico" v-html="icon('database')"></span>
                      <span>数据表</span>
                      <em>{{ allTables.length }}</em>
                    </button>
                    <button type="button" :class="{ active: activeTab === 'boards' }" @click="switchTab('boards')">
                      <span class="ai-ico" v-html="icon('trend')"></span>
                      <span>数据看板</span>
                      <em>{{ allBoards.length }}</em>
                    </button>
                  </div>
                </div>
              </div>
              <div class="pv-hub-mode-seg" role="tablist" aria-label="权限态预览切换" data-test="tm-perm-preview">
                <button type="button" :class="{ active: previewMode === 'real' }" @click="previewMode = 'real'">当前账号权限</button>
                <button type="button" :class="{ active: previewMode === 'demo_locked' }" @click="previewMode = 'demo_locked'">演示：部分未开通</button>
              </div>
            </div>
          </section>

          <!-- 智能推荐命中横幅 -->
          <div v-if="query.trim()" class="tm-rec-banner" data-test="tm-rec-banner">
            <span class="tm-rec-ico" v-html="icon('spark')"></span>
            <div class="tm-rec-text">
              <strong>已为你匹配到 {{ currentDisplayList.length }} {{ activeTab === 'tables' ? '张相关数据表' : '张相关数据看板' }}</strong>
              <span v-if="currentDisplayList.length">已按匹配度排序，优先推荐「{{ activeTab === 'tables' ? currentDisplayList[0].cnName : currentDisplayList[0].name }}」（匹配度 {{ currentDisplayList[0]._match.pct }}%）</span>
              <span v-else>暂未找到高度匹配的结果，可尝试换个关键词或切换「数据表 / 数据看板」视图</span>
            </div>
            <button type="button" class="tm-rec-reset" @click="query = ''">清除筛选</button>
          </div>

          <!-- 筛选工具条（业务线/分类 + 批量审批 + 我有权限/没有权限） -->
          <div class="tm-toolbar">
            <div class="tm-filter-group">
              <button type="button" class="tm-filter-pill" :class="{ active: categoryFilter === '全部' }" @click="categoryFilter = '全部'">{{ activeTab === 'tables' ? '全部业务线' : '全部分类' }} <em>{{ currentAllList.length }}</em></button>
              <button v-for="cat in currentCategories" :key="cat" type="button" class="tm-filter-pill" :class="{ active: categoryFilter === cat }" @click="categoryFilter = cat">{{ cat }}</button>
              <span class="tm-toolbar-sep" aria-hidden="true"></span>
              <button v-if="!batchMode && currentLockedTotal > 0" type="button" class="tm-batch-toggle" data-test="tm-batch-toggle" @click="enterBatchMode">
                <span class="tm-batch-box" aria-hidden="true"></span>
                <span>批量申请权限</span>
              </button>
              <div v-if="batchMode" class="tm-batch-bar" data-test="tm-batch-bar">
                <button type="button" class="tm-batch-sub-btn" @click="toggleSelectAllLocked">{{ allLockedSelected ? '取消全选' : ('全选本页未开通 (' + selectableLockedItems.length + ')') }}</button>
                <button type="button" class="tm-btn is-primary" :disabled="!selectedKeys.length" data-test="tm-batch-submit" @click="openBatchApproval">
                  <img class="pv-feishu-ico" src="assets/feishu-icon.svg?v=20261201a" alt="" />
                  <span>一键发起飞书审批 ({{ selectedKeys.length }})</span>
                </button>
                <button type="button" class="tm-batch-sub-btn" @click="exitBatchMode">取消</button>
              </div>
            </div>
            <div class="tm-toolbar-right">
              <div class="tm-perm-tabs" data-test="tm-perm-tabs">
                <button type="button" :class="{ active: permFilter === 'all' }" @click="permFilter = 'all'">全部</button>
                <button type="button" :class="{ active: permFilter === 'unlocked' }" @click="permFilter = 'unlocked'">我有权限 ({{ currentUnlockedTotal }})</button>
                <button type="button" :class="{ active: permFilter === 'locked' }" @click="permFilter = 'locked'">没有权限 ({{ currentLockedTotal }})</button>
              </div>
            </div>
          </div>

          <!-- 智能需求搜索推荐：置于卡片网格之前、文档流内，避免悬浮底栏遮挡卡片 -->
          <div class="tm-floating-dock" data-test="tm-floating-dock">
            <div class="tm-floating-intents">
              <button v-for="intent in currentQuickIntents" :key="intent.label" type="button" class="tm-intent-chip" :class="{ active: query === intent.query }" @click="query = intent.query">{{ intent.label }}</button>
            </div>
            <div class="tm-search-box is-floating" :class="{ active: !!query.trim() }">
              <span class="tm-search-ico" v-html="icon('spark')"></span>
              <input
                v-model="query"
                type="text"
                :placeholder="activeTab === 'tables' ? '输入业务需求或指标，如：昨天巨量各计划的消耗与 CPA，智能推荐合适数据表…' : '输入想看的看板主题，如：存量经营分析、号卡订单、财务对账，智能推荐看板…'"
                aria-label="按业务需求搜索并推荐"
                data-test="tm-search-input"
              />
              <button v-if="query" type="button" class="tm-search-clear" aria-label="清空需求" @click="query = ''"><span v-html="icon('close')"></span></button>
              <button type="button" class="tm-search-btn" @click="focusResults">智能推荐</button>
            </div>
          </div>

          <!-- 视角 A：数据表卡片网格（分页展示） -->
          <div v-if="activeTab === 'tables'" class="tm-grid" data-test="tm-grid">
            <article
              v-for="item in pagedTables"
              :key="item._key"
              class="tm-card"
              :class="{
                'is-unlocked': item._unlocked,
                'is-locked': !item._unlocked && !item._pending,
                'is-pending': !item._unlocked && item._pending,
                'is-recommended': item._match.score > 0 && item._match.pct >= 72,
                'is-batch-selected': batchMode && selectedKeys.includes(item._key)
              }"
              :data-test="'tm-card-' + item.cnName"
              @click="onItemClick(item)"
            >
              <div class="tm-card-head">
                <div class="tm-card-title-wrap">
                  <label v-if="batchMode && !item._unlocked && !item._pending" class="tm-card-check" @click.stop>
                    <input type="checkbox" :checked="selectedKeys.includes(item._key)" @change="toggleSelectKey(item._key)" />
                  </label>
                  <span v-else class="tm-card-icon" v-html="icon('database')"></span>
                  <div class="tm-card-titles">
                    <div class="tm-card-name-line">
                      <h3>{{ item.cnName }}</h3>
                      <span v-if="item.bizLine" class="tm-biz-tag">{{ item.bizLine }}</span>
                    </div>
                    <code class="tm-table-code" :title="item.database + '.' + item.table">{{ item.database }}.{{ item.table }}</code>
                  </div>
                </div>
                <div class="tm-card-badges">
                  <span v-if="item._match.score > 0" class="tm-match-badge">推荐 {{ item._match.pct }}%</span>
                  <span v-if="item._unlocked" class="pv-hub-status is-unlocked"><i class="pv-hub-dot"></i>已开通</span>
                  <span v-else-if="item._pending" class="pv-hub-status is-pending"><i class="pv-hub-dot"></i>审批中</span>
                  <span v-else class="pv-hub-status is-locked">未开通</span>
                </div>
              </div>
              <div v-if="item._match.score > 0 && item._match.reasons.length" class="tm-match-reason">
                <span v-html="icon('spark')"></span>
                <span>{{ item._match.reasons.join(' · ') }}</span>
              </div>
              <p class="tm-card-desc">{{ item.bizDesc }}</p>
              <div class="tm-scenario-chips">
                <span v-for="sc in item.scenarios.slice(0, 3)" :key="sc" class="tm-scenario-chip">{{ sc }}</span>
              </div>
              <div class="tm-card-foot" @click.stop>
                <div class="tm-card-meta"><span>{{ item.owner || '数据团队' }} · {{ item.fields.length }} 个字段</span></div>
                <div class="tm-card-actions">
                  <template v-if="item._unlocked">
                    <button type="button" class="tm-btn is-primary" @click="askAiWithTable(item)">AI 查此表 →</button>
                  </template>
                  <template v-else-if="item._pending">
                    <button type="button" class="tm-btn is-pending" @click="openApproval([item])">审批中</button>
                    <button type="button" class="tm-btn is-approve-sim" data-test="tm-sim-approve" @click="simulateApproveItems([item])">模拟通过</button>
                  </template>
                  <template v-else>
                    <button v-if="!batchMode" type="button" class="tm-btn is-feishu" :data-test="'tm-apply-' + item.cnName" @click="openApproval([item])">
                      <img class="pv-feishu-ico" src="assets/feishu-icon.svg?v=20261201a" alt="" />
                      <span>申请权限</span>
                    </button>
                    <span v-else class="tm-batch-hint">{{ selectedKeys.includes(item._key) ? '已勾选' : '点击勾选' }}</span>
                  </template>
                </div>
              </div>
            </article>
            <el-empty v-if="!displayTables.length" description="没有匹配的数据表，请调整业务线或搜索关键词"></el-empty>
          </div>

          <!-- 视角 B：数据看板卡片网格（分页展示） -->
          <div v-else class="tm-grid" data-test="tm-boards-grid">
            <article
              v-for="board in pagedBoards"
              :key="board._key"
              class="tm-card"
              :class="{
                'is-unlocked': board._unlocked,
                'is-locked': !board._unlocked && !board._pending,
                'is-pending': !board._unlocked && board._pending,
                'is-recommended': board._match.score > 0 && board._match.pct >= 72,
                'is-batch-selected': batchMode && selectedKeys.includes(board._key)
              }"
              :data-test="'tm-board-' + board.name"
              @click="onItemClick(board)"
            >
              <div class="tm-card-head">
                <div class="tm-card-title-wrap">
                  <label v-if="batchMode && !board._unlocked && !board._pending" class="tm-card-check" @click.stop>
                    <input type="checkbox" :checked="selectedKeys.includes(board._key)" @change="toggleSelectKey(board._key)" />
                  </label>
                  <span v-else class="tm-card-icon" v-html="icon('trend')"></span>
                  <div class="tm-card-titles">
                    <div class="tm-card-name-line">
                      <h3>{{ board.name }}</h3>
                      <span v-if="board.category" class="tm-biz-tag">{{ board.category }}</span>
                    </div>
                    <span class="tm-table-code">Quick BI · {{ board.viewers.length }} 人可查看</span>
                  </div>
                </div>
                <div class="tm-card-badges">
                  <span v-if="board._match.score > 0" class="tm-match-badge">推荐 {{ board._match.pct }}%</span>
                  <span v-if="board._unlocked" class="pv-hub-status is-unlocked"><i class="pv-hub-dot"></i>已开通</span>
                  <span v-else-if="board._pending" class="pv-hub-status is-pending"><i class="pv-hub-dot"></i>审批中</span>
                  <span v-else class="pv-hub-status is-locked">未开通</span>
                </div>
              </div>
              <div v-if="board._match.score > 0 && board._match.reasons.length" class="tm-match-reason">
                <span v-html="icon('spark')"></span>
                <span>{{ board._match.reasons.join(' · ') }}</span>
              </div>
              <p class="tm-card-desc">{{ board.desc || ('用于「' + (board.category || '业务经营') + '」核心指标追踪与可视化大盘分析，支持按行级权限安全查看。') }}</p>
              <div class="tm-scenario-chips">
                <span class="tm-scenario-chip">{{ board.category || '经营大盘' }}</span>
                <span class="tm-scenario-chip">可见成员 {{ board.viewers.length }} 人</span>
              </div>
              <div class="tm-card-foot" @click.stop>
                <div class="tm-card-meta"><span>负责人：{{ board.owner || '数据团队' }}</span></div>
                <div class="tm-card-actions">
                  <template v-if="board._unlocked">
                    <button type="button" class="tm-btn is-primary" @click="openBoard(board)">打开看板 →</button>
                  </template>
                  <template v-else-if="board._pending">
                    <button type="button" class="tm-btn is-pending" @click="openApproval([board])">审批中</button>
                    <button type="button" class="tm-btn is-approve-sim" @click="simulateApproveItems([board])">模拟通过</button>
                  </template>
                  <template v-else>
                    <button v-if="!batchMode" type="button" class="tm-btn is-feishu" @click="openApproval([board])">
                      <img class="pv-feishu-ico" src="assets/feishu-icon.svg?v=20261201a" alt="" />
                      <span>申请权限</span>
                    </button>
                    <span v-else class="tm-batch-hint">{{ selectedKeys.includes(board._key) ? '已勾选' : '点击勾选' }}</span>
                  </template>
                </div>
              </div>
            </article>
            <el-empty v-if="!displayBoards.length" description="没有匹配的数据看板，请调整分类或搜索关键词"></el-empty>
          </div>

          <!-- 分页条 -->
          <div v-if="currentDisplayList.length > pageSize || currentPage > 1" class="tm-pagination" data-test="tm-pagination">
            <span class="tm-page-stat">共 {{ currentDisplayList.length }} 项 · 第 {{ currentPage }} / {{ totalPages }} 页</span>
            <el-pagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              :page-sizes="[12, 24, 48]"
              :total="currentDisplayList.length"
              layout="sizes, prev, pager, next"
              background
              small
            />
          </div>

          <!-- 详情抽屉（数据表：字段字典；数据看板：可见成员名单） -->
          <el-drawer v-model="detailOpen" direction="rtl" size="540px" :close-on-click-modal="true" append-to-body class="tm-detail-drawer" data-test="tm-detail-drawer">
            <template #header>
              <div v-if="detailItem" class="tm-drawer-head">
                <div>
                  <div class="tm-card-name-line">
                    <h3>{{ detailItem._kind === 'board' ? detailItem.name : detailItem.cnName }}</h3>
                    <span v-if="detailItem.bizLine || detailItem.category" class="tm-biz-tag">{{ detailItem.bizLine || detailItem.category }}</span>
                    <span v-if="detailItem._unlocked" class="pv-hub-status is-unlocked"><i class="pv-hub-dot"></i>已开通</span>
                    <span v-else-if="detailItem._pending" class="pv-hub-status is-pending"><i class="pv-hub-dot"></i>审批中</span>
                    <span v-else class="pv-hub-status is-locked">未开通</span>
                  </div>
                  <code class="tm-table-code">{{ detailItem._kind === 'board' ? ('Quick BI 看板 · ' + (detailItem.quickBiId || '')) : (detailItem.database + '.' + detailItem.table) }}</code>
                </div>
              </div>
            </template>
            <div v-if="detailItem && detailItem._kind === 'table'" class="tm-drawer-body">
              <div class="tm-drawer-section">
                <h4>业务表解读</h4>
                <p class="tm-drawer-desc">{{ detailItem.bizDesc }}</p>
                <div class="tm-drawer-meta-grid">
                  <div><span>数据源</span><strong>{{ detailItem.source || 'StarRocks' }}</strong></div>
                  <div><span>负责人</span><strong>{{ detailItem.owner || '数据团队' }}</strong></div>
                  <div><span>更新频率</span><strong>{{ detailItem.nextSync || '每日更新' }}</strong></div>
                  <div><span>最近同步</span><strong>{{ detailItem.lastSync || '正常' }}</strong></div>
                </div>
              </div>
              <div class="tm-drawer-section">
                <h4>典型使用场景</h4>
                <div class="tm-scenario-chips">
                  <span v-for="sc in detailItem.scenarios" :key="sc" class="tm-scenario-chip">{{ sc }}</span>
                </div>
              </div>
              <div class="tm-drawer-section">
                <div class="tm-drawer-fields-head">
                  <h4>字段说明字典（共 {{ detailItem.fields.length }} 个）</h4>
                  <input v-model="detailFieldKeyword" type="text" class="tm-field-search" placeholder="搜字段名或业务口径…" />
                </div>
                <div class="tm-drawer-field-list">
                  <div v-for="f in filteredDetailFields" :key="f.name" class="tm-drawer-field-row">
                    <div class="tm-drawer-field-top">
                      <strong>{{ f.comment || f.name }}</strong>
                      <code>{{ f.name }}</code>
                      <span class="tm-field-type">{{ f.type }}</span>
                    </div>
                    <p>{{ f.remark || '标准业务字段，可直接用于维度筛选或指标统计。' }}</p>
                  </div>
                </div>
              </div>
            </div>
            <div v-else-if="detailItem && detailItem._kind === 'board'" class="tm-drawer-body">
              <div class="tm-drawer-section">
                <h4>看板说明</h4>
                <p class="tm-drawer-desc">{{ detailItem.desc || ('用于「' + (detailItem.category || '业务经营') + '」核心指标可视化分析，支持按行级权限安全查看。') }}</p>
                <div class="tm-drawer-meta-grid">
                  <div><span>所属分类</span><strong>{{ detailItem.category || '经营大盘' }}</strong></div>
                  <div><span>看板负责人</span><strong>{{ detailItem.owner || '数据团队' }}</strong></div>
                  <div><span>可见成员数</span><strong>{{ detailItem.viewers.length }} 人</strong></div>
                  <div><span>看板状态</span><strong>{{ detailItem.status || '已上线' }}</strong></div>
                </div>
              </div>
              <div class="tm-drawer-section">
                <h4>当前可查看此看板的人员（{{ detailItem.viewers.length }} 人）</h4>
                <div class="tm-viewer-list">
                  <div v-for="u in detailItem.viewers.slice(0, 30)" :key="u.feishu || u.name" class="tm-viewer-row">
                    <span class="tm-viewer-avatar">{{ (u.name || '?').slice(0, 1) }}</span>
                    <div class="tm-viewer-info">
                      <strong>{{ u.name }}</strong>
                      <span>{{ u.dept || '未挂部门' }}</span>
                    </div>
                    <span class="tm-viewer-group">{{ u.group || '默认组' }}</span>
                  </div>
                </div>
              </div>
            </div>
            <template #footer>
              <div v-if="detailItem" class="tm-drawer-footer">
                <el-button @click="detailOpen = false">关闭</el-button>
                <el-button v-if="detailItem._unlocked && detailItem._kind === 'table'" type="primary" @click="askAiWithTable(detailItem)">去灵犀智析 @ 此表提问 →</el-button>
                <el-button v-else-if="detailItem._unlocked && detailItem._kind === 'board'" type="primary" @click="openBoard(detailItem)">打开看板 →</el-button>
                <el-button v-else-if="detailItem._pending" type="success" @click="simulateApproveItems([detailItem])">模拟飞书审批通过（自动开权）</el-button>
                <el-button v-else type="primary" @click="openApproval([detailItem])">通过飞书「数据小助手」一键申请</el-button>
              </div>
            </template>
          </el-drawer>

          <!-- 飞书·数据小助手 一键权限审批弹窗（同时支持数据表与数据看板） -->
          <el-dialog v-model="approvalOpen" width="560px" append-to-body class="pv-approval-dialog" data-test="tm-approval-dialog">
            <template #header>
              <div class="pv-apv-head">
                <span class="pv-apv-feishu-badge"><img src="assets/feishu-icon.svg?v=20261201a" alt="" /></span>
                <div>
                  <strong>飞书 · 数据小助手 一键申请{{ approvalKind === 'board' ? '看板' : '数据表' }}权限</strong>
                  <span>提交后自动发起飞书审批单，负责人同意后系统自动开通对应查看与分析权限</span>
                </div>
              </div>
            </template>
            <div class="pv-apv-body">
              <div class="pv-apv-meta">
                <div><span>申请人</span><strong>{{ userName }}</strong></div>
                <div><span>飞书身份</span><code>{{ userFeishuId }}</code></div>
                <div><span>申请数量</span><strong>{{ approvalItems.length }} 张{{ approvalKind === 'board' ? '看板' : '数据表' }}</strong></div>
              </div>
              <el-form label-position="top">
                <el-form-item :label="'本次申请开通的' + (approvalKind === 'board' ? '数据看板' : '数据表')">
                  <div class="tm-apv-table-list">
                    <span v-for="t in approvalItems" :key="t._key" class="tm-apv-table-pill">
                      <span v-html="icon(approvalKind === 'board' ? 'trend' : 'database')"></span>
                      <b>{{ approvalKind === 'board' ? t.name : t.cnName }}</b>
                      <small>审批人：{{ t.owner || '数据管理员' }}</small>
                    </span>
                  </div>
                </el-form-item>
                <div class="ai-schedule-form-row">
                  <el-form-item :label="approvalKind === 'board' ? '访问级别' : '字段权限范围'">
                    <el-select v-model="approvalForm.fieldScope" style="width:100%">
                      <el-option v-if="approvalKind === 'board'" label="查看看板与下钻明细" value="查看看板与下钻明细"></el-option>
                      <el-option v-if="approvalKind === 'board'" label="仅查看汇总大盘" value="仅查看汇总大盘"></el-option>
                      <el-option v-if="approvalKind !== 'board'" label="全部业务字段（含明细查询）" value="全部业务字段"></el-option>
                      <el-option v-if="approvalKind !== 'board'" label="仅聚合指标字段（脱敏模式）" value="仅聚合指标字段"></el-option>
                    </el-select>
                  </el-form-item>
                  <el-form-item label="权限有效期">
                    <el-select v-model="approvalForm.duration" style="width:100%">
                      <el-option label="长期有效" value="长期有效"></el-option>
                      <el-option label="90 天" value="90 天"></el-option>
                      <el-option label="30 天" value="30 天"></el-option>
                    </el-select>
                  </el-form-item>
                </div>
                <el-form-item label="业务使用场景与申请理由">
                  <el-input v-model="approvalForm.reason" type="textarea" :rows="3" placeholder="说明日常分析需求，帮助负责人快速审批…"></el-input>
                </el-form-item>
              </el-form>
              <div class="pv-apv-flow">
                <div class="pv-apv-flow-title">自动化闭环流程（内置飞书项目「数据小助手」）</div>
                <div class="pv-apv-flow-steps">
                  <span><b>1</b> 飞书一键发起审批</span>
                  <i>→</i>
                  <span><b>2</b> 负责人飞书卡片同意</span>
                  <i>→</i>
                  <span><b>3</b> 回调自动写入权限组并生效</span>
                </div>
              </div>
            </div>
            <template #footer>
              <div class="pv-apv-footer">
                <span class="pv-apv-api-hint">飞书审批 API：<code>POST /open-apis/approval/v4/instances</code></span>
                <div class="pv-apv-footer-btns">
                  <el-button @click="approvalOpen = false">取消</el-button>
                  <el-button type="primary" :loading="approvalSubmitting" @click="submitApproval">一键提交飞书审批</el-button>
                </div>
              </div>
            </template>
          </el-dialog>
        </div>
      </el-config-provider>
    `,
    data: () => ({
      activeTab: "tables",
      query: "",
      categoryFilter: "全部",
      permFilter: "all",
      previewMode: "demo_locked",
      currentPage: 1,
      pageSize: 12,
      approvals: readApprovals(),
      demoUnlocked: {},
      batchMode: false,
      selectedKeys: [],
      detailOpen: false,
      detailKey: "",
      detailFieldKeyword: "",
      approvalOpen: false,
      approvalItems: [],
      approvalSubmitting: false,
      approvalForm: { fieldScope: "全部业务字段", duration: "长期有效", reason: "" }
    }),
    computed: {
      userName() { refreshTick.value; return loginUser()?.name || "曾祥竞"; },
      userFeishuId() { refreshTick.value; return loginUser()?.feishu || "ou_feishu_current"; },
      myGroupTableSet() {
        refreshTick.value;
        const me = loginUser();
        const grp = typeof groupOfUser === "function" ? groupOfUser(me) : null;
        return new Set(grp?.tables || ["全部数据表"]);
      },
      myBoardSet() {
        refreshTick.value;
        try { return effectiveBoardNames(loginUser()); } catch { return new Set(); }
      },
      allTables() {
        refreshTick.value;
        const assets = (state.assets || []).filter(item => item.serviceStatus !== "停用");
        const demoLockedSet = new Set(assets.filter((_, idx) => idx % 2 === 1).map(a => a.cnName));
        const hasAll = this.myGroupTableSet.has("全部数据表");
        return assets.map(raw => {
          const item = enrichAsset(raw);
          const realUnlocked = hasAll || this.myGroupTableSet.has(item.cnName);
          const lockedByDemo = this.previewMode === "demo_locked" && demoLockedSet.has(item.cnName) && !this.demoUnlocked[item._key];
          const unlocked = realUnlocked && !lockedByDemo;
          const apv = this.approvals[item._key];
          const match = scoreTableForQuery(item, this.activeTab === "tables" ? this.query : "");
          return { ...item, _unlocked: unlocked, _pending: !unlocked && Boolean(apv), _approval: apv || null, _match: match };
        });
      },
      allBoards() {
        refreshTick.value;
        const boards = (state.boards || []).filter(b => b.status === "已上线");
        const demoLockedSet = new Set(boards.filter((_, idx) => idx % 3 === 1).map(b => b.name));
        const activeUsers = (state.users || []).filter(u => u.status !== "已停用");
        return boards.map(raw => {
          const key = `board:${raw.name}`;
          const realUnlocked = this.myBoardSet.has(raw.name);
          const lockedByDemo = this.previewMode === "demo_locked" && demoLockedSet.has(raw.name) && !this.demoUnlocked[key];
          const unlocked = realUnlocked && !lockedByDemo;
          const apv = this.approvals[key];
          const match = scoreBoardForQuery(raw, this.activeTab === "boards" ? this.query : "");
          const viewers = activeUsers.filter(u => {
            try { return effectiveBoardNames(u).has(raw.name); } catch { return false; }
          });
          return { ...raw, _kind: "board", _key: key, viewers, _unlocked: unlocked, _pending: !unlocked && Boolean(apv), _approval: apv || null, _match: match };
        });
      },
      currentQuickIntents() {
        return this.activeTab === "boards" ? QUICK_INTENTS_BOARDS : QUICK_INTENTS_TABLES;
      },
      currentAllList() {
        return this.activeTab === "boards" ? this.allBoards : this.allTables;
      },
      currentCategories() {
        const list = this.currentAllList.map(item => (this.activeTab === "boards" ? item.category : item.bizLine)).filter(Boolean);
        return [...new Set(list)].slice(0, 8);
      },
      currentUnlockedTotal() {
        return this.currentAllList.filter(item => item._unlocked).length;
      },
      currentLockedTotal() {
        return this.currentAllList.filter(item => !item._unlocked).length;
      },
      displayTables() {
        const hasQ = Boolean(this.query.trim());
        return this.allTables
          .filter(item => {
            if (this.categoryFilter !== "全部" && item.bizLine !== this.categoryFilter) return false;
            if (this.permFilter === "unlocked" && !item._unlocked) return false;
            if (this.permFilter === "locked" && item._unlocked) return false;
            if (hasQ && item._match.score <= 0) return false;
            return true;
          })
          .sort((a, b) => (hasQ ? b._match.score - a._match.score : 0));
      },
      displayBoards() {
        const hasQ = Boolean(this.query.trim());
        return this.allBoards
          .filter(item => {
            if (this.categoryFilter !== "全部" && item.category !== this.categoryFilter) return false;
            if (this.permFilter === "unlocked" && !item._unlocked) return false;
            if (this.permFilter === "locked" && item._unlocked) return false;
            if (hasQ && item._match.score <= 0) return false;
            return true;
          })
          .sort((a, b) => (hasQ ? b._match.score - a._match.score : 0));
      },
      currentDisplayList() {
        return this.activeTab === "boards" ? this.displayBoards : this.displayTables;
      },
      totalPages() {
        return Math.max(1, Math.ceil(this.currentDisplayList.length / this.pageSize));
      },
      pagedTables() {
        const start = (this.currentPage - 1) * this.pageSize;
        return this.displayTables.slice(start, start + this.pageSize);
      },
      pagedBoards() {
        const start = (this.currentPage - 1) * this.pageSize;
        return this.displayBoards.slice(start, start + this.pageSize);
      },
      currentPagedList() {
        return this.activeTab === "boards" ? this.pagedBoards : this.pagedTables;
      },
      selectableLockedItems() {
        return this.currentPagedList.filter(item => !item._unlocked && !item._pending);
      },
      allLockedSelected() {
        return this.selectableLockedItems.length > 0 && this.selectableLockedItems.every(item => this.selectedKeys.includes(item._key));
      },
      detailItem() {
        if (!this.detailKey) return null;
        return [...this.allTables, ...this.allBoards].find(item => item._key === this.detailKey) || null;
      },
      filteredDetailFields() {
        if (!this.detailItem || this.detailItem._kind !== "table") return [];
        const kw = this.detailFieldKeyword.trim().toLowerCase();
        return this.detailItem.fields.filter(f => !kw || `${f.name} ${f.comment || ""} ${f.remark || ""}`.toLowerCase().includes(kw));
      },
      approvalKind() {
        return this.approvalItems[0]?._kind || "table";
      }
    },
    watch: {
      query() { this.currentPage = 1; },
      categoryFilter() { this.currentPage = 1; },
      permFilter() { this.currentPage = 1; },
      pageSize() { this.currentPage = 1; }
    },
    mounted() {
      window.openTableMapTab = tab => {
        if (tab === "boards" || tab === "tables") this.switchTab(tab);
      };
    },
    methods: {
      icon,
      switchTab(tab) {
        this.activeTab = tab;
        this.categoryFilter = "全部";
        this.permFilter = "all";
        this.query = "";
        this.batchMode = false;
        this.selectedKeys = [];
      },
      focusResults() {
        if (!this.query.trim()) this.query = this.currentQuickIntents[0].query;
      },
      onItemClick(item) {
        if (this.batchMode && !item._unlocked && !item._pending) {
          this.toggleSelectKey(item._key);
          return;
        }
        this.detailKey = item._key;
        this.detailFieldKeyword = "";
        this.detailOpen = true;
      },
      enterBatchMode() {
        this.batchMode = true;
        this.selectedKeys = [];
      },
      exitBatchMode() {
        this.batchMode = false;
        this.selectedKeys = [];
      },
      toggleSelectKey(key) {
        const idx = this.selectedKeys.indexOf(key);
        if (idx >= 0) this.selectedKeys.splice(idx, 1);
        else this.selectedKeys.push(key);
      },
      toggleSelectAllLocked() {
        this.selectedKeys = this.allLockedSelected ? [] : this.selectableLockedItems.map(item => item._key);
      },
      openBatchApproval() {
        const list = this.currentAllList.filter(item => this.selectedKeys.includes(item._key) && !item._unlocked);
        if (list.length) this.openApproval(list);
      },
      openApproval(items) {
        this.approvalItems = items;
        const isBoard = items[0]?._kind === "board";
        const names = items.map(t => `「${isBoard ? t.name : t.cnName}」`).join("、");
        const firstApv = items[0]?._approval;
        this.approvalForm = {
          fieldScope: firstApv?.fieldScope || (isBoard ? "查看看板与下钻明细" : "全部业务字段"),
          duration: firstApv?.duration || "长期有效",
          reason: firstApv?.reason || `日常业务分析需要访问 ${names}，申请开通对应${isBoard ? "看板查看" : "数据表查询与 AI 分析"}权限。`
        };
        this.approvalOpen = true;
      },
      submitApproval() {
        if (!this.approvalItems.length) return;
        this.approvalSubmitting = true;
        const prefix = this.approvalKind === "board" ? "FS-BRD" : "FS-TBL";
        const instanceId = `${prefix}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(Math.floor(1000 + Math.random() * 9000))}`;
        setTimeout(() => {
          const next = { ...this.approvals };
          this.approvalItems.forEach(item => {
            next[item._key] = {
              id: instanceId,
              kind: item._kind,
              fieldScope: this.approvalForm.fieldScope,
              duration: this.approvalForm.duration,
              reason: this.approvalForm.reason,
              createdAt: new Date().toLocaleString("zh-CN", { hour12: false })
            };
          });
          this.approvals = next;
          writeApprovals(next);
          this.selectedKeys = this.selectedKeys.filter(k => !this.approvalItems.some(t => t._key === k));
          if (!this.selectedKeys.length) this.batchMode = false;
          this.approvalSubmitting = false;
          this.approvalOpen = false;
          ep?.ElMessage?.success(`已通过飞书「数据小助手」提交审批（单号 ${instanceId}），审批通过后将自动开权`);
        }, 320);
      },
      simulateApproveItems(items) {
        const nextUnlocked = { ...this.demoUnlocked };
        const nextApv = { ...this.approvals };
        const me = loginUser();
        const myGroup = typeof groupOfUser === "function" ? groupOfUser(me) : null;
        items.forEach(item => {
          nextUnlocked[item._key] = true;
          delete nextApv[item._key];
          if (item._kind === "table" && myGroup && Array.isArray(myGroup.tables) && !myGroup.tables.includes("全部数据表") && !myGroup.tables.includes(item.cnName)) {
            myGroup.tables.push(item.cnName);
          }
          if (item._kind === "board" && myGroup && Array.isArray(myGroup.boards) && !myGroup.boards.includes("全部看板") && !myGroup.boards.includes(item.name)) {
            myGroup.boards.push(item.name);
          }
        });
        this.demoUnlocked = nextUnlocked;
        this.approvals = nextApv;
        writeApprovals(nextApv);
        refreshTick.value += 1;
        const label = items.map(t => `「${t._kind === "board" ? t.name : t.cnName}」`).join("、");
        ep?.ElMessage?.success(`飞书审批已通过！已自动为你开通 ${label} 权限`);
      },
      askAiWithTable(item) {
        this.detailOpen = false;
        bridge.setPage("灵犀智析");
        const runFill = () => {
          const chat = window.analysisWorkbenchVueApi;
          if (!chat) return;
          chat.newSession?.();
          this.$nextTick(() => {
            chat.input = `@${item.cnName} ${item.sampleQuestion}`;
            chat.$refs?.inputBox?.focus?.();
          });
        };
        const maybePromise = window.PortalVue?.ensurePageMounted?.("灵犀智析");
        if (maybePromise && typeof maybePromise.then === "function") maybePromise.then(() => this.$nextTick(runFill));
        else runFill();
      },
      openBoard(board) {
        this.detailOpen = false;
        const idx = (state.boards || []).findIndex(b => b.name === board.name);
        if (idx >= 0 && typeof bridge.openQuickBi === "function") bridge.openQuickBi(idx);
        else bridge.setPage("数据看板");
      }
    }
  };

  mount("#tableMapView", TableMapApp, "tableMap");
})();
