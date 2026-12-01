/**
 * 页面：工作台（默认个人首页）
 * 看板优先：顶部一句话问 AI，下面直接打开「我常看的看板」。看板多少都能撑住页面：
 *  - 0 个看板：只有问 AI + 申请看板权限的说明
 *  - 1 个看板：看板铺满，不显示切换条
 *  - 多个看板：切换条按「收藏 → 最近看过 → 其他」排，放不下的收进「全部看板」
 * 依赖 core.js（window.PortalVue）与 board-view.js（BoardView）。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const { boardSync, bridge, effectiveBoardNames, loginUser, mount, refreshTick, state, track } = window.PortalVue;
  const icon = window.PortalVue.aiUi?.icon || (() => "");

  /* 切换条最多直接显示几个看板；总数不超过 TAB_ALL 时全部平铺 */
  const TAB_LIMIT = 6;
  const TAB_ALL = 8;
  const RECENT_MAX = 12;

  const storeKey = name => `portalHome:${name}:${loginUser()?.name || "anon"}`;
  function readRecent() { try { const list = JSON.parse(localStorage.getItem(storeKey("recent")) || "[]"); return Array.isArray(list) ? list : []; } catch (error) { return []; } }
  function writeRecent(list) { try { localStorage.setItem(storeKey("recent"), JSON.stringify(list.slice(0, RECENT_MAX))); } catch (error) { /* 无存储时忽略 */ } }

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

  const HomeApp = {
    components: { BoardView: window.PortalVue.BoardView },
    template: `
      <el-config-provider :locale="locale">
        <div class="pv-home" data-test="home">
          <header class="pv-home-hero" :class="{solo: !current}">
            <div class="pv-home-greet">
              <h1>{{ hello }}，{{ userName }}</h1>
              <p>{{ boards.length ? '常看的看板已经帮你打开了，有问题直接问一句。' : '有数据上的问题，直接问一句就行。' }}</p>
            </div>
            <form class="pv-home-ask" data-test="home-ask" @submit.prevent="ask()">
              <span class="pv-home-ask-icon" v-html="iconSpark"></span>
              <input v-model="question" type="text" :placeholder="'问一句，比如：' + suggestions[0]" aria-label="向灵犀智析提问" />
              <button type="submit" class="pv-home-ask-send" :disabled="!question.trim()" aria-label="发送到灵犀智析" v-html="iconSend"></button>
            </form>
            <div class="pv-home-suggest">
              <button v-for="item in suggestions" :key="item" type="button" class="pv-home-chip" data-test="home-suggest" @click="ask(item)">{{ item }}</button>
            </div>
          </header>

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
      </el-config-provider>
    `,
    data: () => ({ question: "", currentId: "", recent: readRecent(), moreOpen: false, moreKeyword: "", hour: new Date().getHours() }),
    computed: {
      userName() { refreshTick.value; return loginUser()?.name || ""; },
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
      suggestions() { return suggestionsFor(this.current); }
    },
    watch: {
      current(board) { if (board) this.trackVisit(); }
    },
    mounted() {
      /* 上次在工作台看的看板，下次进来还是它（排序不变时不会跳） */
      try { this.currentId = localStorage.getItem(storeKey("board")) || ""; } catch (error) { /* 忽略 */ }
      this.pageHandler = event => { if (event.detail?.page === "工作台") { this.hour = new Date().getHours(); this.trackVisit(); } };
      window.addEventListener("portal:page-change", this.pageHandler);
    },
    beforeUnmount() { window.removeEventListener("portal:page-change", this.pageHandler); },
    methods: {
      trackVisit() { if (bridge.getPage() === "工作台" && this.current) track.startBoardVisit(this.current); },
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
      /** 问一句：跳到灵犀智析，开一个新会话直接发送 */
      ask(text) {
        const question = String(text ?? this.question).trim();
        if (!question) return;
        this.question = "";
        bridge.setPage("灵犀智析");
        const chat = window.analysisWorkbenchVueApi;
        if (!chat) return;
        if (chat.thinking) { chat.input = question; return; }
        chat.newSession?.();
        this.$nextTick(() => chat.sendMessage({ question }));
      }
    }
  };

  const vm = mount("#homeView", HomeApp, "home");
  /* 离开工作台时记下正在看的看板，并刷新切换条顺序（下次回来生效） */
  window.addEventListener("portal:page-change", event => { if (vm && event.detail?.page !== "工作台" && vm.current) { vm.remember(vm.current); vm.recent = readRecent(); } });
  window.PortalVue.homeHelpers = { orderBoards, greeting, suggestionsFor };
})();
