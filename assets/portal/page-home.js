/**
 * 页面：工作台（默认个人首页）
 * 结构：
 *  1. 顶部问候 + 一句话问 AI
 *  2. 四大功能解锁大卡片（数据看板 / 灵犀智析 / 数仓表目录 / 看板权限中心）：
 *     - 已授权：高亮解锁态，展示实时数据摘要，点击直达对应功能
 *     - 未授权：柔雾锁定态，引导通过内置飞书项目「数据小助手」一键发起权限审批
 *  3. 下方常看看板快捷预览（0 个看板时显示空态说明，1+ 个看板直接打开）
 * 依赖 core.js（window.PortalVue）与 board-view.js（BoardView）。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    boardSync, bridge, canViewMenu, effectiveBoardNames, ep,
    loginUser, mount, permissionTables, refreshTick, state, track
  } = window.PortalVue;
  const icon = window.PortalVue.aiUi?.icon || (() => "");

  /* 切换条最多直接显示几个看板；总数不超过 TAB_ALL 时全部平铺 */
  const TAB_LIMIT = 6;
  const TAB_ALL = 8;
  const RECENT_MAX = 12;

  const storeKey = name => `portalHome:${name}:${loginUser()?.name || "anon"}`;
  function readRecent() { try { const list = JSON.parse(localStorage.getItem(storeKey("recent")) || "[]"); return Array.isArray(list) ? list : []; } catch (error) { return []; } }
  function writeRecent(list) { try { localStorage.setItem(storeKey("recent"), JSON.stringify(list.slice(0, RECENT_MAX))); } catch (error) { /* 无存储时忽略 */ } }
  function readApprovals() { try { const obj = JSON.parse(localStorage.getItem(storeKey("approvals")) || "{}"); return obj && typeof obj === "object" ? obj : {}; } catch { return {}; } }
  function writeApprovals(obj) { try { localStorage.setItem(storeKey("approvals"), JSON.stringify(obj)); } catch { /* 无存储时忽略 */ } }

  /** 排序：收藏在前，然后按最近看过的先后，其余保持原顺序 */
  function orderBoards(boards, favorites, recent) {
    const rank = board => {
      const r = recent.indexOf(board.quickBiId);
      return [favorites.has(board.quickBiId) ? 0 : 1, r < 0 ? Infinity : r];
    };
    return boards.map((board, index) => ({ board, index, rank: rank(board) }))
      .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.index - b.index)
      .map(item => item.board);
  }

  function greeting(hour) {
    if (hour < 6) return "夜深了";
    if (hour < 11) return "早上好";
    if (hour < 13) return "中午好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  /** 推荐问法跟着当前看板走；没有看板时给通用问法 */
  function suggestionsFor(board) {
    if (!board) return ["昨天整体消耗和转化怎么样？", "近 7 天哪个渠道 ROI 最低？", "我能分析哪些数据表？", "帮我查一下某个指标的口径"];
    return [`「${board.name}」昨天表现怎么样？`, "近 7 天哪个渠道 ROI 最低？", "最近消耗为什么有波动？"];
  }

  /** 按告警分类映射语义色调，仅用于克制的小圆点与淡底徽标 */
  function alertTone(category) {
    if (category === "账号安全") return "danger";
    if (category === "数据外发") return "warn";
    if (category === "数据质量") return "info";
    if (category === "业务波动") return "purple";
    return "neutral";
  }

  /** 简化时间戳，让列表更易扫读 */
  function formatAlertTime(time) {
    const raw = String(time || "").trim();
    if (!raw || raw === "—") return "—";
    const match = raw.match(/(\d{2}-\d{2})\s+(\d{2}:\d{2})/);
    return match ? `${match[1]} ${match[2]}` : raw;
  }

  const HomeApp = {
    components: { BoardView: window.PortalVue.BoardView },
    template: `
      <el-config-provider :locale="locale">
        <div class="pv-home" data-test="home">
          <header class="pv-home-hero pv-home-hero-featured">
            <div class="pv-home-greet">
              <h1>{{ hello }}，{{ userName }}</h1>
              <p>一站式直达核心数据能力；有任何数据问题，直接在下方问灵犀智析。</p>
            </div>
            <form class="pv-home-ask" data-test="home-ask" @submit.prevent="ask()">
              <span class="pv-home-ask-icon" v-html="iconSpark"></span>
              <input v-model="question" type="text" :placeholder="'向灵犀智析提问，例如：' + suggestions[0]" aria-label="向灵犀智析提问" />
              <button type="submit" class="pv-home-ask-send" :disabled="!question.trim()" aria-label="发送到灵犀智析" v-html="iconSend"></button>
            </form>
            <div class="pv-home-suggest">
              <button v-for="item in suggestions" :key="item" type="button" class="pv-home-chip" data-test="home-suggest" @click="ask(item)">{{ item }}</button>
            </div>
          </header>

          <section
            v-if="alertBannerVisible"
            class="pv-home-alert-bar"
            :class="latestAlertEvent ? 'is-active' : 'is-calm'"
            data-test="home-alert-bar"
          >
            <div class="pv-hab-main" @click="scrollToAlerts">
              <span class="pv-hab-dot" :class="latestAlertEvent ? ('is-' + latestAlertEvent.tone) : 'is-ok'"></span>
              <strong class="pv-hab-title">{{ latestAlertEvent ? '告警动态' : '运行平稳' }}</strong>
              <template v-if="latestAlertEvent">
                <span class="pv-hab-summary">
                  近 7 天共触发 <b>{{ alertStats.total7d }}</b> 次 · 最新：{{ latestAlertEvent.ruleName }}（{{ formatAlertTime(latestAlertEvent.time) }}）
                </span>
                <div class="pv-hab-tags">
                  <span
                    v-for="cat in alertStats.categories.slice(0, 3)"
                    :key="cat.name"
                    class="pv-hab-tag"
                    :class="'is-' + cat.tone"
                  >{{ cat.name }} {{ cat.count }}</span>
                </div>
              </template>
              <span v-else class="pv-hab-summary">
                {{ canManageAlerts ? ('已启用 ' + alertStats.enabledRules + ' 条监控规则，近 7 天暂无异常触发') : '当前暂无与你相关的异常告警' }}
              </span>
            </div>
            <div class="pv-hab-actions">
              <button v-if="latestAlertEvent" type="button" class="pv-hab-btn" @click="scrollToAlerts">查看明细</button>
              <button v-if="canManageAlerts" type="button" class="pv-hab-link" @click="goAlertCenter">管理告警 →</button>
            </div>
          </section>

          <section class="pv-home-hub" data-test="home-hub">
            <div class="pv-home-hub-head">
              <div class="pv-home-hub-title">
                <h2>核心能力工作台</h2>
                <span>已解锁 {{ unlockedCount }} / {{ hubCards.length }} 项能力 · 未开通项支持通过飞书「数据小助手」一键发起审批</span>
              </div>
              <div class="pv-hub-mode-seg" role="tablist" aria-label="权限态预览切换" data-test="home-perm-preview">
                <button type="button" :class="{ active: previewMode === 'real' }" @click="previewMode = 'real'">当前账号权限</button>
                <button type="button" :class="{ active: previewMode === 'demo_locked' }" @click="previewMode = 'demo_locked'">演示：未授权审批态</button>
              </div>
            </div>

            <div class="pv-hub-grid">
              <article
                v-for="card in hubCards"
                :key="card.id"
                class="pv-hub-card"
                :class="{ 'is-unlocked': card.unlocked, 'is-locked': !card.unlocked && !card.pending, 'is-pending': !card.unlocked && card.pending }"
                :data-test="'hub-card-' + card.id"
                @click="onCardClick(card)"
              >
                <div class="pv-hub-card-visual">
                  <img :src="card.bgImage" alt="" loading="lazy" />
                  <div class="pv-hub-card-top">
                    <span class="pv-hub-card-icon" v-html="card.iconHtml"></span>
                    <span v-if="card.unlocked" class="pv-hub-status is-unlocked"><i class="pv-hub-dot"></i>已解锁</span>
                    <span v-else-if="card.pending" class="pv-hub-status is-pending"><i class="pv-hub-dot"></i>审批中</span>
                    <span v-else class="pv-hub-status is-locked">未开通</span>
                  </div>
                </div>

                <div class="pv-hub-card-content">
                  <div class="pv-hub-card-main">
                    <div class="pv-hub-card-name-row">
                      <h3>{{ card.title }}</h3>
                      <span v-if="card.subtitle" class="pv-hub-card-sub">{{ card.subtitle }}</span>
                    </div>
                    <p class="pv-hub-card-desc">{{ card.desc }}</p>
                  </div>

                  <div class="pv-hub-card-metric">
                    <strong>{{ card.unlocked ? card.metricValue : (card.pending ? '飞书审批流转中' : '暂未获得授权') }}</strong>
                    <span>{{ card.unlocked ? card.metricLabel : (card.pending ? ('单号：' + card.approvalId) : card.lockHint) }}</span>
                  </div>

                  <div v-if="card.tags && card.tags.length" class="pv-hub-card-tags">
                    <span v-for="tag in card.tags" :key="tag">{{ tag }}</span>
                  </div>

                  <div class="pv-hub-card-foot" @click.stop>
                    <button v-if="card.unlocked" type="button" class="pv-hub-cta is-primary" @click="enterCard(card)">
                      <span>{{ card.ctaText }}</span>
                      <span class="pv-hub-cta-arrow">→</span>
                    </button>
                    <button v-else-if="card.alwaysBrowse" type="button" class="pv-hub-cta is-feishu" :data-test="'hub-apply-' + card.id" @click="enterCard(card)">
                      <img class="pv-feishu-ico" src="assets/feishu-icon.svg?v=20261201a" alt="" />
                      <span>{{ card.browseApplyText || '查看所有表地图并申请' }}</span>
                      <span class="pv-hub-cta-arrow">→</span>
                    </button>
                    <template v-else-if="card.pending">
                      <button type="button" class="pv-hub-cta is-pending-btn" @click="openApprovalModal(card)">查看审批单</button>
                      <button type="button" class="pv-hub-cta is-sim-btn" @click="simulateApprove(card)">模拟通过</button>
                    </template>
                    <button v-else type="button" class="pv-hub-cta is-feishu" :data-test="'hub-apply-' + card.id" @click="openApprovalModal(card)">
                      <img class="pv-feishu-ico" src="assets/feishu-icon.svg?v=20261201a" alt="" />
                      <span>数据小助手一键审批</span>
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <section class="pv-home-alerts" id="homeAlertsSection" data-test="home-alerts">
            <div class="pv-ha-head">
              <div class="pv-ha-title">
                <h2>最近告警动态</h2>
                <span>{{ canManageAlerts ? '同步自「数据告警」规则，点击右侧可一键交由灵犀智析归因' : '仅展示与你本人相关的登录安全与业务提醒' }}</span>
              </div>
              <div class="pv-ha-tools">
                <div class="pv-ha-tabs" role="tablist" aria-label="按告警分类筛选">
                  <button
                    v-for="tab in alertFilterTabs"
                    :key="tab"
                    type="button"
                    class="pv-ha-tab"
                    :class="{ active: alertCategory === tab }"
                    @click="alertCategory = tab"
                  >{{ tab }}</button>
                </div>
                <button v-if="canManageAlerts" type="button" class="pv-ha-manage" @click="goAlertCenter">进入告警管理 →</button>
              </div>
            </div>

            <div class="pv-ha-grid">
              <div class="pv-ha-list-card">
                <template v-if="filteredAlertEvents.length">
                  <article
                    v-for="item in filteredAlertEvents"
                    :key="item.id"
                    class="pv-ha-row"
                    data-test="home-alert-row"
                  >
                    <span class="pv-ha-dot" :class="'is-' + item.tone"></span>
                    <div class="pv-ha-row-time">{{ formatAlertTime(item.time) }}</div>
                    <div class="pv-ha-row-body">
                      <div class="pv-ha-row-top">
                        <strong>{{ item.ruleName }}</strong>
                        <span class="pv-ha-cat" :class="'is-' + item.tone">{{ item.category }}</span>
                        <span class="pv-ha-status">{{ item.status }}</span>
                      </div>
                      <p class="pv-ha-row-desc">{{ item.summary }}</p>
                    </div>
                    <div class="pv-ha-row-actions">
                      <button type="button" class="pv-ha-ai-btn" @click="askAlert(item)">
                        <span class="pv-ha-ai-ico" v-html="iconSpark"></span>
                        <span>问 AI 归因</span>
                      </button>
                    </div>
                  </article>
                </template>
                <div v-else class="pv-ha-empty">
                  <span class="pv-ha-empty-dot"></span>
                  <div>
                    <strong>{{ alertCategory === '全部' ? '暂无告警触发记录' : ('「' + alertCategory + '」暂无最近触发记录') }}</strong>
                    <p>{{ canManageAlerts ? '规则触发后将自动同步到这里，也可前往「数据告警」配置新的监控规则。' : '当前运行正常，如收到飞书告警卡片也可直接在这里回顾。' }}</p>
                  </div>
                </div>
              </div>

              <aside class="pv-ha-side-card">
                <div class="pv-ha-side-title">告警概览</div>
                <div class="pv-ha-kpis">
                  <div class="pv-ha-kpi">
                    <strong>{{ alertStats.enabledRules }}</strong>
                    <span>启用规则</span>
                  </div>
                  <div class="pv-ha-kpi">
                    <strong class="is-accent">{{ alertStats.total7d }}</strong>
                    <span>近 7 天触发</span>
                  </div>
                </div>
                <div class="pv-ha-dist">
                  <div class="pv-ha-dist-title">规则分类分布</div>
                  <template v-if="alertStats.categories.length">
                    <div v-for="cat in alertStats.categories" :key="cat.name" class="pv-ha-dist-row">
                      <div class="pv-ha-dist-meta">
                        <span><i class="pv-ha-mini-dot" :class="'is-' + cat.tone"></i>{{ cat.name }}</span>
                        <strong>{{ cat.count }} 条</strong>
                      </div>
                      <div class="pv-ha-dist-bar">
                        <span :class="'is-' + cat.tone" :style="{ width: cat.percent + '%' }"></span>
                      </div>
                    </div>
                  </template>
                  <p v-else class="pv-ha-dist-empty">暂无已启用的监控规则</p>
                </div>
                <div v-if="canManageAlerts" class="pv-ha-side-foot">
                  <button type="button" class="pv-hub-cta is-primary" @click="goAlertCenter">
                    <span>管理告警规则</span>
                    <span class="pv-hub-cta-arrow">→</span>
                  </button>
                </div>
              </aside>
            </div>
          </section>

          <div class="pv-home-board-hidden" hidden>
            <template v-if="current">
              <nav v-if="boards.length > 1" class="pv-home-tabs" aria-label="切换看板" data-test="home-tabs">
                <div class="pv-home-tab-list">
                  <button v-for="board in tabBoards" :key="board.quickBiId" type="button" class="pv-home-tab" :class="{active: board.quickBiId === current.quickBiId}" :title="board.category + ' · ' + board.name" data-test="home-tab" @click="select(board)">
                    <span v-if="isFavorite(board)" class="pv-home-tab-star" aria-label="已收藏">★</span>{{ board.name }}
                  </button>
                  <el-popover v-if="moreBoards.length" placement="bottom-start" trigger="click" :width="320" popper-class="pv-home-more-pop" v-model:visible="moreOpen">
                    <template #reference>
                      <button type="button" class="pv-home-tab more" :class="{active: inMore}" data-test="home-more">{{ inMore ? current.name : '全部看板' }}<em>{{ moreBoards.length }}</em><span class="pv-home-caret">⌄</span></button>
                    </template>
                    <el-input v-model="moreKeyword" size="small" clearable placeholder="搜索看板"></el-input>
                    <div class="pv-home-more-list">
                      <div v-for="group in moreGroups" :key="group.category" class="pv-home-more-group">
                        <div class="pv-home-more-title">{{ group.category }}</div>
                        <button v-for="board in group.items" :key="board.quickBiId" type="button" class="pv-home-more-item" :class="{active: board.quickBiId === current.quickBiId}" @click="select(board); moreOpen=false">{{ board.name }}</button>
                      </div>
                      <p v-if="!moreGroups.length" class="pv-home-more-empty">没有匹配的看板</p>
                    </div>
                  </el-popover>
                </div>
                <div class="pv-home-tab-actions">
                  <button type="button" class="pv-home-link" :class="{on: isFavorite(current)}" data-test="home-favorite" @click="toggleFavorite(current)">{{ isFavorite(current) ? '★ 已收藏' : '☆ 收藏' }}</button>
                </div>
              </nav>
              <board-view :key="current.quickBiId" :board="current"></board-view>
            </template>

            <section v-else class="pv-home-empty" data-test="home-empty">
              <span class="pv-home-empty-icon" v-html="iconGrid"></span>
              <div><strong>还没有可查看的看板</strong><p>看板权限由所在部门的管理员开通，开通后常看的看板会直接显示在这里。AI 只会用你有权限的数据回答。</p></div>
            </section>
          </div>

          <el-dialog v-model="approvalDialog" width="540px" append-to-body class="pv-approval-dialog" data-test="home-approval-dialog">
            <template #header>
              <div class="pv-apv-head">
                <span class="pv-apv-feishu-badge"><img src="assets/feishu-icon.svg?v=20261201a" alt="" /></span>
                <div>
                  <strong>飞书 · 数据小助手 一键权限审批</strong>
                  <span>自动带入飞书身份并发起原生审批单，通过后自动解锁工作台能力</span>
                </div>
              </div>
            </template>
            <div v-if="approvalTarget" class="pv-apv-body">
              <div class="pv-apv-meta">
                <div><span>申请人</span><strong>{{ userName }}（{{ userDept }}）</strong></div>
                <div><span>飞书身份</span><code>{{ userFeishuId }}</code></div>
                <div><span>申请能力</span><strong>{{ approvalTarget.title }}</strong></div>
              </div>
              <el-form label-position="top" class="pv-apv-form">
                <el-form-item label="申请访问范围（可多选）">
                  <div class="pv-apv-scopes">
                    <button
                      v-for="sc in approvalTarget.applyScopes"
                      :key="sc"
                      type="button"
                      class="pv-apv-scope-chip"
                      :class="{ active: approvalForm.scopes.includes(sc) }"
                      @click="toggleApprovalScope(sc)"
                    >{{ sc }}</button>
                  </div>
                </el-form-item>
                <el-form-item label="申请用途说明">
                  <el-input v-model="approvalForm.reason" type="textarea" :rows="3" placeholder="简述业务场景与需要的数据范围，便于审批人快速通过…"></el-input>
                </el-form-item>
              </el-form>
              <div class="pv-apv-flow">
                <div class="pv-apv-flow-title">审批流转路径（由「数据小助手」自动推送飞书卡片）</div>
                <div class="pv-apv-flow-steps">
                  <span><b>1</b> 飞书一键提单</span>
                  <i>→</i>
                  <span><b>2</b> 直属主管 / 数据管理员审批</span>
                  <i>→</i>
                  <span><b>3</b> 回调自动写入权限组并解锁</span>
                </div>
              </div>
            </div>
            <template #footer>
              <div class="pv-apv-footer">
                <span class="pv-apv-api-hint">对接接口：<code>POST /open-apis/approval/v4/instances</code></span>
                <div class="pv-apv-footer-btns">
                  <el-button @click="approvalDialog = false">取消</el-button>
                  <el-button type="primary" :loading="approvalSubmitting" @click="submitFeishuApproval">一键发起飞书审批</el-button>
                </div>
              </div>
            </template>
          </el-dialog>
        </div>
      </el-config-provider>
    `,
    data: () => ({
      question: "",
      currentId: "",
      recent: readRecent(),
      moreOpen: false,
      moreKeyword: "",
      hour: new Date().getHours(),
      previewMode: "real",
      approvals: readApprovals(),
      demoUnlocked: {},
      approvalDialog: false,
      approvalTarget: null,
      approvalSubmitting: false,
      approvalForm: { scopes: [], reason: "" },
      alertTick: 0,
      alertCategory: "全部"
    }),
    computed: {
      userName() { refreshTick.value; return loginUser()?.name || ""; },
      userDept() { refreshTick.value; return loginUser()?.dept || "数据平台部"; },
      userFeishuId() { refreshTick.value; return loginUser()?.feishu || "ou_feishu_current"; },
      hello() { return greeting(this.hour); },
      iconSpark: () => icon("spark"),
      iconSend: () => icon("send"),
      iconGrid: () => icon("grid"),
      /** 本人能看的已上线看板，按收藏 → 最近 → 其他排好 */
      boards() {
        refreshTick.value;
        const allowed = effectiveBoardNames(loginUser());
        const online = state.boards.filter(board => board.status === "已上线" && allowed.has(board.name));
        return orderBoards(online, state.favorites, this.recent);
      },
      myTableCount() {
        refreshTick.value;
        try { return (permissionTables ? permissionTables(loginUser()) : []).length; } catch { return state.assets?.length || 0; }
      },
      totalTableCount() {
        refreshTick.value;
        return state.assets?.length || 0;
      },
      onlineBoardCount() {
        refreshTick.value;
        return (state.boards || []).filter(b => b.status === "已上线").length;
      },
      hubCards() {
        refreshTick.value;
        const demoLockIds = new Set(["tables", "board-perm"]);
        const isLockedByDemo = id => this.previewMode === "demo_locked" && demoLockIds.has(id) && !this.demoUnlocked[id];
        const checkMenu = menu => (typeof canViewMenu === "function" ? canViewMenu(menu) : true);
        const mk = item => {
          const unlocked = item.realUnlocked && !isLockedByDemo(item.id);
          const apv = this.approvals[item.id];
          return {
            ...item,
            unlocked,
            pending: !unlocked && Boolean(apv),
            approvalId: apv?.id || ""
          };
        };
        return [
          mk({
            id: "boards",
            title: "数据看板",
            subtitle: "Quick BI",
            bgImage: "assets/hub-card-boards.png?v=20261215p",
            desc: "查看日常经营、投放与转化大盘，支持按收藏与最近访问快速切换。",
            page: "数据看板",
            iconHtml: icon("trend") || icon("grid"),
            realUnlocked: checkMenu("数据看板") && this.boards.length > 0,
            metricValue: `${this.boards.length} 张`,
            metricLabel: "已授权可查看看板",
            lockHint: "需开通「数据看板」查看权限",
            tags: this.boards.slice(0, 2).map(b => b.name),
            ctaText: "进入数据看板",
            applyScopes: ["大盘经营看板", "渠道投放日报", "产品 ROI 看板", "财务对账看板"]
          }),
          mk({
            id: "ai",
            title: "灵犀智析",
            subtitle: "AI 分析",
            bgImage: "assets/hub-card-ai.png?v=20261215p",
            desc: "自然语言查数、复杂问题分步归因、一键沉淀报告与定时推送飞书群。",
            page: "灵犀智析",
            iconHtml: icon("spark"),
            realUnlocked: checkMenu("灵犀智析"),
            metricValue: `${this.myTableCount} 张表`,
            metricLabel: "AI 可安全检索范围",
            lockHint: "需开通「灵犀智析」AI 分析权限",
            tags: ["智能查数", "步骤拆解", "定时推送"],
            ctaText: "开始 AI 对话分析",
            applyScopes: ["灵犀智析基础对话", "复杂归因与报告生成", "定时分析任务推送"]
          }),
          mk({
            id: "tables",
            title: "星图集市",
            subtitle: "Data Atlas · 数据表",
            bgImage: "assets/hub-card-tables.png?v=20261215p",
            desc: "按业务需求智能推荐合适数据表，查看通俗表解读、字段口径并支持飞书一键开权。",
            page: "星图集市",
            atlasTab: "tables",
            alwaysBrowse: true,
            browseApplyText: "进入星图集市挑表申请",
            iconHtml: icon("database"),
            realUnlocked: checkMenu("星图集市") || checkMenu("表管理") || this.myTableCount > 0,
            metricValue: `${this.myTableCount} / ${Math.max(this.totalTableCount, this.myTableCount)}`,
            metricLabel: "已授权 / 总数据表",
            lockHint: `可浏览全部 ${Math.max(this.totalTableCount, this.myTableCount)} 张表，按需勾选发起飞书审批`,
            tags: ["智能推荐表", "字段业务口径", "飞书一键开权"],
            ctaText: "进入星图集市找表",
            applyScopes: ["广告计划日报表", "渠道归因明细", "用户画像标签明细表", "权益-账号维度消耗统计表"]
          }),
          mk({
            id: "board-perm",
            title: "看板权限中心",
            subtitle: "星图集市 · 看看板",
            bgImage: "assets/hub-card-perm.png?v=20261215p",
            desc: "浏览全部已上线看板、查看每张看板有哪些人能看，未开通支持飞书一键申请。",
            page: "星图集市",
            atlasTab: "boards",
            alwaysBrowse: true,
            browseApplyText: "浏览全部看板并申请",
            iconHtml: icon("shield-check") || icon("layers"),
            realUnlocked: checkMenu("看板管理"),
            metricValue: `${this.onlineBoardCount} 张`,
            metricLabel: "已上线看板 · 可查可见人",
            lockHint: `可浏览全部 ${this.onlineBoardCount} 张看板，一键发起飞书审批`,
            tags: ["我的看板权限", "可见成员名单", "一键申权"],
            ctaText: "查看看板与可见人",
            applyScopes: ["查看本人已授权看板清单", "查看看板可见人员名单", "看板协作者权限管理"]
          })
        ];
      },
      unlockedCount() {
        return this.hubCards.filter(card => card.unlocked).length;
      },
      current() { return this.boards.find(board => board.quickBiId === this.currentId) || this.boards[0] || null; },
      tabBoards() { return this.boards.length <= TAB_ALL ? this.boards : this.boards.slice(0, TAB_LIMIT); },
      moreBoards() { return this.boards.length <= TAB_ALL ? [] : this.boards.slice(TAB_LIMIT); },
      inMore() { return !!this.current && this.moreBoards.some(board => board.quickBiId === this.current.quickBiId); },
      moreGroups() {
        const keyword = this.moreKeyword.trim().toLowerCase();
        const list = this.moreBoards.filter(board => !keyword || `${board.category} ${board.name}`.toLowerCase().includes(keyword));
        const groups = new Map();
        list.forEach(board => { if (!groups.has(board.category)) groups.set(board.category, []); groups.get(board.category).push(board); });
        return [...groups].map(([category, items]) => ({ category, items }));
      },
      suggestions() { return suggestionsFor(this.current); },
      canManageAlerts() {
        refreshTick.value;
        return typeof canViewMenu === "function" ? canViewMenu("数据告警") : true;
      },
      rawAlerts() {
        this.alertTick;
        refreshTick.value;
        const list = window.PortalVue?.alertHelpers?.getAlerts?.();
        if (Array.isArray(list)) return list;
        /* 多文件按需加载模式下，page-alert-management.js 未下载前先用轻量本地摘要 + 持久化规则兜底 */
        let saved = [];
        try { saved = JSON.parse(localStorage.getItem("portal-alert-rules") || "[]"); } catch (error) { saved = []; }
        const fallback = [
          { id: "AL20260901001", name: "用户工作时间非公司环境登陆", category: "账号安全", owner: "曾祥竞", requester: "曾祥竞", channel: { users: ["曾祥竞"] }, enabled: true, lastTriggered: "2026-09-15 10:24", recent7dCount: 12, history: [{ time: "2026-09-15 10:24", summary: "曾祥竞 工作时间从非公司环境登陆（广东省深圳市），已推送「数据安全告警群」", status: "已推送" }] },
          { id: "AL20260901002", name: "用户工作时间异地登陆", category: "账号安全", owner: "曾祥竞", requester: "黄佩贤", channel: { users: ["曾祥竞"] }, enabled: true, lastTriggered: "2026-09-15 09:12", recent7dCount: 7, history: [{ time: "2026-09-15 09:12", summary: "黄佩贤 工作时间异地登陆（广东省深圳市），已推送「数据安全告警群」", status: "已推送" }] },
          { id: "AL20260901003", name: "用户新设备登陆", category: "账号安全", owner: "黄佩贤", requester: "李雨航", channel: { users: ["黄佩贤"] }, enabled: true, lastTriggered: "2026-09-14 20:31", recent7dCount: 4, history: [{ time: "2026-09-14 20:31", summary: "林金维 在新设备 DEV-8f3c21a9 登陆（广东省广州市），已推送「数据安全告警群」", status: "已推送" }] },
          { id: "AL20260901004", name: "用户微信环境登陆", category: "账号安全", owner: "李雨航", requester: "谭嘉颖", channel: { users: ["李雨航"] }, enabled: true, lastTriggered: "2026-09-13 18:55", recent7dCount: 3, history: [{ time: "2026-09-13 18:55", summary: "王鑫宇 从微信内置浏览器登陆（广东省广州市），已推送「数据安全告警群」", status: "已推送" }] },
          { id: "AL20260901005", name: "用户今日多设备登陆", category: "账号安全", owner: "曾祥竞", requester: "曾祥竞", channel: { users: ["曾祥竞"] }, enabled: true, lastTriggered: "2026-09-15 11:40", recent7dCount: 2, history: [{ time: "2026-09-15 11:40", summary: "谭嘉颖 今日已在 2 台设备登陆（最近登陆 11:40），已推送「数据安全告警群」", status: "已推送" }] }
        ];
        return [...saved, ...fallback];
      },
      scopedAlerts() {
        const user = this.userName;
        const enabled = this.rawAlerts.filter(item => item && item.enabled);
        if (this.canManageAlerts) return enabled;
        return enabled.filter(item => {
          const users = item.channel?.users || [];
          const hitHistory = (item.history || []).some(h => user && String(h.summary || "").includes(user));
          return item.owner === user || item.requester === user || users.includes(user) || hitHistory;
        });
      },
      alertEvents() {
        const user = this.userName;
        const events = [];
        this.scopedAlerts.forEach(rule => {
          const history = Array.isArray(rule.history) ? rule.history : [];
          history.forEach((entry, index) => {
            if (!this.canManageAlerts && user && rule.owner !== user && rule.requester !== user && !(rule.channel?.users || []).includes(user)) {
              if (!String(entry.summary || "").includes(user)) return;
            }
            events.push({
              id: `${rule.id}-${index}`,
              ruleId: rule.id,
              ruleName: rule.name,
              category: rule.category || "其他",
              tone: alertTone(rule.category),
              time: entry.time || rule.lastTriggered || "—",
              summary: entry.summary || rule.desc || "规则已触发",
              status: entry.status || "已推送"
            });
          });
        });
        return events.sort((a, b) => String(b.time).localeCompare(String(a.time)));
      },
      latestAlertEvent() {
        return this.alertEvents[0] || null;
      },
      alertBannerVisible() {
        return this.canManageAlerts || this.alertEvents.length > 0;
      },
      alertFilterTabs() {
        const cats = new Set(this.alertEvents.map(item => item.category));
        return ["全部", ...cats];
      },
      filteredAlertEvents() {
        const list = this.alertCategory === "全部"
          ? this.alertEvents
          : this.alertEvents.filter(item => item.category === this.alertCategory);
        return list.slice(0, 5);
      },
      alertStats() {
        const total7d = this.scopedAlerts.reduce((sum, item) => sum + (Number(item.recent7dCount) || 0), 0);
        const byCat = new Map();
        this.scopedAlerts.forEach(item => {
          const name = item.category || "其他";
          byCat.set(name, (byCat.get(name) || 0) + 1);
        });
        const totalRules = this.scopedAlerts.length || 1;
        const categories = [...byCat.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({
            name,
            count,
            tone: alertTone(name),
            percent: Math.max(8, Math.round((count / totalRules) * 100))
          }));
        return { enabledRules: this.scopedAlerts.length, total7d, categories };
      }
    },
    watch: {
      current(board) { if (board) this.trackVisit(); }
    },
    mounted() {
      /* 上次在工作台看的看板，下次进来还是它（排序不变时不会跳） */
      try { this.currentId = localStorage.getItem(storeKey("board")) || ""; } catch (error) { /* 忽略 */ }
      this.pageHandler = event => {
        if (event.detail?.page === "工作台") {
          this.hour = new Date().getHours();
          this.alertTick += 1;
          this.trackVisit();
        }
      };
      this.alertsUpdatedHandler = () => { this.alertTick += 1; };
      window.addEventListener("portal:page-change", this.pageHandler);
      window.addEventListener("portal:alerts-updated", this.alertsUpdatedHandler);
      this.alertTick += 1;
    },
    beforeUnmount() {
      window.removeEventListener("portal:page-change", this.pageHandler);
      window.removeEventListener("portal:alerts-updated", this.alertsUpdatedHandler);
    },
    methods: {
      formatAlertTime,
      scrollToAlerts() {
        const el = document.getElementById("homeAlertsSection");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      },
      goAlertCenter() {
        bridge.setPage("数据告警");
      },
      askAlert(item) {
        if (!item) return;
        this.ask(`帮我分析一下告警「${item.ruleName}」（${item.time}：${item.summary}）的可能原因与排查建议`);
      },
      trackVisit() { if (bridge.getPage() === "工作台" && this.current) track.startBoardVisit(this.current); },
      onCardClick(card) {
        if (card.unlocked || card.alwaysBrowse) this.enterCard(card);
        else this.openApprovalModal(card);
      },
      enterCard(card) {
        if (!card?.page) return;
        bridge.setPage(card.page);
        if (card.atlasTab && typeof window.openTableMapTab === "function") {
          this.$nextTick(() => window.openTableMapTab(card.atlasTab));
        }
      },
      openApprovalModal(card) {
        this.approvalTarget = card;
        const existing = this.approvals[card.id];
        this.approvalForm = {
          scopes: existing?.scopes?.length ? [...existing.scopes] : card.applyScopes.slice(0, 2),
          reason: existing?.reason || `日常业务分析需要访问「${card.title}」，申请开通对应数据查看权限。`
        };
        this.approvalDialog = true;
      },
      toggleApprovalScope(scope) {
        const idx = this.approvalForm.scopes.indexOf(scope);
        if (idx >= 0) this.approvalForm.scopes.splice(idx, 1);
        else this.approvalForm.scopes.push(scope);
      },
      submitFeishuApproval() {
        if (!this.approvalTarget) return;
        if (!this.approvalForm.scopes.length) {
          ep?.ElMessage?.warning("请至少选择一项申请范围");
          return;
        }
        this.approvalSubmitting = true;
        const card = this.approvalTarget;
        const instanceId = `FS-APV-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(Math.floor(1000 + Math.random() * 9000))}`;
        setTimeout(() => {
          this.approvals = {
            ...this.approvals,
            [card.id]: {
              id: instanceId,
              title: card.title,
              scopes: [...this.approvalForm.scopes],
              reason: this.approvalForm.reason,
              createdAt: new Date().toLocaleString("zh-CN", { hour12: false })
            }
          };
          writeApprovals(this.approvals);
          this.approvalSubmitting = false;
          this.approvalDialog = false;
          ep?.ElMessage?.success(`已通过飞书「数据小助手」发起审批（单号 ${instanceId}），审批通过后将自动解锁`);
        }, 350);
      },
      simulateApprove(card) {
        this.demoUnlocked = { ...this.demoUnlocked, [card.id]: true };
        const next = { ...this.approvals };
        delete next[card.id];
        this.approvals = next;
        writeApprovals(next);
        ep?.ElMessage?.success(`飞书审批已通过，「${card.title}」已自动解锁并高亮！`);
      },
      select(board) {
        this.remember(board);
        this.currentId = board.quickBiId;
        try { localStorage.setItem(storeKey("board"), board.quickBiId); } catch (error) { /* 忽略 */ }
      },
      /* 「最近看过」随时写进存储，但切换条的顺序只在离开工作台后才刷新，避免一点就跳 */
      remember(board) {
        if (!board) return;
        const list = readRecent();
        writeRecent([board.quickBiId, ...list.filter(id => id !== board.quickBiId)]);
      },
      isFavorite(board) { return !!board && state.favorites.has(board.quickBiId); },
      toggleFavorite(board) {
        state.favorites.has(board.quickBiId) ? state.favorites.delete(board.quickBiId) : state.favorites.add(board.quickBiId);
        refreshTick.value += 1;
        boardSync.pushFavorites();
      },
      /** 问一句：跳到灵犀智析，按需加载并开一个新会话直接发送 */
      ask(text) {
        const question = String(text ?? this.question).trim();
        if (!question) return;
        this.question = "";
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
      }
    }
  };

  const vm = mount("#homeView", HomeApp, "home");
  /* 离开工作台时记下正在看的看板，并刷新切换条顺序（下次回来生效） */
  window.addEventListener("portal:page-change", event => { if (vm && event.detail?.page !== "工作台" && vm.current) { vm.remember(vm.current); vm.recent = readRecent(); } });
  window.PortalVue.homeHelpers = { orderBoards, greeting, suggestionsFor };
})();
