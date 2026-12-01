/**
 * 页面：data-board
 * 依赖 core.js（window.PortalVue）；由 portal-vue-module.js 按页面拆分而来。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    bridge,
    boardSync,
    effectiveBoardNames,
    loginUser,
    mount,
    refreshTick,
    state,
    track
  } = window.PortalVue;


  function readDirWidth() { try { const value = Number(localStorage.getItem("portal-board-dir-width")); return value >= 220 && value <= 480 ? value : 290; } catch (error) { return 290; } }
  const DataBoardApp = {
    template: `
      <el-config-provider :locale="locale">
        <div class="portal-vue-directory" :class="{collapsed:directoryCollapsed, resizing:dirResizing}" :style="directoryCollapsed ? null : { gridTemplateColumns: dirWidth + 'px minmax(0, 1fr)' }">
          <aside class="portal-vue-directory-aside" :class="{collapsed:directoryCollapsed}">
            <button class="portal-vue-directory-collapse" type="button" :title="directoryCollapsed ? '展开看板目录' : '向左折叠看板目录'" @click="directoryCollapsed=!directoryCollapsed">{{ directoryCollapsed ? '›' : '‹' }}</button>
            <div v-if="!directoryCollapsed" class="portal-vue-directory-resizer" title="拖动调整目录宽度，双击恢复默认" @mousedown.prevent="startResize" @dblclick="dirWidth=290"></div>
            <div v-show="!directoryCollapsed" class="portal-vue-directory-content">
              <div class="portal-vue-directory-head"><span>数据看板</span><el-tag size="small" effect="plain">{{ onlineBoards.length }}</el-tag></div>
              <el-input v-model="keyword" clearable placeholder="输入分类或看板名称搜索"></el-input>
              <el-scrollbar class="portal-vue-board-scroll">
              <div v-if="favorites.length" class="portal-vue-board-group">
                <div class="portal-vue-board-group-title"><span>★ 我的收藏</span><span>{{ favorites.length }}</span></div>
                <el-popover v-for="item in favorites" :key="'fav-'+item.board.quickBiId" placement="right" trigger="hover" :width="340" :show-after="300" :hide-after="80" popper-class="portal-vue-board-popover">
                  <template #reference><button class="portal-vue-board-item" :class="{active:item.index===activeIndex}" type="button" @click="selectBoard(item.index)"><span class="portal-vue-board-title">{{ item.board.name }}</span><span class="portal-vue-star active" title="取消收藏" @click.stop="toggleFavorite(item.board)">★</span></button></template>
                  <div class="portal-vue-board-popover-content"><strong class="portal-vue-board-popover-title">{{ item.board.name }}</strong><dl class="portal-vue-board-popover-meta"><dt>备注</dt><dd>{{ item.board.desc || '暂无备注' }}</dd><dt>看板负责人</dt><dd>{{ item.board.owner || '—' }}</dd></dl></div>
                </el-popover>
              </div>
              <div v-for="group in groupedBoards" :key="group.category" class="portal-vue-board-group">
                <div class="portal-vue-board-group-title"><span>{{ group.category }}</span><span>{{ group.items.length }}</span></div>
                <el-popover v-for="item in group.items" :key="item.board.quickBiId" placement="right" trigger="hover" :width="340" :show-after="300" :hide-after="80" popper-class="portal-vue-board-popover">
                  <template #reference><button class="portal-vue-board-item" :class="{active:item.index===activeIndex}" type="button" @click="selectBoard(item.index)"><span class="portal-vue-board-title">{{ item.board.name }}</span><span class="portal-vue-star" :class="{active:isFavorite(item.board)}" :title="isFavorite(item.board)?'取消收藏':'收藏'" @click.stop="toggleFavorite(item.board)">★</span></button></template>
                  <div class="portal-vue-board-popover-content"><strong class="portal-vue-board-popover-title">{{ item.board.name }}</strong><dl class="portal-vue-board-popover-meta"><dt>备注</dt><dd>{{ item.board.desc || '暂无备注' }}</dd><dt>看板负责人</dt><dd>{{ item.board.owner || '—' }}</dd></dl></div>
                </el-popover>
              </div>
              </el-scrollbar>
            </div>
          </aside>
          <board-view v-if="activeBoard" :board="activeBoard"></board-view>
          <el-empty v-else description="暂无匹配看板"></el-empty>
        </div>
      </el-config-provider>
    `,
    components: { BoardView: window.PortalVue.BoardView },
    data: () => ({ keyword: "", activeIndex: 0, directoryCollapsed: false, dirWidth: readDirWidth(), dirResizing: false }),
    computed: {
      scopeBoardNames() { refreshTick.value; return effectiveBoardNames(loginUser()); },
      onlineBoards() { refreshTick.value; const allowed = effectiveBoardNames(loginUser()); return state.boards.filter(board => board.status === "已上线" && allowed.has(board.name)); },
      indexedBoards() {
        const keyword = this.keyword.trim().toLowerCase();
        const allowed = this.scopeBoardNames;
        return state.boards.map((board, index) => ({ board, index })).filter(item => item.board.status === "已上线" && allowed.has(item.board.name) && (!keyword || `${item.board.category} ${item.board.name} ${item.board.quickBiId}`.toLowerCase().includes(keyword)));
      },
      groupedBoards() { return state.categories.filter(category => category !== "全部").map(category => ({ category, items: this.indexedBoards.filter(item => item.board.category === category) })).filter(group => group.items.length); },
      favorites() { return this.indexedBoards.filter(item => state.favorites.has(item.board.quickBiId)); },
      activeBoard() { const current = state.boards[this.activeIndex]; return (current && this.scopeBoardNames.has(current.name)) ? current : (this.indexedBoards[0]?.board || null); }
    },
    mounted() { this.pageHandler = event => { if (event.detail?.page === "数据看板") { this.syncRoute(); this.trackVisit(); } }; window.addEventListener("portal:page-change", this.pageHandler); this.syncRoute(); },
    beforeUnmount() { window.removeEventListener("portal:page-change", this.pageHandler); },
    watch: { activeBoard() { this.trackVisit(); } },
    methods: {
      /* 访问记录：停留在数据看板页并选中某个看板，就开始一次看板访问（每 10 秒一次心跳） */
      trackVisit() { if (bridge.getPage() === "数据看板" && this.activeBoard) track.startBoardVisit(this.activeBoard); },
      startResize(event) {
        const startX = event.clientX, startWidth = this.dirWidth;
        this.dirResizing = true;
        const move = e => { this.dirWidth = Math.min(480, Math.max(220, startWidth + e.clientX - startX)); };
        const up = () => { this.dirResizing = false; window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); try { localStorage.setItem("portal-board-dir-width", String(this.dirWidth)); } catch (error) { /* 无存储时忽略 */ } };
        window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
      },
      selectBoard(index) { this.activeIndex = index; bridge.setRouteBoard?.(state.boards[index]?.quickBiId); },
      // 地址里指定了看板就选中它；该用户看不到时提示并显示默认看板；最后把实际显示的看板写回地址
      syncRoute() {
        const id = bridge.getRouteBoard?.();
        if (id) {
          const hit = this.indexedBoards.find(item => item.board.quickBiId === id);
          if (hit) this.activeIndex = hit.index;
          else bridge.routeNotice?.("你没有该看板的查看权限，已显示默认看板");
        }
        bridge.setRouteBoard?.(this.activeBoard?.quickBiId);
      },
      isFavorite(board) { return state.favorites.has(board.quickBiId); },
      toggleFavorite(board) { state.favorites.has(board.quickBiId) ? state.favorites.delete(board.quickBiId) : state.favorites.add(board.quickBiId); refreshTick.value += 1; boardSync.pushFavorites(); },
    }
  };
  mount("#dataBoardView", DataBoardApp, "data-board");
})();
