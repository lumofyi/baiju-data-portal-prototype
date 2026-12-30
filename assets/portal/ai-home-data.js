/**
 * AI 主页：演示数据与纯函数（指标、趋势、AI 洞察、问题与告警）。
 * 不依赖 DOM：浏览器挂在 window.PortalAiHomeData，单元测试可直接 require。
 * 指标为近 7 日口径（求和或均值），趋势为 60 天日粒度序列，末 14 天经过校准，
 * 保证卡片数值、环比与图表使用的是同一份数据。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PortalAiHomeData = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SERIES_DAYS = 60;
  const DEFAULT_FOLLOWED = ["spend", "roi", "orders", "cvr"];
  const MAX_FOLLOWED = 6;

  /* 业务线视角：同一账号可在「全部业务线」汇总与各业务线之间切换，指标、问题、告警与渠道结构随之切换。
     演示阶段使用固定的拆分系数；接入真实数据后由服务端按业务线返回各自的序列与目标。 */
  const ALL_LINES = "全部业务线";
  const BUSINESS_LINES = [ALL_LINES, "权益", "存量", "保险", "号卡"];
  const LINE_PRESETS = {
    "权益": {
      weight: 0.34,
      metrics: { spend: 0.34, roi: 1.08, orders: 0.31, cvr: 1.06, cac: 0.94, redeem: 1.04, complaint: 0.95, refund: 0.92 },
      issues: ["roi-xinmeiti", "report-delay", "idle-boards"],
      alerts: ["alert-roi", "alert-report", "alert-login"],
      channels: [
        { category: "权益业务", value: 2.05 },
        { category: "新媒体", value: 1.42 },
        { category: "CPA", value: 1.71 },
        { category: "银行渠道", value: 1.88 }
      ]
    },
    "存量": {
      weight: 0.28,
      metrics: { spend: 0.28, roi: 1.2, orders: 0.26, cvr: 0.97, cac: 0.92, redeem: 0.98, complaint: 0.9, refund: 1.02 },
      issues: ["report-delay", "idle-boards"],
      alerts: ["alert-report", "alert-login"],
      channels: [
        { category: "存量经营", value: 2.25 },
        { category: "新媒体", value: 1.42 },
        { category: "老客复购", value: 2.03 },
        { category: "短信触达", value: 1.76 }
      ]
    },
    "保险": {
      weight: 0.13,
      metrics: { spend: 0.13, roi: 0.95, orders: 0.15, cvr: 0.91, cac: 1.12, redeem: 1, complaint: 1.08, refund: 0.96 },
      issues: ["report-delay"],
      alerts: ["alert-report", "alert-login"],
      channels: [
        { category: "保险业务", value: 1.86 },
        { category: "新媒体", value: 1.42 },
        { category: "CPA", value: 1.71 },
        { category: "短信触达", value: 1.76 }
      ]
    },
    "号卡": {
      weight: 0.25,
      metrics: { spend: 0.25, roi: 1, orders: 0.28, cvr: 0.99, cac: 1.04, redeem: 0.88, complaint: 1.08, refund: 1.12 },
      issues: ["roi-xinmeiti", "report-delay"],
      alerts: ["alert-roi", "alert-report", "alert-login"],
      channels: [
        { category: "号卡业务", value: 2.02 },
        { category: "新媒体", value: 1.42 },
        { category: "CPA", value: 1.71 },
        { category: "运营商渠道", value: 1.68 }
      ]
    }
  };
  function normalizeLine(line) {
    return BUSINESS_LINES.indexOf(line) >= 0 ? line : ALL_LINES;
  }

  const METRIC_DEFS = [
    {
      id: "spend",
      label: "近 7 日消耗",
      short: "消耗",
      description: "全渠道投放消耗合计，含新媒体、存量经营、权益与 CPA",
      agg: "sum",
      format: "wan",
      deltaMode: "relative",
      goodUp: true,
      target: null,
      targetMode: null,
      footRight: "预算节奏 92%",
      tooltipFormat: "¥,.0f",
      axisFormat: "",
      series: [175000, 177200, 179300, 181100, 182500, 183300, 183600, 183300, 182400, 181100, 179400, 177400, 175400, 173400, 171600, 170200, 169200, 168800, 168900, 169600, 170800, 172500, 174600, 176800, 179000, 181100, 183000, 184500, 185500, 185900, 185700, 185000, 183800, 182200, 180300, 178200, 176200, 174300, 172800, 171700, 171100, 171100, 171700, 172800, 174400, 176400, 171200, 175800, 168900, 169400, 172600, 178500, 174500, 182600, 188400, 179800, 176200, 181500, 190300, 187200],
      aiInsight: "近 7 日消耗 ¥128.6 万，环比 +6.2%，增量主要来自新媒体渠道晚间时段加价，但 ROI 未同步改善。建议关注投放结构，而不是继续加量。",
      aiAction: "先暂停新媒体渠道 ROI 低于 1.5 的计划，把预算转向存量经营与权益业务。",
      drivers: [
        { name: "新媒体渠道", detail: "晚间时段加价，消耗 +¥4.8 万", impact: "+4.8万", weight: 64, tone: "primary" },
        { name: "存量经营", detail: "老客复购计划放量", impact: "+2.1万", weight: 28, tone: "primary" },
        { name: "权益业务", detail: "银行渠道立减金活动", impact: "+0.9万", weight: 12, tone: "primary" },
        { name: "其他渠道", detail: "预算自然回落", impact: "-0.3万", weight: 4, tone: "muted" }
      ],
      relatedIssues: ["roi-xinmeiti"],
      relatedAlerts: ["alert-roi"],
      boards: ["存量经营分析（江总）", "存量全部渠道收入"],
      question: "近 7 日消耗环比 +6.2%，但 ROI 在下降。帮我拆解各渠道的消耗结构，看看预算应该怎么调？"
    },
    {
      id: "roi",
      label: "近 7 日 ROI",
      short: "ROI",
      description: "投放带来的收入 / 投放消耗，近 7 日日均值",
      agg: "avg",
      format: "decimal2",
      deltaMode: "relative",
      goodUp: true,
      target: 2.1,
      targetMode: "min",
      footRight: "目标 2.10",
      tooltipFormat: ".2f",
      axisFormat: ".2f",
      series: [2, 2.0127, 2.0244, 2.0342, 2.0415, 2.0455, 2.0459, 2.0428, 2.0362, 2.0266, 2.0146, 2.0011, 1.9869, 1.9732, 1.9607, 1.9504, 1.9431, 1.939, 1.9386, 1.9417, 1.9482, 1.9575, 1.9688, 1.9813, 1.9941, 2.0061, 2.0165, 2.0245, 2.0293, 2.0307, 2.0284, 2.0226, 2.0137, 2.0022, 1.989, 1.9749, 1.961, 1.9481, 1.9373, 1.9291, 1.9242, 1.9228, 1.9251, 1.9308, 1.9394, 1.9503, 2.01, 2, 1.98, 1.99, 2, 1.97, 1.98, 1.86, 1.85, 1.84, 1.8, 1.79, 1.81, 1.79],
      aiInsight: "近 7 日 ROI 1.82，环比 -8.5%，低于目标 2.10。新媒体渠道连续 3 日低于 1.5，是主要拖累项；存量经营与权益业务保持稳健。",
      aiAction: "优先处理新媒体渠道的素材衰减与晚间加价，观察整体 ROI 能否回到目标区间。",
      drivers: [
        { name: "新媒体渠道", detail: "近 3 日新媒体 ROI 走弱，素材衰减叠加晚间加价", impact: "-0.19", weight: 100, tone: "danger" },
        { name: "存量经营", detail: "ROI 2.18，老客复购小幅提升", impact: "+0.04", weight: 21, tone: "ok" },
        { name: "权益业务", detail: "ROI 2.05，银行渠道核销拉升", impact: "+0.03", weight: 16, tone: "ok" },
        { name: "其他渠道", detail: "CPA 渠道小幅波动", impact: "-0.05", weight: 26, tone: "warn" }
      ],
      relatedIssues: ["roi-xinmeiti"],
      relatedAlerts: ["alert-roi"],
      boards: ["存量经营分析（江总）", "存量全部渠道收入"],
      question: "近 7 日整体 ROI 1.82、低于目标 2.10，帮我按渠道拆解下滑原因，并给出可执行的止损建议。"
    },
    {
      id: "orders",
      label: "近 7 日有效订单",
      short: "有效订单",
      description: "剔除退单后的有效订单量，含号卡与权益业务",
      agg: "sum",
      format: "int",
      deltaMode: "relative",
      goodUp: true,
      target: 8000,
      targetMode: "min",
      footRight: "目标 8,000 单",
      tooltipFormat: ",.0f",
      axisFormat: "",
      series: [1150, 1165, 1179, 1191, 1201, 1206, 1208, 1206, 1200, 1190, 1178, 1165, 1150, 1137, 1124, 1114, 1107, 1104, 1105, 1109, 1118, 1129, 1143, 1158, 1173, 1188, 1200, 1210, 1217, 1219, 1218, 1213, 1205, 1193, 1180, 1166, 1151, 1139, 1128, 1120, 1116, 1116, 1119, 1127, 1138, 1151, 1182, 1168, 1142, 1150, 1168, 1192, 1147, 1218, 1195, 1162, 1184, 1221, 1240, 1206],
      aiInsight: "近 7 日有效订单 8,426 单，环比 +3.4%，已超过 8,000 单的目标。号卡与权益业务贡献主要增量，退单率保持稳定。",
      aiAction: "保持当前投放结构，优先保障号卡与权益业务的承接页与库存。",
      drivers: [
        { name: "号卡业务", detail: "新增号卡订单 1,120 单", impact: "+2.4%", weight: 55, tone: "primary" },
        { name: "权益业务", detail: "立减金活动带动下单", impact: "+1.6%", weight: 36, tone: "primary" },
        { name: "新媒体渠道", detail: "订单量基本持平", impact: "0.0%", weight: 20, tone: "muted" },
        { name: "退单影响", detail: "退单率 1.24%，影响约 -0.6%", impact: "-0.6%", weight: 14, tone: "warn" }
      ],
      relatedIssues: [],
      relatedAlerts: ["alert-report"],
      boards: ["号卡订单数据", "权益订单数据"],
      question: "近 7 日有效订单增长 3.4%，帮我拆解号卡与权益业务的增量来源，以及退单带来的影响。"
    },
    {
      id: "cvr",
      label: "首购转化率",
      short: "转化率",
      description: "新客访问到首单支付的转化率，近 7 日日均值",
      agg: "avg",
      format: "percent2",
      deltaMode: "point",
      goodUp: true,
      target: 0.032,
      targetMode: "min",
      footRight: "目标 3.20%",
      tooltipFormat: ".2%",
      axisFormat: ".1%",
      series: [0.0324, 0.0326, 0.0327, 0.0329, 0.033, 0.0331, 0.0331, 0.0331, 0.033, 0.0329, 0.0328, 0.0326, 0.0325, 0.0324, 0.0322, 0.0321, 0.0321, 0.032, 0.032, 0.0321, 0.0322, 0.0323, 0.0325, 0.0327, 0.0328, 0.033, 0.0332, 0.0333, 0.0333, 0.0334, 0.0334, 0.0333, 0.0332, 0.0331, 0.033, 0.0328, 0.0327, 0.0326, 0.0325, 0.0324, 0.0323, 0.0323, 0.0324, 0.0325, 0.0326, 0.0328, 0.0319, 0.0322, 0.0326, 0.0327, 0.0325, 0.0324, 0.0325, 0.0348, 0.0345, 0.0339, 0.0341, 0.0343, 0.0344, 0.0334],
      aiInsight: "首购转化率 3.42%，环比提升 0.18pt，已达成 3.20% 的目标。新人券包承接页改版后，转化持续改善。",
      aiAction: "将新人券包承接页的改版方案复用到其他渠道，持续观察首购转化是否稳定在目标区间。",
      drivers: [
        { name: "新人券包承接页", detail: "首屏改版后转化率 +0.12pt", impact: "+0.12pt", weight: 67, tone: "primary" },
        { name: "权益业务", detail: "立减金核销率提升", impact: "+0.05pt", weight: 28, tone: "primary" },
        { name: "其他因素", detail: "渠道结构变化", impact: "+0.01pt", weight: 5, tone: "muted" }
      ],
      relatedIssues: [],
      relatedAlerts: [],
      boards: ["号卡提单数据"],
      question: "首购转化率近 7 日提升 0.18pt，帮我看看哪些承接页和人群贡献最大，如何保持？"
    },
    {
      id: "cac",
      label: "新客获客成本",
      short: "获客成本",
      description: "新客首单获客成本（CAC），近 7 日日均值",
      agg: "avg",
      format: "currency2",
      deltaMode: "relative",
      goodUp: false,
      target: 38,
      targetMode: "max",
      footRight: "目标 ¥38.00",
      tooltipFormat: "¥,.2f",
      axisFormat: "",
      series: [37.4, 37.71, 37.99, 38.24, 38.44, 38.58, 38.64, 38.63, 38.55, 38.41, 38.22, 38.01, 37.78, 37.56, 37.36, 37.21, 37.11, 37.09, 37.13, 37.25, 37.43, 37.67, 37.95, 38.25, 38.56, 38.86, 39.12, 39.33, 39.48, 39.56, 39.57, 39.51, 39.38, 39.2, 38.99, 38.77, 38.54, 38.34, 38.17, 38.06, 38.02, 38.04, 38.14, 38.31, 38.54, 38.81, 37.5, 37.7, 37.9, 38.1, 38, 38.2, 37.9, 41.2, 41.8, 42.1, 41.9, 42.6, 42.8, 42.7],
      aiInsight: "新客获客成本 ¥42.16，环比上涨 11.2%，高于目标 ¥38.00。晚间竞价加剧是主因，建议收紧低意向人群出价。",
      aiAction: "把晚间 20–23 点低意向人群的出价下调 10%，并将预算向老客复购倾斜。",
      drivers: [
        { name: "晚间时段竞价", detail: "20–23 点出价上涨 18%", impact: "+¥3.4", weight: 82, tone: "danger" },
        { name: "新媒体素材", detail: "CTR 下滑导致点击成本上升", impact: "+¥1.1", weight: 26, tone: "warn" },
        { name: "存量经营", detail: "老客复购拉低整体获客成本", impact: "-¥0.3", weight: 7, tone: "ok" }
      ],
      relatedIssues: [],
      relatedAlerts: ["alert-roi"],
      boards: ["存量全部渠道收入"],
      question: "新客获客成本近 7 日上涨到 ¥42.16，高于目标 ¥38，帮我定位是哪些渠道和时段拉高的？"
    },
    {
      id: "redeem",
      label: "权益核销率",
      short: "核销率",
      description: "已领取权益在有效期内完成核销的比例，近 7 日日均值",
      agg: "avg",
      format: "percent1",
      deltaMode: "point",
      goodUp: true,
      target: 0.65,
      targetMode: "min",
      footRight: "目标 65.0%",
      tooltipFormat: ".2%",
      axisFormat: ".1%",
      series: [0.665, 0.6665, 0.6678, 0.669, 0.6699, 0.6705, 0.6708, 0.6707, 0.6702, 0.6695, 0.6685, 0.6673, 0.6661, 0.6649, 0.6639, 0.663, 0.6625, 0.6623, 0.6625, 0.663, 0.6638, 0.6649, 0.6663, 0.6677, 0.6692, 0.6706, 0.6719, 0.6728, 0.6735, 0.6739, 0.6738, 0.6735, 0.6728, 0.6718, 0.6707, 0.6695, 0.6683, 0.6672, 0.6663, 0.6657, 0.6654, 0.6655, 0.6659, 0.6667, 0.6677, 0.669, 0.659, 0.661, 0.662, 0.664, 0.665, 0.663, 0.666, 0.679, 0.681, 0.683, 0.686, 0.687, 0.689, 0.684],
      aiInsight: "权益核销率 68.4%，环比提升 2.1pt，已达成 65.0% 的目标。银行渠道立减金核销拉动明显。",
      aiAction: "提炼银行渠道的领取与核销链路，复用到期权益的二次提醒。",
      drivers: [
        { name: "银行渠道立减金", detail: "核销率 74%，为各渠道最高", impact: "+1.4pt", weight: 66, tone: "primary" },
        { name: "权益中心改版", detail: "领取路径缩短", impact: "+0.5pt", weight: 24, tone: "primary" },
        { name: "用户活跃", detail: "周末活跃回升", impact: "+0.2pt", weight: 10, tone: "muted" }
      ],
      relatedIssues: [],
      relatedAlerts: [],
      boards: ["权益订单数据"],
      question: "权益核销率近 7 日提升 2.1pt，帮我分析各渠道的贡献，以及还能提升的空间。"
    },
    {
      id: "complaint",
      label: "客服投诉率",
      short: "投诉率",
      description: "客服投诉订单量 / 有效订单量，近 7 日日均值",
      agg: "avg",
      format: "percent2",
      deltaMode: "point",
      goodUp: false,
      target: 0.01,
      targetMode: "max",
      footRight: "目标 ≤ 1.00%",
      tooltipFormat: ".2%",
      axisFormat: ".1%",
      series: [0.0097, 0.0098, 0.0099, 0.01, 0.0101, 0.0101, 0.0101, 0.0101, 0.01, 0.0099, 0.0098, 0.0097, 0.0095, 0.0094, 0.0093, 0.0092, 0.0091, 0.009, 0.009, 0.0091, 0.0091, 0.0092, 0.0093, 0.0094, 0.0096, 0.0097, 0.0098, 0.0099, 0.0099, 0.0099, 0.0099, 0.0098, 0.0097, 0.0096, 0.0095, 0.0093, 0.0092, 0.0091, 0.0089, 0.0089, 0.0088, 0.0088, 0.0088, 0.0089, 0.0089, 0.0091, 0.0101, 0.0099, 0.0098, 0.0097, 0.0099, 0.0098, 0.0096, 0.0088, 0.0087, 0.0085, 0.0086, 0.0084, 0.0087, 0.0085],
      aiInsight: "客服投诉率 0.86%，环比下降 0.12pt，处于 1.00% 的目标区间内，物流与客服话术改善见效。",
      aiAction: "保持当前处理时效，持续跟踪新媒体渠道的物流类投诉。",
      drivers: [
        { name: "物流时效改善", detail: "平均签收时长缩短 6 小时", impact: "-0.07pt", weight: 60, tone: "ok" },
        { name: "客服话术升级", detail: "首次解决率提升", impact: "-0.05pt", weight: 40, tone: "ok" }
      ],
      relatedIssues: [],
      relatedAlerts: [],
      boards: ["存量经营分析（江总）"],
      question: "客服投诉率降到 0.86%，帮我确认改善主要来自哪些环节，哪里还可能有反弹风险？"
    },
    {
      id: "refund",
      label: "退单率",
      short: "退单率",
      description: "退单量 / 有效订单量，近 7 日日均值",
      agg: "avg",
      format: "percent2",
      deltaMode: "point",
      goodUp: false,
      target: 0.015,
      targetMode: "max",
      footRight: "目标 ≤ 1.50%",
      tooltipFormat: ".2%",
      axisFormat: ".1%",
      series: [0.0122, 0.0123, 0.0124, 0.0125, 0.0126, 0.0126, 0.0126, 0.0126, 0.0126, 0.0125, 0.0124, 0.0123, 0.0122, 0.0121, 0.012, 0.0119, 0.0119, 0.0119, 0.0119, 0.0119, 0.012, 0.012, 0.0121, 0.0122, 0.0124, 0.0125, 0.0126, 0.0126, 0.0127, 0.0127, 0.0127, 0.0126, 0.0126, 0.0125, 0.0124, 0.0123, 0.0122, 0.0121, 0.012, 0.012, 0.0119, 0.0119, 0.012, 0.012, 0.0121, 0.0122, 0.012, 0.0121, 0.0122, 0.012, 0.0122, 0.0121, 0.0121, 0.0122, 0.0124, 0.0123, 0.0125, 0.0126, 0.0124, 0.0124],
      aiInsight: "退单率 1.24%，环比上升 0.03pt，仍在 1.50% 的目标内，但新媒体渠道的冲动下单后退单有所增加。",
      aiAction: "在新媒体渠道下单页增加权益使用说明，降低因预期不符带来的退单。",
      drivers: [
        { name: "新媒体渠道", detail: "冲动下单后退单增加", impact: "+0.03pt", weight: 78, tone: "warn" },
        { name: "权益业务", detail: "定金类订单退款回落", impact: "-0.01pt", weight: 22, tone: "ok" }
      ],
      relatedIssues: [],
      relatedAlerts: [],
      boards: ["权益订单数据"],
      question: "退单率环比上升 0.03pt，帮我看看是哪些渠道、哪些权益产品带来的退单？"
    }
  ];

  const sum = list => list.reduce((total, item) => total + item, 0);
  const avg = list => (list.length ? sum(list) / list.length : 0);

  function groupThousands(value, digits) {
    const fixed = Number(value).toFixed(digits);
    const parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  function formatMetricValue(metric, value) {
    if (metric.format === "wan") return "¥" + (value / 10000).toFixed(1) + "万";
    if (metric.format === "int") return groupThousands(value, 0);
    if (metric.format === "decimal2") return Number(value).toFixed(2);
    if (metric.format === "currency2") return "¥" + Number(value).toFixed(2);
    if (metric.format === "percent2") return (value * 100).toFixed(2) + "%";
    if (metric.format === "percent1") return (value * 100).toFixed(1) + "%";
    return String(value);
  }

  function formatDelta(metric, value, prevValue) {
    if (metric.deltaMode === "point") {
      const diff = (value - prevValue) * 100;
      const text = (diff >= 0 ? "+" : "-") + Math.abs(diff).toFixed(2) + "pt";
      const flat = Math.abs(diff) < 0.005;
      return { text, diff, tone: flat ? "flat" : ((diff > 0) === metric.goodUp ? "good" : "bad") };
    }
    const pct = prevValue ? (value / prevValue - 1) * 100 : 0;
    const text = (pct >= 0 ? "+" : "-") + Math.abs(pct).toFixed(1) + "%";
    const flat = Math.abs(pct) < 0.05;
    return { text, diff: pct, tone: flat ? "flat" : ((pct > 0) === metric.goodUp ? "good" : "bad") };
  }

  function statusOf(metric, value) {
    if (metric.target === null || metric.target === undefined) return { tone: "ok", text: "正常" };
    const gap = metric.targetMode === "min" ? (1 - value / metric.target) * 100 : (value / metric.target - 1) * 100;
    if (gap <= 0.0001) return { tone: "ok", text: metric.targetMode === "min" ? "达成目标" : "处于目标内" };
    const percent = Math.round(gap);
    return {
      tone: gap > 8 ? "danger" : "warn",
      text: (metric.targetMode === "min" ? "低于目标 " : "高于目标 ") + Math.max(1, percent) + "%"
    };
  }

  /** 指标卡 / 抽屉里的迷你趋势线：返回 SVG path，宽 220 高 44 的 viewBox */
  function sparkGeometry(values, width = 220, height = 44, pad = 5) {
    const list = (values || []).map(Number).filter(Number.isFinite);
    if (list.length < 2) return { line: "", area: "" };
    const min = Math.min.apply(null, list);
    const max = Math.max.apply(null, list);
    const span = max - min || 1;
    const points = list.map((value, index) => [
      (index / (list.length - 1)) * width,
      (1 - (value - min) / span) * (height - pad * 2) + pad
    ]);
    let line = "M" + points[0][0].toFixed(2) + "," + points[0][1].toFixed(2);
    for (let index = 1; index < points.length; index += 1) {
      const prev = points[index - 1];
      const point = points[index];
      const midX = ((prev[0] + point[0]) / 2).toFixed(2);
      line += " C" + midX + "," + prev[1].toFixed(2) + " " + midX + "," + point[1].toFixed(2) + " " + point[0].toFixed(2) + "," + point[1].toFixed(2);
    }
    const first = points[0];
    const last = points[points.length - 1];
    const area = line + " L" + last[0].toFixed(2) + "," + height + " L" + first[0].toFixed(2) + "," + height + " Z";
    return { line, area };
  }

  /**
   * 每个指标可切换的计算规则（口径）。factor 是演示数据按规则换算的系数，
   * 让「改口径」后指标卡、趋势、达标状态立即按新口径重算；术语用于把自然语言公式匹配到规则。
   */
  const RULE_OPTIONS = {
    spend: [
      { id: "cash", label: "现金消耗", expression: "SUM(cost)", description: "各渠道实际现金花费合计（默认口径）", factor: 1, aliases: ["现金消耗", "实际消耗", "实际花费"], numeratorTerms: ["现金消耗", "消耗", "花费", "cost"], denominatorTerms: [] },
      { id: "cost_rebate", label: "含返点消耗", expression: "SUM(cost) + SUM(rebate)", description: "现金消耗 + 各渠道返点", factor: 1.05, aliases: ["含返点", "含返点消耗", "加返点", "返点"], numeratorTerms: ["含返点消耗", "含返点", "消耗"], denominatorTerms: [] },
      { id: "book_cost", label: "账面消耗", expression: "SUM(book_cost)", description: "按账面折算系数计算的账面消耗", factor: 1.08, aliases: ["账面消耗", "账面"], numeratorTerms: ["账面消耗", "账面", "book_cost"], denominatorTerms: [] }
    ],
    roi: [
      { id: "revenue_cost", label: "收入 ÷ 消耗", expression: "SUM(revenue) / SUM(cost)", description: "收入 ÷ 现金消耗，先分别汇总再相除（默认口径）", factor: 1, aliases: ["收入", "营收", "revenue"], numeratorTerms: ["收入", "营收", "revenue"], denominatorTerms: ["消耗", "花费", "cost"] },
      { id: "gmv_cost", label: "订单金额 ÷ 消耗", expression: "SUM(order_amount) / SUM(cost)", description: "订单金额（GMV）÷ 现金消耗，含未支付 / 退款订单", factor: 1.12, aliases: ["订单金额", "成交金额", "gmv"], numeratorTerms: ["订单金额", "成交金额", "gmv"], denominatorTerms: ["消耗", "花费", "cost"] },
      { id: "pay_amount_cost", label: "实付金额 ÷ 消耗", expression: "SUM(pay_amount) / SUM(cost)", description: "实付金额（自营收入）÷ 现金消耗", factor: 0.98, aliases: ["实付金额", "实付", "pay_amount"], numeratorTerms: ["实付金额", "实付"], denominatorTerms: ["消耗", "花费", "cost"] },
      { id: "net_revenue_cost", label: "净收入 ÷ 消耗", expression: "SUM(real_pay_amount) / SUM(cost)", description: "净收入（已剔除退款与手续费）÷ 现金消耗", factor: 0.93, aliases: ["净收入", "剔除退款", "不含退款", "扣除退款", "扣掉退款", "去掉退款", "去除退款", "real_pay_amount"], numeratorTerms: ["净收入", "剔除退款", "不含退款", "real_pay_amount"], denominatorTerms: ["消耗", "花费", "cost"] }
    ],
    orders: [
      { id: "valid_orders", label: "有效提单数", expression: "COUNT(DISTINCT valid_orders)", description: "有效提单数，排除下单失败并按订单去重（默认口径）", factor: 1, aliases: ["有效提单", "排除下单失败", "下单失败"], numeratorTerms: ["有效提单", "有效提单数", "valid_orders"], denominatorTerms: [] },
      { id: "success_orders", label: "支付成功订单数", expression: "COUNT(DISTINCT success_orders)", description: "支付成功的订单数，按订单去重", factor: 0.84, aliases: ["支付成功", "只算支付成功", "只看支付成功", "只统计支付成功"], numeratorTerms: ["支付成功", "支付成功订单", "success_orders"], denominatorTerms: [] },
      { id: "conversion", label: "平台回传转化数", expression: "SUM(conversion)", description: "广告平台回传的转化数，与站内支付成功不是同一件事", factor: 0.95, aliases: ["平台回传", "回传转化", "转化数"], numeratorTerms: ["平台回传", "转化数", "conversion"], denominatorTerms: [] },
      { id: "order_cnt", label: "订单数", expression: "SUM(order_cnt)", description: "订单数量，不区分订单状态", factor: 1.06, aliases: ["订单数", "所有订单", "含退款订单"], numeratorTerms: ["订单数", "order_cnt"], denominatorTerms: [] }
    ],
    cvr: [
      { id: "first_purchase_visit", label: "首购人数 ÷ 访问人数", expression: "首购人数 / 访问人数 × 100", description: "新客访问到首单支付的转化率（默认口径）", factor: 1, aliases: ["访问人数", "访问", "uv"], numeratorTerms: ["首购人数", "首购用户", "首购"], denominatorTerms: ["访问人数", "访问", "uv"] },
      { id: "first_purchase_click", label: "首购人数 ÷ 点击人数", expression: "首购人数 / 点击人数 × 100", description: "按点击人数计算首购转化率", factor: 1.35, aliases: ["按点击", "点击人数", "点击"], numeratorTerms: ["首购人数", "首购用户", "首购"], denominatorTerms: ["点击人数", "点击", "click"] },
      { id: "first_purchase_activate", label: "首购人数 ÷ 激活人数", expression: "首购人数 / 激活人数 × 100", description: "按激活人数计算首购转化率", factor: 0.72, aliases: ["按激活", "激活人数", "激活"], numeratorTerms: ["首购人数", "首购用户", "首购"], denominatorTerms: ["激活人数", "激活", "activate"] }
    ],
    cac: [
      { id: "cost_new_users", label: "现金消耗 ÷ 新客数", expression: "SUM(cost) / COUNT(DISTINCT 新客)", description: "新客首单获客成本（默认口径）", factor: 1, aliases: ["新客数", "新客", "获客数"], numeratorTerms: ["现金消耗", "消耗", "花费", "cost"], denominatorTerms: ["新客数", "新客", "获客数"] },
      { id: "cost_success_users", label: "现金消耗 ÷ 成功用户数", expression: "SUM(cost) / COUNT(DISTINCT success_users)", description: "按支付成功用户数计算获客成本", factor: 0.82, aliases: ["成功用户数", "成功用户", "支付成功用户", "成功人数"], numeratorTerms: ["现金消耗", "消耗", "花费", "cost"], denominatorTerms: ["成功用户数", "成功用户", "支付成功用户", "成功"] },
      { id: "cost_rebate_new", label: "含返点消耗 ÷ 新客数", expression: "(SUM(cost) + SUM(rebate)) / COUNT(DISTINCT 新客)", description: "包含返点的消耗口径", factor: 1.05, aliases: ["含返点消耗", "含返点", "返点"], numeratorTerms: ["含返点消耗", "含返点", "消耗"], denominatorTerms: ["新客数", "新客", "获客数"] }
    ],
    redeem: [
      { id: "redeemed_claimed", label: "核销数 ÷ 领取数", expression: "核销数 / 领取数 × 100", description: "已领取权益在有效期内完成核销的比例（默认口径）", factor: 1, aliases: ["领取数", "领取"], numeratorTerms: ["核销数", "核销"], denominatorTerms: ["领取数", "领取"] },
      { id: "redeemed_issued", label: "核销数 ÷ 发放数", expression: "核销数 / 发放数 × 100", description: "按发放量计算核销率", factor: 1.15, aliases: ["发放数", "按发放", "发放量"], numeratorTerms: ["核销数", "核销"], denominatorTerms: ["发放数", "发放", "发放量"] }
    ],
    complaint: [
      { id: "complaints_orders", label: "投诉订单量 ÷ 有效订单量", expression: "投诉订单量 / 有效订单量 × 100", description: "客服投诉订单量占有效订单量的比例（默认口径）", factor: 1, aliases: ["投诉订单", "订单量"], numeratorTerms: ["投诉订单量", "投诉订单", "投诉量"], denominatorTerms: ["有效订单量", "有效订单", "订单量"] },
      { id: "complaints_users", label: "投诉用户数 ÷ 有效用户数", expression: "投诉用户数 / 有效用户数 × 100", description: "按投诉用户占比计算投诉率", factor: 0.93, aliases: ["投诉用户数", "投诉用户", "投诉人数", "用户数"], numeratorTerms: ["投诉用户数", "投诉用户", "投诉人数"], denominatorTerms: ["有效用户数", "有效用户", "用户数"] }
    ],
    refund: [
      { id: "refunded_orders", label: "退单量 ÷ 有效订单量", expression: "退单量 / 有效订单量 × 100", description: "退单量占有效订单量的比例（默认口径）", factor: 1, aliases: ["退单量", "退单数", "订单量"], numeratorTerms: ["退单量", "退单数", "退单"], denominatorTerms: ["有效订单量", "有效订单", "订单量"] },
      { id: "refund_amount", label: "退款金额 ÷ 实付金额", expression: "退款金额 / 实付金额 × 100", description: "按金额口径计算退款率", factor: 1.08, aliases: ["退款金额", "金额口径", "实付金额"], numeratorTerms: ["退款金额", "退款", "退单金额"], denominatorTerms: ["实付金额", "实付", "支付金额"] }
    ]
  };

  /** 指标的定性解读（不带旧数值 / 旧目标，数值部分由 buildMetric 用当前口径现算） */
  const AI_COMMENTS = {
    spend: "增量主要来自新媒体渠道晚间时段加价，但 ROI 未同步改善。建议关注投放结构，而不是继续加量。",
    roi: "新媒体渠道连续 3 日低于目标线，是主要拖累项；存量经营与权益业务保持稳健。",
    orders: "号卡与权益业务贡献主要增量，退单率保持稳定。",
    cvr: "新人券包承接页改版后，转化持续改善。",
    cac: "晚间竞价加剧是主因，建议收紧低意向人群出价。",
    redeem: "银行渠道立减金核销拉动明显。",
    complaint: "物流与客服话术改善见效。",
    refund: "需关注新媒体渠道的冲动下单退款。"
  };

  function footTextFor(def, target) {
    if (target === null || target === undefined) return def.footRight || "";
    const text = formatMetricValue(def, target);
    if (def.targetMode === "max") return "目标 ≤ " + text;
    if (def.id === "orders") return "目标 " + text + " 单";
    return "目标 " + text;
  }

  /** 按指定计算规则 / 达标值重算一个指标（不改动原始定义，返回新的指标对象） */
  function buildMetric(def, overrides = {}) {
    const rules = RULE_OPTIONS[def.id] || [];
    const rule = rules.find(item => item.id === overrides.ruleId) || rules[0] || null;
    const line = normalizeLine(overrides.line);
    const preset = line !== ALL_LINES ? LINE_PRESETS[line] : null;
    const lineFactor = preset && preset.metrics && Number(preset.metrics[def.id]) ? Number(preset.metrics[def.id]) : 1;
    const factor = (rule && Number(rule.factor) ? Number(rule.factor) : 1) * lineFactor;
    const decimals = def.format === "int" ? 0 : 4;
    const series = factor === 1 ? def.series.slice() : def.series.map(value => Number((value * factor).toFixed(decimals)));
    let target = overrides.target === undefined ? def.target : overrides.target;
    if (preset && target !== null && target !== undefined && def.agg === "sum") {
      target = def.format === "int" ? Math.max(1, Math.round(target * preset.weight)) : Number((target * preset.weight).toFixed(2));
    }
    const merged = { ...def, target };
    const last7 = series.slice(-7);
    const prev7 = series.slice(-14, -7);
    const value = def.agg === "sum" ? sum(last7) : avg(last7);
    const prevValue = def.agg === "sum" ? sum(prev7) : avg(prev7);
    const deltaInfo = formatDelta(merged, value, prevValue);
    const status = statusOf(merged, value);
    const spark = sparkGeometry(series.slice(-14));
    const sparkColor = status.tone === "danger"
      ? "var(--pv-ah-chart-danger)"
      : status.tone === "warn" ? "var(--pv-ah-chart-warn)" : "var(--pv-ah-chart-main)";
    const kpiText = formatMetricValue(def, value);
    const prevText = formatMetricValue(def, prevValue);
    const statusPart = target !== null && target !== undefined ? "，" + status.text : "";
    const rulePart = rules.length && rule && rule.id !== rules[0].id ? " 当前按「" + rule.label + "」口径计算。" : "";
    const linePrefix = preset ? "【" + line + "】" : "";
    const aiInsight = `${linePrefix}${def.label} ${kpiText}，环比 ${deltaInfo.text}${statusPart}。${AI_COMMENTS[def.id] || ""}${rulePart}`;
    return {
      ...def,
      series,
      value,
      prevValue,
      kpiText,
      prevText,
      deltaInfo,
      status,
      spark,
      sparkColor,
      rule,
      rules,
      target,
      footRight: footTextFor(def, target),
      description: rule && rule.description ? rule.description : def.description,
      aiInsight
    };
  }

  function resolveMetric(id, overrides = {}) {
    const def = METRIC_DEFS.find(item => item.id === id);
    return def ? buildMetric(def, overrides || {}) : null;
  }

  const METRICS = METRIC_DEFS.map(def => buildMetric(def));
  const METRIC_MAP = {};
  METRICS.forEach(metric => { METRIC_MAP[metric.id] = metric; });

  const CHANNEL_ROI = [
    { category: "新媒体", value: 1.42, below: true, group: "低于目标" },
    { category: "存量经营", value: 2.18, below: false, group: "达标" },
    { category: "号卡业务", value: 1.96, below: true, group: "低于目标" },
    { category: "权益业务", value: 2.05, below: true, group: "低于目标" },
    { category: "CPA", value: 1.71, below: true, group: "低于目标" }
  ];
  const CHANNEL_ROI_TARGET = 2.1;
  function channelsForLine(line) {
    const preset = LINE_PRESETS[normalizeLine(line)];
    return (preset && preset.channels ? preset.channels : CHANNEL_ROI).map(item => ({ ...item }));
  }

  const ISSUES = [
    {
      id: "roi-xinmeiti",
      severity: "high",
      severityLabel: "高",
      severityText: "建议今日处理",
      tone: "danger",
      category: "业务波动",
      title: "新媒体渠道 ROI 连续 3 天低于目标",
      summary: "素材衰减叠加晚间时段加价，新媒体 ROI 近 3 日跌至 1.42，拖累整体 ROI 下降 0.17。",
      time: "今天 09:12",
      impact: "预计影响本周毛利 ¥12.4 万",
      finding: "新媒体渠道 12-27 至 12-29 连续 3 天 ROI 低于 1.50 的预警线，最新值 1.42，较上周同期下降 16.8%。同时该渠道消耗仍在上涨，属于典型的「加量不增效」。",
      evidence: [
        { label: "近 3 日新媒体 ROI", value: "1.42", hint: "预警线 1.50 · 目标 1.80" },
        { label: "对整体 ROI 影响", value: "-0.17", hint: "贡献 61% 的降幅" },
        { label: "晚间时段消耗占比", value: "46%", hint: "环比 +9pt，转化未同步提升" }
      ],
      chart: {
        type: "line",
        days: 14,
        values: [1.72, 1.70, 1.69, 1.71, 1.68, 1.66, 1.64, 1.61, 1.58, 1.55, 1.50, 1.47, 1.44, 1.42],
        symbol: "新媒体 ROI",
        compareName: "目标线",
        compareLabel: "目标 1.80",
        compareValue: 1.8,
        format: ".2f",
        axisFormat: ".2f"
      },
      causes: [
        "达人素材同质化，CTR 连续 5 日下滑",
        "晚间 20–23 点加价 18%，但转化率未同步提升",
        "落地页首屏加载耗时上升至 2.8 秒"
      ],
      recommendations: [
        "暂停新媒体渠道 ROI 低于 1.5 的 3 个计划，将预算转向存量经营",
        "今明两天补充 2 组新素材，并复投历史高转化计划",
        "今晚起将晚间时段出价下调 10%，观察 ROI 是否回到 1.6 以上"
      ],
      question: "帮我深入分析新媒体渠道近 3 天 ROI 持续低于目标的原因，并给出今天可执行的预算与素材调整建议。",
      board: "存量全部渠道收入",
      relatedAlerts: ["alert-roi"],
      relatedMetrics: ["roi", "spend"]
    },
    {
      id: "report-delay",
      severity: "medium",
      severityLabel: "中",
      severityText: "建议今日跟进",
      tone: "warn",
      category: "数据质量",
      title: "广告计划日报表产出延迟 42 分钟",
      summary: "上游 StarRocks 分区写入排队，广告计划日报表 08:42 才完成产出，3 张下游看板在 08:30 未按时刷新。",
      time: "今天 08:46",
      impact: "影响 3 张看板、12 位订阅用户",
      finding: "广告计划日报表今日 08:42 完成产出，较 08:00 的 SLA 晚 42 分钟，近 7 天产出耗时呈上升趋势。下游「新媒体日报」「CPA 投放日报」「大盘经营早报」的 08:30 订阅推送未按时刷新。",
      evidence: [
        { label: "今日产出耗时", value: "142 分钟", hint: "SLA 100 分钟" },
        { label: "延迟时长", value: "42 分钟", hint: "较昨日 +18 分钟" },
        { label: "受影响看板", value: "3 张", hint: "12 位订阅用户" }
      ],
      chart: {
        type: "line",
        days: 7,
        values: [98, 92, 101, 108, 112, 124, 142],
        symbol: "产出耗时（分钟）",
        compareName: "SLA 100 分钟",
        compareLabel: "SLA 100 分钟",
        compareValue: 100,
        format: ".0f",
        axisFormat: ".0f"
      },
      causes: [
        "StarRocks 凌晨批量任务与上游同步时间重叠",
        "广告计划表分区键缺少过滤，全表扫描耗时增加",
        "调度重试 2 次后才成功，08:00 的补跑窗口已错过"
      ],
      recommendations: [
        "将广告计划日报调度提前至 01:30，避开同步高峰",
        "今日内补齐分区过滤条件，把产出耗时压回 100 分钟以内",
        "为该表产出配置 08:20 的延迟告警，提前通知看板订阅人"
      ],
      question: "广告计划日报表今天延迟 42 分钟，帮我看下上游任务耗时与影响范围，并给出调度优化建议。",
      board: "新媒体",
      relatedAlerts: ["alert-report"],
      relatedMetrics: ["spend", "orders"]
    },
    {
      id: "idle-boards",
      severity: "low",
      severityLabel: "低",
      severityText: "本周可处理",
      tone: "info",
      category: "资产治理",
      title: "3 张投放类看板连续 30 天零访问",
      summary: "「新媒体日报」「CPA 投放日报」等 3 张看板 30 天内无访问，其中 2 张仍有 6 位用户在看板权限组中。",
      time: "今天 08:00",
      impact: "可回收 6 项冗余授权",
      finding: "过去 30 天内有 3 张投放类看板访问次数为 0，近 90 天访问均低于 5 次；其中 2 张看板仍被 4 位用户、2 个权限组引用。建议与负责人确认是否归档或下线。",
      evidence: [
        { label: "零访问看板", value: "3 张", hint: "统计口径：近 30 天访问次数 = 0" },
        { label: "冗余授权", value: "6 项", hint: "涉及 4 位用户、2 个权限组" },
        { label: "可节省维护成本", value: "约 2 人天/月", hint: "口径统一与日常巡检" }
      ],
      boards: [
        { name: "新媒体日报", lastVisit: "32 天前", users: 4, owner: "林金维", suggest: "确认归档" },
        { name: "CPA 投放日报", lastVisit: "45 天前", users: 2, owner: "李雨航", suggest: "回收权限" },
        { name: "达人投放周报", lastVisit: "61 天前", users: 0, owner: "黄佩贤", suggest: "申请下线" }
      ],
      causes: [
        "看板已迁移到新版「数据看板」，旧入口未同步下线",
        "部分权限组仍保留旧看板授权，没有随人员调岗回收",
        "缺少看板访问量与最后访问时间的巡检提醒"
      ],
      recommendations: [
        "分别联系 3 位看板负责人，确认业务是否仍在使用",
        "对确认不再使用的看板执行归档，并回收对应权限组授权",
        "在看板管理中增加「30 天零访问」筛选条件，每月巡检一次"
      ],
      question: "有 3 张投放类看板连续 30 天零访问，帮我列出它们的使用与授权情况，并给出归档或下线的处理建议。",
      board: "看板管理",
      relatedAlerts: [],
      relatedMetrics: []
    }
  ];
  const ISSUE_MAP = {};
  ISSUES.forEach(issue => { ISSUE_MAP[issue.id] = issue; });

  const ALERTS = [
    {
      id: "alert-roi",
      severity: "high",
      severityLabel: "高",
      tone: "danger",
      category: "业务波动",
      title: "整体 ROI 低于目标阈值",
      summary: "近 7 日整体 ROI 为 1.82，低于目标 2.10；新媒体渠道近 3 日持续走弱。",
      time: "今天 09:12",
      status: "待处理",
      statusTone: "danger",
      source: "指标监控 · 投放 ROI 日报",
      owner: "曾祥竞",
      channel: "飞书 · 数据告警群 + 负责人私聊",
      triggeredAt: "今天 09:12",
      ruleId: "AL-20261229-01",
      relatedMetrics: ["roi", "spend"],
      relatedIssues: ["roi-xinmeiti"],
      aiNote: "主要受新媒体渠道素材衰减与晚间加价影响，存量经营与权益业务表现稳健。建议先暂停 3 个低 ROI 计划并补充新素材，预计 2–3 天可将整体 ROI 拉回 1.95 以上。",
      suggestion: "优先暂停新媒体渠道 ROI < 1.5 的计划，今晚下调晚间出价 10%，并复盘素材。",
      timeline: [
        { time: "今天 09:12", text: "规则命中：近 7 日 ROI 1.82 < 目标 2.10", done: true },
        { time: "今天 09:12", text: "已通过飞书通知「数据告警群」及负责人曾祥竞", done: true },
        { time: "今天 09:15", text: "AI 已生成归因摘要，等待负责人确认处理", done: false }
      ],
      question: "告警「整体 ROI 低于目标阈值」已触发，帮我分析原因并排一个今天可执行的处理顺序。"
    },
    {
      id: "alert-report",
      severity: "medium",
      severityLabel: "中",
      tone: "warn",
      category: "数据质量",
      title: "核心日报表产出延迟",
      summary: "广告计划日报表延迟 42 分钟完成，3 张下游看板在 08:30 未按时刷新。",
      time: "今天 08:40",
      status: "处理中",
      statusTone: "warn",
      source: "任务调度监控 · 核心报表",
      owner: "林金维",
      channel: "飞书 · 数据告警群",
      triggeredAt: "今天 08:40",
      ruleId: "AL-20261229-02",
      relatedMetrics: ["orders", "spend"],
      relatedIssues: ["report-delay"],
      aiNote: "延迟主要来自 StarRocks 两个批量任务重叠执行，广告计划表的分区过滤缺失放大了扫描耗时。数据已在 08:42 补齐，不会影响后续口径，但需要调整调度与 SQL。",
      suggestion: "先把广告计划日报调度提前到 01:30，并在 08:20 设置延迟告警，避免订阅用户空等。",
      timeline: [
        { time: "今天 08:00", text: "调度任务未在 SLA 内完成，自动重试第 1 次", done: true },
        { time: "今天 08:30", text: "3 张下游看板未按订阅时间刷新", done: true },
        { time: "今天 08:40", text: "触发产出延迟告警，已通知数据告警群", done: true },
        { time: "今天 08:42", text: "报表补跑成功，林金维处理中", done: true }
      ],
      question: "核心日报表延迟 42 分钟，帮我看下任务链路和上游阻塞点，并给出避免再次延迟的方案。"
    },
    {
      id: "alert-login",
      severity: "medium",
      severityLabel: "中",
      tone: "info",
      category: "账号安全",
      title: "你的账号昨晚出现异地登录",
      summary: "昨晚 23:16 你的账号从新设备在异地登录（广州 → 杭州），已通过飞书通知你。",
      time: "昨天 23:16",
      status: "已通知",
      statusTone: "info",
      source: "账号安全规则 · 非工作时间异地登录",
      owner: "本人",
      channel: "飞书 · 数据安全告警群 + 本人私聊",
      triggeredAt: "昨天 23:16",
      ruleId: "AL-20261228-07",
      relatedMetrics: [],
      relatedIssues: [],
      aiNote: "该次登录发生在非工作时间，设备指纹与近 30 天常用设备不一致。如非本人操作，建议立即重置密码并回收全部登录态；如为本人出差或使用代理，可忽略本次提醒。",
      suggestion: "先确认昨晚 23:16 是否本人登录；如不确定，立即重置密码并开启登录二次验证。",
      timeline: [
        { time: "昨天 23:16", text: "检测到新设备异地登录（广州 → 杭州）", done: true },
        { time: "昨天 23:16", text: "已通过飞书通知本人及数据安全告警群", done: true },
        { time: "今天 08:05", text: "AI 生成风险提示，等待你确认是否本人操作", done: false }
      ],
      question: "我昨晚 23:16 收到异地登录提醒，帮我判断风险并告诉我该怎么处理。"
    }
  ];
  const ALERT_MAP = {};
  ALERTS.forEach(alert => { ALERT_MAP[alert.id] = alert; });
  /** 业务线视角下的问题 / 告警白名单；全部业务线保留完整列表 */
  function lineScope(line) {
    const preset = LINE_PRESETS[normalizeLine(line)];
    if (!preset) return { issues: ISSUES.map(item => item.id), alerts: ALERTS.map(item => item.id) };
    return { issues: preset.issues.slice(), alerts: preset.alerts.slice() };
  }

  const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  /** 近 count 天的 MM-DD 标签，末项为今天 */
  function dateLabels(count, endDate) {
    const end = endDate ? new Date(endDate) : new Date();
    const base = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const labels = [];
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
      labels.push(String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0"));
    }
    return labels;
  }

  function todayMeta(now) {
    const date = now ? new Date(now) : new Date();
    return {
      dateText: (date.getMonth() + 1) + " 月 " + date.getDate() + " 日 · " + WEEKDAYS[date.getDay()],
      updatedText: "今天 09:30"
    };
  }

  /** 主趋势图：近 range 天的本期 vs 上周期，两者共用同一组日期标签 */
  function buildTrend(metric, range) {
    const days = Math.max(2, Math.min(30, Number(range) || 7));
    const current = metric.series.slice(-days);
    const previous = metric.series.slice(-days * 2, -days);
    const labels = dateLabels(days);
    const data = [];
    labels.forEach((time, index) => {
      data.push({ time, value: current[index], group: "本期" });
      data.push({ time, value: previous[index], group: "上期" });
    });
    return { days, labels, current, previous, data };
  }

  /** 指标详情抽屉的趋势：单指标本期 vs 上期 */
  function buildMetricDrawerTrend(metric, range) {
    return buildTrend(metric, range);
  }

  /** AI 问题详情里的证据图：本期 vs 目标/基线 */
  function buildIssueChart(issue, now) {
    const chart = issue && issue.chart;
    if (!chart) return null;
    const labels = dateLabels(chart.days, now);
    const data = [];
    labels.forEach((time, index) => {
      data.push({ time, value: chart.values[index], group: chart.symbol });
      data.push({ time, value: chart.compareValue, group: chart.compareName });
    });
    return { labels, data, compareName: chart.compareName, symbol: chart.symbol, format: chart.format, axisFormat: chart.axisFormat };
  }

  function sanitizeFollowed(ids) {
    const list = Array.isArray(ids) ? ids : [];
    const seen = new Set();
    const result = [];
    list.forEach(id => {
      if (METRIC_MAP[id] && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    });
    if (!result.length) return DEFAULT_FOLLOWED.slice();
    return result.slice(0, MAX_FOLLOWED);
  }

  return {
    SERIES_DAYS,
    DEFAULT_FOLLOWED,
    MAX_FOLLOWED,
    ALL_LINES,
    BUSINESS_LINES,
    LINE_PRESETS,
    normalizeLine,
    METRICS,
    METRIC_MAP,
    RULE_OPTIONS,
    buildMetric,
    resolveMetric,
    CHANNEL_ROI,
    CHANNEL_ROI_TARGET,
    channelsForLine,
    ISSUES,
    ISSUE_MAP,
    ALERTS,
    ALERT_MAP,
    lineScope,
    formatMetricValue,
    formatDelta,
    statusOf,
    sparkGeometry,
    dateLabels,
    todayMeta,
    buildTrend,
    buildMetricDrawerTrend,
    buildIssueChart,
    sanitizeFollowed
  };
});
