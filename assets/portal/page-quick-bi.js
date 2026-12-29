/**
 * 页面：quick-bi
 * 依赖 core.js（window.PortalVue）；由 portal-vue-module.js 按页面拆分而来。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    boardSeed,
    bridge,
    humanCount,
    mount,
    refreshTick
  } = window.PortalVue;

  function recentDayLabels(count) {
    const days = [];
    const base = new Date();
    for (let i = count - 1; i >= 0; i -= 1) {
      const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
      days.push(`${String(day.getMonth() + 1).padStart(2, "0")}/${String(day.getDate()).padStart(2, "0")}`);
    }
    return days;
  }

  const QuickBiApp = {
    template: `
      <el-config-provider :locale="locale">
        <div class="portal-vue-form-page">
          <el-page-header class="portal-vue-form-header" title="返回数据看板" :content="board?.name || 'Quick BI 展示'" @back="back"></el-page-header>
          <section v-if="board" class="portal-vue-board-pane" style="padding:20px 0">
            <div class="portal-vue-board-hero">
              <div><el-tag>{{ board.category }}</el-tag><h2>{{ board.name }}</h2><p>Quick BI 看板 ID：{{ board.quickBiId }} · 负责人 {{ board.owner }}</p></div>
              <el-button type="primary">打开 Quick BI</el-button>
            </div>
            <div class="portal-vue-kpis"><div v-for="item in kpis" :key="item.label" class="portal-vue-kpi"><span>{{ item.label }}</span><strong>{{ item.value }}</strong></div></div>
            <div class="portal-vue-chart-grid">
              <section class="portal-vue-chart">
                <div class="portal-vue-chart-head"><h3>核心指标趋势</h3><span class="portal-vue-chart-legend"><i></i>近 7 天消耗指数</span></div>
                <svg class="portal-vue-line" viewBox="0 0 560 220" preserveAspectRatio="xMidYMid meet" role="img" aria-label="近 7 天核心指标趋势折线图">
                  <g>
                    <template v-for="tick in yTicks" :key="tick.value">
                      <line :x1="52" :x2="540" :y1="tick.y" :y2="tick.y" class="portal-vue-chart-gridline"></line>
                      <text x="40" :y="tick.y + 4" text-anchor="end" class="portal-vue-chart-axis">{{ tick.label }}</text>
                    </template>
                  </g>
                  <line x1="52" y1="180" x2="540" y2="180" class="portal-vue-chart-axis-line"></line>
                  <polyline :points="linePoints" fill="none" class="portal-vue-chart-line" vector-effect="non-scaling-stroke"></polyline>
                  <template v-for="point in points" :key="point.label">
                    <text :x="point.x" y="201" text-anchor="middle" class="portal-vue-chart-axis">{{ point.label }}</text>
                    <circle :cx="point.x" :cy="point.y" r="4" class="portal-vue-chart-dot"></circle>
                    <text :x="point.x" :y="point.y - 10" text-anchor="middle" class="portal-vue-chart-value">{{ point.value }}</text>
                  </template>
                </svg>
              </section>
              <section class="portal-vue-chart">
                <div class="portal-vue-chart-head"><h3>渠道结构</h3><span class="portal-vue-chart-sub">近 7 天消耗（万元）</span></div>
                <div class="portal-vue-bars" role="img" aria-label="各媒体渠道近 7 天消耗柱状图">
                  <div v-for="bar in bars" :key="bar.name" class="portal-vue-bar-col">
                    <em>{{ bar.value }}</em>
                    <div class="portal-vue-bar" :style="{ height: bar.height + 'px' }"></div>
                  </div>
                </div>
                <div class="portal-vue-bar-labels"><span v-for="bar in bars" :key="bar.name">{{ bar.name }}</span></div>
              </section>
            </div>
          </section>
        </div>
      </el-config-provider>`,
    computed: {
      board() { refreshTick.value; return bridge.getActiveBoard(); },
      seed() { return boardSeed(this.board?.name || ""); },
      kpis() {
        return [
          { label: "消耗", value: `¥${((this.seed % 800000 + 180000) / 10000).toFixed(1)}万` },
          { label: "转化数", value: humanCount(this.seed % 26000 + 9000) },
          { label: "ROI", value: ((this.seed % 260) / 100 + .9).toFixed(2) },
          { label: "触达用户", value: `${((this.seed % 620000 + 260000) / 10000).toFixed(1)}万` }
        ];
      },
      dayLabels() { return recentDayLabels(7); },
      trendValues() { return Array.from({ length: 7 }, (_, index) => 42 + ((this.seed >> (index * 3)) % 52)); },
      points() {
        return this.trendValues.map((value, index) => ({
          x: 64 + index * 76,
          y: 180 - value * 1.5,
          value,
          label: this.dayLabels[index]
        }));
      },
      linePoints() { return this.points.map(point => `${point.x},${point.y}`).join(" "); },
      yTicks() { return [0, 25, 50, 75, 100].map(value => ({ value, label: String(value), y: 180 - value * 1.5 })); },
      bars() {
        return ["巨量", "广点通", "快手", "OPPO", "VIVO"].map((name, index) => {
          const value = 58 + ((this.seed >> (index * 4)) % 130);
          return { name, value, height: Math.max(24, Math.round(value * .72)) };
        });
      }
    },
    methods: { back() { bridge.setPage("数据看板"); } }
  };
  mount("#quickBiView", QuickBiApp, "quick-bi");
})();
