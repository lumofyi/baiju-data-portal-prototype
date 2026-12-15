/**
 * 共享组件：看板内容区（BoardView）
 * HeroUI v3 + 柔雾琉璃蓝视觉体系：
 *  - 使用无符号确定性哈希（彻底杜绝负数消耗或图表压扁）
 *  - 品牌钴蓝 (#0066FF) + 翡翠绿 (#10B981) 统一图表色板
 *  - 平滑贝塞尔曲线 KPI 迷你图、满比例柱状图、双系列面积趋势图、渐进漏斗与精致明细表
 * 依赖 core.js（window.PortalVue）。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const { boardSeed, bridge, humanCount, state } = window.PortalVue;

  /** 无符号确定性伪随机（返回 0..1 之间稳定浮点数，绝不产生负数） */
  function hash01(seed, salt) {
    let x = ((seed >>> 0) ^ Math.imul((salt + 1) >>> 0, 2654435761)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 2246822507) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function smoothBezier(points) {
    if (!points.length) return "";
    let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i += 1) {
      const cx = ((points[i - 1].x + points[i].x) / 2).toFixed(1);
      d += ` C${cx},${points[i - 1].y.toFixed(1)} ${cx},${points[i].y.toFixed(1)} ${points[i].x.toFixed(1)},${points[i].y.toFixed(1)}`;
    }
    return d;
  }

  let uid = 0;
  const BoardView = {
    name: "BoardView",
    props: { board: { type: Object, default: null } },
    template: `
      <section v-if="board" class="portal-vue-board-pane">
        <template v-if="board.type === 'custom'">
          <div class="portal-vue-board-hero">
            <div><el-tag size="small" effect="plain">{{ board.category }}</el-tag><el-tag size="small" type="success" effect="light" style="margin-left:6px">自定义看板</el-tag><h2>{{ board.name }}</h2><p>{{ board.desc || '自定义看板' }} · 负责人 {{ board.owner }}</p></div>
            <el-button @click="openFull">新窗口打开</el-button>
          </div>
          <iframe class="portal-vue-custom-frame" :key="board.quickBiId" :src="board.url" :title="board.name" allow="fullscreen" referrerpolicy="no-referrer-when-downgrade"></iframe>
          <p class="portal-vue-muted" style="margin:8px 0 0;font-size:12px">如果这里一直空白，说明该地址不允许被嵌入，请点右上角「新窗口打开」。</p>
        </template>
        <template v-else>
        <div class="pvb-root">
          <div class="pvb-head">
            <div>
              <el-tag size="small" type="primary" effect="light">{{ board.category }}</el-tag>
              <h2>{{ board.name }}</h2>
              <p>Quick BI 嵌入 · 负责人 {{ board.owner }} · 已按登录身份加载行级权限</p>
            </div>
            <el-button size="small" @click="openFull">全屏打开</el-button>
          </div>

          <div class="pvb-filters">
            <div class="pvb-filter">
              <span>日期</span>
              <div class="pvb-date-seg" role="tablist" aria-label="日期范围">
                <button v-for="item in datePresets" :key="item.value" type="button" :class="{ active: datePreset === item.value }" @click="datePreset = item.value">{{ item.label }}</button>
              </div>
            </div>
            <div class="pvb-filter">
              <span>渠道</span>
              <el-select v-model="channel" size="small" style="width:136px">
                <el-option label="全部渠道" value="all"></el-option>
                <el-option v-for="name in channelNames" :key="name" :label="name" :value="name"></el-option>
              </el-select>
            </div>
            <button type="button" class="pvb-note-btn" @click="showNotes=!showNotes">{{ showNotes ? '收起口径说明' : '口径说明' }}</button>
          </div>

          <div v-if="showNotes" class="pvb-text note">口径：消耗为各渠道含返点后的实际花费；转化数为注册成功后 24 小时内下单的用户数；ROI = 订单收入 ÷ 消耗；环比与上一个同等长度的周期比较。</div>

          <!-- 4 张 HeroUI KPI 指标卡 -->
          <div class="pvb-band">
            <div v-for="(kpi, index) in kpis" :key="kpi.label" class="pvb-kpi">
              <div class="pvb-kpi-name">{{ kpi.label }}</div>
              <div class="pvb-kpi-val">{{ kpi.value }}</div>
              <div class="pvb-kpi-delta" :class="kpi.delta >= 0 ? 'good' : 'bad'">较上期 {{ kpi.delta >= 0 ? '+' : '' }}{{ kpi.delta.toFixed(1) }}%</div>
              <svg class="pvb-spark" viewBox="0 0 100 32" preserveAspectRatio="none">
                <defs>
                  <linearGradient :id="gid + '-sp-' + index" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#0066FF" stop-opacity=".18"></stop>
                    <stop offset="100%" stop-color="#0066FF" stop-opacity="0"></stop>
                  </linearGradient>
                </defs>
                <path :d="sparkArea(index)" :fill="'url(#' + gid + '-sp-' + index + ')'"></path>
                <path :d="sparkLine(index)" fill="none" stroke="#0066FF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"></path>
              </svg>
            </div>
          </div>

          <div class="pvb-section"><span class="pvb-dot"></span>渠道与趋势</div>
          <div class="pvb-grid">
            <!-- 媒体渠道消耗：满比例琉璃蓝柱状图 -->
            <section class="pvb-panel">
              <h3>媒体渠道消耗</h3>
              <div class="pvb-bars">
                <div v-for="(bar, index) in bars" :key="bar.name" class="pvb-bar-col">
                  <em>{{ bar.value }}</em>
                  <div class="pvb-bar" :style="{ height: bar.height + 'px', background: barPalette[index % barPalette.length] }"></div>
                  <span>{{ bar.name }}</span>
                </div>
              </div>
            </section>

            <!-- 近 7 日趋势：归一化双曲线 + 柔蓝面积渐变 -->
            <section class="pvb-panel">
              <h3>近 7 日趋势<span class="pvb-legend"><i style="background:#0066FF"></i>消耗<i style="background:#10B981"></i>转化数</span></h3>
              <svg class="pvb-line" viewBox="0 0 420 190" preserveAspectRatio="none">
                <defs>
                  <linearGradient :id="gid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#0066FF" stop-opacity=".18"></stop>
                    <stop offset="100%" stop-color="#0066FF" stop-opacity="0"></stop>
                  </linearGradient>
                </defs>
                <line v-for="y in [32, 76, 120, 164]" :key="y" x1="12" x2="408" :y1="y" :y2="y" stroke="rgba(15,23,42,.06)" stroke-dasharray="3 3"></line>
                <path :d="areaPath" :fill="'url(#' + gid + ')'"></path>
                <path :d="smoothPath" fill="none" stroke="#0066FF" stroke-width="2.2" stroke-linecap="round"></path>
                <path :d="smoothPath2" fill="none" stroke="#10B981" stroke-width="2" stroke-linecap="round"></path>
                <circle v-for="point in pointList" :key="point.x" :cx="point.x" :cy="point.y" r="3.5" fill="#fff" stroke="#0066FF" stroke-width="2"></circle>
                <text v-for="(point, idx) in pointList" :key="'lb-' + idx" :x="point.x" y="184" text-anchor="middle" fill="#9ca3af" font-size="10">{{ dayLabels[idx] }}</text>
              </svg>
            </section>
          </div>

          <div class="pvb-section"><span class="pvb-dot"></span>转化与明细</div>
          <div class="pvb-grid pvb-grid-even">
            <section class="pvb-panel">
              <h3>转化漏斗</h3>
              <div class="pvb-funnel">
                <div v-for="stage in funnel" :key="stage.name" class="pvb-stage">
                  <div class="pvb-stage-head"><span>{{ stage.name }}</span><b>{{ stage.value }}</b><small v-if="stage.step">较上一步 {{ stage.step }}</small></div>
                  <div class="pvb-stage-track"><div class="pvb-stage-fill" :style="{ width: stage.width + '%', background: stage.color }"></div></div>
                </div>
              </div>
            </section>
            <section class="pvb-panel">
              <h3>渠道明细</h3>
              <el-table :data="tableRows" size="default" class="pvb-table">
                <el-table-column prop="name" label="渠道" min-width="84"></el-table-column>
                <el-table-column prop="cost" label="消耗" align="right" min-width="92"></el-table-column>
                <el-table-column prop="conv" label="转化数" align="right" min-width="84"></el-table-column>
                <el-table-column prop="roi" label="ROI" align="right" min-width="64"></el-table-column>
                <el-table-column label="环比" align="right" min-width="78">
                  <template #default="scope">
                    <span class="ai-num-delta" :class="scope.row.delta >= 0 ? 'is-up' : 'is-down'">{{ scope.row.delta >= 0 ? '+' : '' }}{{ scope.row.delta.toFixed(1) }}%</span>
                  </template>
                </el-table-column>
              </el-table>
            </section>
          </div>

          <div class="pvb-text">提示：折线、柱状与表格支持按用户自选列和系列；以上为示意数据，接入 Quick BI 后以真实数据为准。</div>
        </div>
        </template>
      </section>
    `,
    data: () => ({
      gid: "pvbArea-" + (++uid),
      datePreset: "last7d",
      channel: "all",
      showNotes: false,
      datePresets: [
        { value: "yesterday", label: "昨天" },
        { value: "last7d", label: "近7天" },
        { value: "last30d", label: "近30天" },
        { value: "thisMonth", label: "本月" },
        { value: "lastMonth", label: "上月" }
      ],
      channelNames: ["巨量", "广点通", "快手", "OPPO", "VIVO"],
      dayLabels: ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "今天"]
    }),
    computed: {
      seed() {
        const base = Math.abs(boardSeed(this.board?.name || "观星台")) >>> 0;
        const salt = { yesterday: 3, last7d: 1, last30d: 7, thisMonth: 11, lastMonth: 5 }[this.datePreset] || 1;
        const ch = this.channel === "all" ? 0 : (this.channelNames.indexOf(this.channel) + 1) * 19;
        return (base + salt * 977 + ch * 131) >>> 0;
      },
      barPalette() {
        return [
          "linear-gradient(180deg, #3388FF 0%, #0066FF 100%)",
          "linear-gradient(180deg, #60A5FA 0%, #3B82F6 100%)",
          "linear-gradient(180deg, #67E8F9 0%, #0EA5E9 100%)",
          "linear-gradient(180deg, #818CF8 0%, #6366F1 100%)",
          "linear-gradient(180deg, #93C5FD 0%, #60A5FA 100%)"
        ];
      },
      kpis() {
        const cost = (18 + hash01(this.seed, 1) * 76).toFixed(1);
        const conv = Math.round(9200 + hash01(this.seed, 2) * 24000);
        const roi = (1.35 + hash01(this.seed, 3) * 1.9).toFixed(2);
        const reach = (28 + hash01(this.seed, 4) * 58).toFixed(1);
        return [
          { label: "消耗", value: `¥${cost}万`, delta: this.delta(0) },
          { label: "转化数", value: humanCount(conv), delta: this.delta(1) },
          { label: "ROI", value: roi, delta: this.delta(2) },
          { label: "触达用户", value: `${reach}万`, delta: this.delta(3) }
        ];
      },
      bars() {
        const raw = this.channelNames.map((name, idx) => ({
          name,
          val: 4.2 + hash01(this.seed, 20 + idx) * 14.8
        }));
        const maxVal = Math.max(...raw.map(item => item.val), 1);
        return raw.map(item => ({
          name: item.name,
          value: `${item.val.toFixed(1)}万`,
          height: Math.round(54 + (item.val / maxVal) * 102)
        }));
      },
      pointList() {
        const vals = Array.from({ length: 7 }, (_, i) => 0.25 + hash01(this.seed, 40 + i) * 0.72);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const span = Math.max(max - min, 0.15);
        return vals.map((v, i) => ({
          x: 28 + i * 60,
          y: Math.round(142 - ((v - min) / span) * 98)
        }));
      },
      pointList2() {
        const vals = Array.from({ length: 7 }, (_, i) => 0.2 + hash01(this.seed, 60 + i) * 0.75);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const span = Math.max(max - min, 0.15);
        return vals.map((v, i) => ({
          x: 28 + i * 60,
          y: Math.round(148 - ((v - min) / span) * 92)
        }));
      },
      smoothPath() { return smoothBezier(this.pointList); },
      smoothPath2() { return smoothBezier(this.pointList2); },
      areaPath() {
        const p = this.pointList;
        return p.length ? `${this.smoothPath} L${p[p.length - 1].x},164 L${p[0].x},164 Z` : "";
      },
      funnel() {
        const top = Math.round(620000 + hash01(this.seed, 80) * 680000);
        const rates = [1, 0.42 + hash01(this.seed, 81) * 0.12, 0.54 + hash01(this.seed, 82) * 0.1, 0.44 + hash01(this.seed, 83) * 0.1, 0.84 + hash01(this.seed, 84) * 0.08];
        const colors = [
          "linear-gradient(90deg, #0066FF 0%, #3B82F6 100%)",
          "linear-gradient(90deg, #2563EB 0%, #60A5FA 100%)",
          "linear-gradient(90deg, #3B82F6 0%, #38BDF8 100%)",
          "linear-gradient(90deg, #0EA5E9 0%, #67E8F9 100%)",
          "linear-gradient(90deg, #10B981 0%, #34D399 100%)"
        ];
        let value = top;
        return ["曝光", "点击", "注册", "下单", "支付"].map((name, idx) => {
          const prev = value;
          value = idx === 0 ? top : Math.round(prev * rates[idx]);
          return {
            name,
            value: humanCount(value),
            width: Math.max(8, (value / top) * 100),
            step: idx ? `${((value / prev) * 100).toFixed(1)}%` : "",
            color: colors[idx]
          };
        });
      },
      tableRows() {
        const names = this.channel === "all" ? this.channelNames : [this.channel];
        return names.map((name, idx) => {
          const r = hash01(this.seed, 100 + idx);
          return {
            name,
            cost: `¥${Math.round(58000 + r * 145000).toLocaleString()}`,
            conv: Math.round(920 + hash01(this.seed, 110 + idx) * 2800).toLocaleString(),
            roi: (1.35 + hash01(this.seed, 120 + idx) * 1.85).toFixed(2),
            delta: (hash01(this.seed, 130 + idx) * 26 - 9)
          };
        });
      }
    },
    methods: {
      sparkPoints(index) {
        return Array.from({ length: 9 }, (_, i) => ({
          x: (i * 100) / 8,
          y: 26 - hash01(this.seed, 200 + index * 17 + i) * 20
        }));
      },
      sparkLine(index) { return smoothBezier(this.sparkPoints(index)); },
      sparkArea(index) { return `${this.sparkLine(index)} L100,32 L0,32 Z`; },
      delta(n) { return hash01(this.seed, 10 + n) * 24 - 8; },
      openFull() {
        if (this.board?.type === "custom") { window.open(this.board.url, "_blank", "noopener"); return; }
        const index = state.boards.indexOf(this.board);
        if (index >= 0) bridge.openQuickBi(index);
      }
    }
  };
  window.PortalVue.BoardView = BoardView;
})();
