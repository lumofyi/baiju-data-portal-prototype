/* 工作台（默认个人首页）：路由、导航、默认进入、看板排序与共享看板组件 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadHelpers() {
  const window = { PortalVue: { aiUi: { icon: () => "" }, mount: () => null, BoardView: {}, state: {}, refreshTick: { value: 0 } }, addEventListener() {} };
  vm.runInNewContext(read("assets/portal/page-home.js"), { window, localStorage: { getItem: () => null, setItem() {} }, console });
  return window.PortalVue.homeHelpers;
}

test("AI 主页是默认页面：路由 /ai-home、没有地址时进入 AI 主页，工作台保留 /home", () => {
  const routes = read("assets/portal-routes.js");
  assert.match(routes, /\{ page: "AI 主页", path: "\/ai-home" \}/);
  assert.match(routes, /\{ page: "工作台", path: "\/home" \}/);
  assert.match(routes, /const DEFAULT_PAGE = "AI 主页";/);
  const bridge = read("assets/portal-bridge.js");
  assert.match(bridge, /const source = rawHash \|\| "#\/ai-home";/);
  assert.match(bridge, /setSimplePage\("AI 主页"\); \}/);
});

test("工作台保留在侧栏、页签固定不可关闭、所有人可见", () => {
  const bridge = read("assets/portal-bridge.js");
  const nav = bridge.slice(bridge.indexOf("const simpleNav"), bridge.indexOf("];", bridge.indexOf("const simpleNav")));
  assert.ok(nav.indexOf('group: "工作台"') < nav.indexOf('group: "灵犀智析"'), "工作台应排在灵犀智析前面");
  assert.match(bridge, /\{ name: "工作台", page: "工作台", icon: "home", closable: false \}/);
  assert.match(bridge, /closable: page !== "数据看板" && page !== "工作台" && page !== "AI 主页"/);
  assert.match(bridge, /home: \{ default: "assets\/nav-home-default.svg", active: "assets\/nav-home-active.svg" \}/);
  assert.ok(fs.existsSync(path.join(root, "assets/nav-home-default.svg")) && fs.existsSync(path.join(root, "assets/nav-home-active.svg")));
  const core = read("assets/portal/core.js");
  assert.match(core, /if \(menu === "工作台"\) return true;/, "工作台所有人可见");
  assert.match(core, /if \(menu === "AI 主页"\) return homeConfigSync\.ready \? homeConfigSync\.enabledFor\(me\) : true;/, "AI 主页按管理员配置的启用范围显示");
  assert.match(bridge, /getElementById\("homeView"\)\?\.classList\.toggle\("hidden", page !== "工作台"\)/);
});

test("看板组件抽成共享的 BoardView，数据看板页和工作台共用", () => {
  const view = read("assets/portal/board-view.js");
  assert.match(view, /window\.PortalVue\.BoardView = BoardView/);
  assert.match(view, /props: \{ board:/);
  assert.ok(!view.includes('id="pvbArea"'), "渐变 id 每个实例要唯一，避免隐藏页面里的同名 id 抢走引用");
  assert.match(read("assets/portal/page-data-board.js"), /<board-view v-if="activeBoard" :board="activeBoard"><\/board-view>/);
  assert.match(read("assets/portal/page-home.js"), /<board-view :key="current\.quickBiId" :board="current"><\/board-view>/);
  const manifest = JSON.parse(read("assets/portal/manifest.json"));
  assert.ok(manifest.indexOf("board-view.js") < manifest.indexOf("page-home.js") && manifest.indexOf("page-home.js") < manifest.indexOf("page-data-board.js"));
  assert.ok(read("index.html").includes('id="homeView"'));
  assert.ok(read("scripts/build-standalone.cjs").includes("assets/portal-home.css"));
});

test("看板排序：收藏在前，其次按最近看过，其余保持原顺序", () => {
  const { orderBoards } = loadHelpers();
  const b = id => ({ quickBiId: id, name: id });
  const boards = [b("A"), b("B"), b("C"), b("D"), b("E")];
  const ordered = orderBoards(boards, new Set(["D"]), ["E", "B"]).map(x => x.quickBiId);
  assert.deepEqual(ordered, ["D", "E", "B", "A", "C"]);
  assert.deepEqual(orderBoards(boards, new Set(), []).map(x => x.quickBiId), ["A", "B", "C", "D", "E"]);
});

test("推荐问法跟着当前看板走；没有看板时给通用问法", () => {
  const { suggestionsFor, greeting } = loadHelpers();
  assert.ok(suggestionsFor({ name: "号卡订单数据" })[0].includes("号卡订单数据"));
  assert.ok(suggestionsFor(null).length >= 3);
  assert.equal(greeting(9), "早上好");
  assert.equal(greeting(20), "晚上好");
});

test("没有看板时只给问 AI 和开通说明；只有 1 个看板时不显示切换条", () => {
  const home = read("assets/portal/page-home.js");
  assert.match(home, /<section v-else class="pv-home-empty" data-test="home-empty">/);
  assert.match(home, /<nav v-if="boards\.length > 1" class="pv-home-tabs"/);
  assert.match(home, /bridge\.setPage\("灵犀智析"\)/);
  assert.match(read("assets/portal/boot.js"), /page !== "数据看板" && page !== "工作台"/);
});

test("工作台样式只用 --ai-* 令牌，不写死颜色", () => {
  const css = read("assets/portal-home.css");
  const hex = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hex.filter(value => value.toLowerCase() !== "#fff"), []);
});

test("示例会话以种子为准：服务器里存过的旧副本不能把示例变成普通对话", () => {
  const src = read("assets/portal/page-analysis-workbench.js");
  assert.match(src, /const demos=analysisSessionsSeed\s*\.filter\(seed=>demoIds\.includes\(seed\.id\)\)/);
  assert.match(src, /this\.sessions=\[\.\.\.demos,\.\.\.loaded\.filter\(s=>!demoIds\.includes\(s\.id\)\)\]/);
});
