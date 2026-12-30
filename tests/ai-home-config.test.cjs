/**
 * AI 看板配置：默认启动页、AI 主页启用范围、按权限组/成员/业务线的看板模板，
 * 以及成员个人看板配置的服务端持久化与优先级（单元 + 经网关端到端）。
 * 运行：node --test tests/ai-home-config.test.cjs
 */
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createAiHomeStore } = require("../scripts/ai-home-config-store.cjs");
const P = require("../assets/portal/ai-home-profile.js");
const { startHarness } = require("./helpers/gateway-harness.cjs");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function makeOrg() {
  const userGroups = {
    "曾祥竞": "门户管理员", "黄佩贤": "门户管理员",
    "林金维": "投放组长", "谭嘉颖": "投放组长",
    "李雨航": "数据分析师", "刘盾": "未分配"
  };
  const groups = ["门户管理员", "投放组长", "优化师", "数据分析师"].map(name => ({ name, desc: name + "组", status: "启用" }));
  return {
    effective: () => ({ groups, userGroups, customized: false }),
    groupOf: name => userGroups[name] || "未分配",
    isAdmin: name => userGroups[name] === "门户管理员"
  };
}

describe("AI 看板配置存储（单元）", () => {
  let dir, store, org, accounts;
  test.beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-home-config-unit-"));
    org = makeOrg();
    accounts = ["曾祥竞", "黄佩贤", "林金维", "谭嘉颖", "李雨航", "刘盾"];
    store = createAiHomeStore({ dataDir: dir, orgStore: org, accounts: () => accounts, isActive: () => true });
  });
  test.afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const profile = (extra = {}) => ({ followed: ["spend", "roi", "orders", "cvr"], targets: {}, rules: {}, ...extra });

  test("默认启动：AI 主页、全部权限组可用；管理员可配置，普通成员不可", () => {
    const startup = store.startupOf();
    assert.equal(startup.defaultPage, "AI 主页");
    assert.deepEqual(startup.enabledGroups, ["门户管理员", "投放组长", "优化师", "数据分析师"]);
    assert.equal(store.enabledFor("林金维"), true);
    const admin = store.bootstrapFor("曾祥竞");
    assert.equal(admin.canManage, true);
    assert.equal(admin.role, "admin");
    assert.equal(admin.group, "门户管理员");
    const user = store.bootstrapFor("林金维");
    assert.equal(user.canManage, false);
    assert.equal(user.role, "user");
    assert.equal(user.selfName, "林金维");
    const view = store.configView();
    assert.deepEqual(view.startPages, ["AI 主页", "工作台", "灵犀智析", "数据看板"]);
    assert.deepEqual(view.lines, ["全部业务线", "权益", "存量", "保险", "号卡"]);
    assert.deepEqual(view.templates, { groups: {}, users: {} });
    assert.ok(view.groupOptions.some(item => item.name === "投放组长"));
    assert.ok(view.userOptions.some(item => item.name === "李雨航" && item.group === "数据分析师"));
  });

  test("保存默认启动与启用范围：立即生效，校验非法页面/权限组，模板与个人覆盖不被顺手清掉", () => {
    let out = store.saveConfig({
      startup: { defaultPage: "工作台", enabledGroups: ["门户管理员", "投放组长"] },
      templates: { groups: { "投放组长": { "权益": profile() } }, users: {} }
    }, "曾祥竞");
    assert.equal(out.ok, true);
    assert.equal(out.config.startup.defaultPage, "工作台");
    assert.deepEqual(store.startupOf().enabledGroups, ["门户管理员", "投放组长"]);
    assert.equal(store.enabledFor("林金维"), true);
    assert.equal(store.enabledFor("李雨航"), false);
    assert.equal(store.enabledFor("曾祥竞"), true);
    assert.ok(store.profileFor("林金维", "权益").source === "group-template", "只改启动配置不应清掉模板");

    out = store.saveConfig({ startup: { defaultPage: "工作台", enabledGroups: [] } }, "曾祥竞");
    assert.equal(out.ok, true);
    assert.equal(store.enabledFor("曾祥竞"), false, "清空启用范围后所有组都看不到 AI 主页");
    assert.equal(store.profileFor("林金维", "权益").source, "group-template", "保存启动配置时模板应保留");
    assert.match(store.saveConfig({ startup: { defaultPage: "不存在的页面" } }).error, /默认首页必须是/);
    assert.match(store.saveConfig({ startup: { defaultPage: "工作台", enabledGroups: ["不存在组"] } }).error, /不存在的权限组/);
    assert.match(store.saveConfig({ startup: { defaultPage: "工作台", enabledGroups: "投放组长" } }).error, /权限组列表/);
    assert.equal(store.startupOf().defaultPage, "工作台");
  });

  test("模板优先级：个人覆盖 > 成员模板 > 权限组模板 > 内置默认；同级优先具体业务线，再回落到全部业务线", () => {
    const out = store.saveConfig({
      templates: {
        groups: {
          "投放组长": {
            "权益": profile({ followed: ["roi", "orders"], targets: { roi: 2.2 }, rules: { roi: "gmv_cost" } }),
            "全部业务线": profile({ followed: ["spend"], targets: {}, rules: {} })
          }
        },
        users: {
          "林金维": {
            "保险": profile({ followed: ["orders"], targets: { orders: 9000 }, rules: {} })
          }
        }
      }
    }, "曾祥竞");
    assert.equal(out.ok, true);

    let view = store.profileFor("林金维", "权益");
    assert.equal(view.source, "group-template");
    assert.deepEqual(view.profile.followed, ["roi", "orders"]);
    assert.equal(view.profile.targets.roi, 2.2);
    assert.equal(view.profile.rules.roi, "gmv_cost");
    assert.equal(view.editable, false);

    view = store.profileFor("林金维", "全部业务线");
    assert.equal(view.source, "group-template");
    assert.deepEqual(view.profile.followed, ["spend"]);

    view = store.profileFor("林金维", "保险");
    assert.equal(view.source, "user-template");
    assert.deepEqual(view.profile.followed, ["orders"]);
    assert.equal(view.profile.targets.orders, 9000);

    view = store.profileFor("林金维", "号卡");
    assert.equal(view.source, "group-template", "成员模板只有保险，号卡应回落到权限组的全部业务线模板");
    assert.deepEqual(view.profile.followed, ["spend"]);

    view = store.profileFor("谭嘉颖", "权益");
    assert.equal(view.source, "group-template", "同组成员共享权限组模板");
    assert.equal(view.profile.targets.roi, 2.2);

    const personal = store.saveProfile("林金维", "权益", profile({ followed: ["spend", "cvr"], targets: { cvr: 0.036 }, rules: {} }), "林金维");
    assert.equal(personal.ok, true);
    assert.equal(personal.view.source, "personal");
    view = store.profileFor("林金维", "权益");
    assert.equal(view.source, "personal");
    assert.deepEqual(view.profile.followed, ["spend", "cvr"]);
    assert.equal(view.profile.targets.cvr, 0.036);
    assert.equal(store.profileFor("林金维", "保险").source, "user-template", "个人覆盖只影响当前业务线");
    assert.equal(store.profileFor("谭嘉颖", "权益").source, "group-template", "个人覆盖不影响同组其他成员");

    view = store.profileFor("李雨航", "权益");
    assert.equal(view.source, "default");
    assert.deepEqual(view.profile, P.sanitizeProfile(P.profileSeedFor({ name: "李雨航", group: "数据分析师", role: "数据分析师" })));
    assert.equal(store.profileFor("刘盾", "全部业务线").source, "default", "未分配成员使用内置默认");
  });

  test("校验：未知用户/权限组/业务线、非法配置格式都被拒绝；只更新模板不会丢启动配置", () => {
    let out = store.saveConfig({ startup: { defaultPage: "数据看板", enabledGroups: ["门户管理员"] } }, "曾祥竞");
    assert.equal(out.ok, true);
    assert.match(store.saveConfig({ templates: { groups: { "不存在组": { "权益": profile() } } } }).error, /不存在的对象/);
    assert.match(store.saveConfig({ templates: { users: { "不存在的人": { "权益": profile() } } } }).error, /不存在的对象/);
    assert.match(store.saveConfig({ templates: { groups: { "投放组长": { "火星业务线": profile() } } } }).error, /未知业务线/);
    assert.match(store.saveConfig({ templates: { groups: { "投放组长": { "权益": [] } } } }).error, /格式不正确/);
    assert.match(store.saveConfig({ templates: [] }).error, /格式不正确/);
    out = store.saveConfig({ templates: { groups: {}, users: {} } }, "曾祥竞");
    assert.equal(out.ok, true);
    assert.equal(store.startupOf().defaultPage, "数据看板", "只保存模板时启动配置应保留");
    assert.deepEqual(store.startupOf().enabledGroups, ["门户管理员"]);

    const badLine = store.saveProfile("林金维", "火星业务线", profile(), "林金维");
    assert.equal(badLine.ok, false);
    assert.equal(badLine.status, 400);
    assert.match(badLine.error, /未知业务线/);
    assert.equal(store.saveProfile("不存在的人", "权益", profile()).status, 404);
    assert.match(store.saveProfile("林金维", "权益", []).error, /格式不正确/);
    // 缺省业务线按「全部业务线」处理
    const saved = store.saveProfile("林金维", undefined, profile({ followed: ["spend"] }), "林金维");
    assert.equal(saved.ok, true);
    assert.equal(saved.view.line, "全部业务线");
    assert.equal(saved.view.source, "personal");
  });

  test("停用账号不能保存个人看板配置", () => {
    store = createAiHomeStore({ dataDir: dir, orgStore: org, accounts: () => accounts, isActive: name => name !== "林金维" });
    const out = store.saveProfile("林金维", "权益", profile(), "林金维");
    assert.equal(out.ok, false);
    assert.equal(out.status, 403);
  });
});

describe("AI 看板配置（经网关）", () => {
  let harness;
  before(async () => { harness = await startHarness(); });
  after(async () => { await harness.stop(); });

  const call = async (method, route, name, body) => harness.call(method, route, { token: await harness.tokenFor(name), body });
  const profile = (extra = {}) => ({ followed: ["spend", "roi", "orders", "cvr"], targets: {}, rules: {}, ...extra });

  test("权限：只有门户管理员能读写配置；普通成员能读到自己的 bootstrap", async () => {
    const adminBoot = await call("GET", "/v1/ai-home/bootstrap", "曾祥竞");
    assert.equal(adminBoot.status, 200);
    assert.equal(adminBoot.data.canManage, true);
    assert.equal(adminBoot.data.selfName, "曾祥竞");
    assert.equal(adminBoot.data.startup.defaultPage, "AI 主页");
    assert.ok(adminBoot.data.startup.enabledGroups.includes("门户管理员"));
    const userBoot = await call("GET", "/v1/ai-home/bootstrap", "李雨航");
    assert.equal(userBoot.status, 200);
    assert.equal(userBoot.data.canManage, false);
    assert.equal(userBoot.data.group, "数据分析师");

    const userGet = await call("GET", "/v1/ai-home/config", "李雨航");
    assert.equal(userGet.status, 403);
    const userPut = await call("PUT", "/v1/ai-home/config", "李雨航", { startup: { defaultPage: "AI 主页" } });
    assert.equal(userPut.status, 403);
    const adminView = await call("GET", "/v1/ai-home/config", "曾祥竞");
    assert.equal(adminView.status, 200);
    assert.deepEqual(adminView.data.startPages, ["AI 主页", "工作台", "灵犀智析", "数据看板"]);
    assert.deepEqual(adminView.data.templates.groups, {});
    assert.ok(Array.isArray(adminView.data.groupOptions) && adminView.data.groupOptions.length >= 4);
  });

  test("管理员保存启动配置与模板后立即对成员生效，非法配置被拒绝", async () => {
    let saved = await call("PUT", "/v1/ai-home/config", "曾祥竞", { startup: { defaultPage: "工作台", enabledGroups: ["门户管理员", "投放组长"] } });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.startup.defaultPage, "工作台");
    assert.deepEqual(saved.data.startup.enabledGroups, ["门户管理员", "投放组长"]);
    const boot = await call("GET", "/v1/ai-home/bootstrap", "曾祥竞");
    assert.equal(boot.data.startup.defaultPage, "工作台");
    assert.ok(!boot.data.startup.enabledGroups.includes("数据分析师"));

    saved = await call("PUT", "/v1/ai-home/config", "曾祥竞", {
      templates: {
        groups: { "数据分析师": { "权益": profile({ followed: ["roi", "orders"], targets: { roi: 2.25 }, rules: { roi: "gmv_cost" } }) } }
      }
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.startup.defaultPage, "工作台", "只保存模板不应改动启动配置");
    assert.deepEqual(saved.data.templates.groups["数据分析师"]["权益"].followed, ["roi", "orders"]);
    assert.equal(saved.data.templates.users && Object.keys(saved.data.templates.users).length, 0);

    const badPage = await call("PUT", "/v1/ai-home/config", "曾祥竞", { startup: { defaultPage: "未知页面" } });
    assert.equal(badPage.status, 400);
    assert.match(badPage.data.error, /默认首页/);
    const badGroup = await call("PUT", "/v1/ai-home/config", "曾祥竞", { startup: { defaultPage: "工作台", enabledGroups: ["未知权限组"] } });
    assert.equal(badGroup.status, 400);
    const badUser = await call("PUT", "/v1/ai-home/config", "曾祥竞", { templates: { users: { "不存在的人": { "全部业务线": profile() } } } });
    assert.equal(badUser.status, 400);
    const badLine = await call("PUT", "/v1/ai-home/config", "曾祥竞", { templates: { groups: { "数据分析师": { "火星业务线": profile() } } } });
    assert.equal(badLine.status, 400);

    const audits = harness.readJsonLines("analysis-audit.jsonl").filter(entry => entry.type === "ai-home-config-change");
    assert.ok(audits.length >= 1 && audits.at(-1).user === "曾祥竞");
  });

  test("成员读到的生效看板来自权限组模板；保存个人配置后只覆盖当前业务线并落盘", async () => {
    let view = await call("GET", "/v1/ai-home/profile?line=" + encodeURIComponent("权益"), "李雨航");
    assert.equal(view.status, 200);
    assert.equal(view.data.owner, "李雨航");
    assert.equal(view.data.line, "权益");
    assert.equal(view.data.source, "group-template");
    assert.equal(view.data.editable, true);
    assert.deepEqual(view.data.profile.followed, ["roi", "orders"]);
    assert.equal(view.data.profile.targets.roi, 2.25);
    assert.equal(view.data.profile.rules.roi, "gmv_cost");

    const beforeOther = await call("GET", "/v1/ai-home/profile?line=" + encodeURIComponent("权益"), "李雨航");
    assert.equal(beforeOther.data.source, "group-template");

    let saved = await call("PUT", "/v1/ai-home/profile", "李雨航", { line: "保险", profile: profile({ followed: ["spend", "roi"], targets: { roi: 2.4 }, rules: { roi: "net_revenue_cost" } }) });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.source, "personal");
    assert.equal(saved.data.line, "保险");
    assert.equal(saved.data.profile.targets.roi, 2.4);
    assert.equal(saved.data.profile.rules.roi, "net_revenue_cost");
    assert.equal(saved.data.editable, true);

    view = await call("GET", "/v1/ai-home/profile?line=" + encodeURIComponent("保险"), "李雨航");
    assert.equal(view.data.source, "personal");
    assert.deepEqual(view.data.profile.followed, ["spend", "roi"]);
    view = await call("GET", "/v1/ai-home/profile?line=" + encodeURIComponent("权益"), "李雨航");
    assert.equal(view.data.source, "group-template", "个人覆盖只影响保险业务线");
    assert.deepEqual(view.data.profile.followed, ["roi", "orders"]);

    const stored = JSON.parse(fs.readFileSync(path.join(harness.dataDir, "ai-home-config.json"), "utf8"));
    assert.equal(stored.overrides["李雨航"]["保险"].targets.roi, 2.4);
    assert.ok(stored.templates.groups["数据分析师"]["权益"], "个人保存不应改动管理员模板");

    const forbidden = await call("PUT", "/v1/ai-home/profile", "李雨航", { owner: "曾祥竞", line: "全部业务线", profile: profile() });
    assert.equal(forbidden.status, 403);
    const badLine = await call("PUT", "/v1/ai-home/profile", "李雨航", { line: "火星业务线", profile: profile() });
    assert.equal(badLine.status, 400);
    const missing = await call("GET", "/v1/ai-home/profile?owner=" + encodeURIComponent("不存在的人"), "李雨航");
    assert.equal(missing.status, 404);
    const audit = harness.readJsonLines("analysis-audit.jsonl").filter(entry => entry.type === "ai-home-profile-change");
    assert.ok(audit.some(entry => entry.user === "李雨航" && entry.line === "保险"));
  });

  test("管理员读取成员看板为只读、看不到别人个人覆盖之外的内部信息", async () => {
    const asAdmin = await call("GET", "/v1/ai-home/profile?owner=" + encodeURIComponent("李雨航") + "&line=" + encodeURIComponent("保险"), "曾祥竞");
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.data.editable, false);
    assert.equal(asAdmin.data.source, "personal");
    assert.equal(asAdmin.data.profile.targets.roi, 2.4);
    const asOther = await call("GET", "/v1/ai-home/profile?line=" + encodeURIComponent("全部业务线"), "谭嘉颖");
    assert.equal(asOther.status, 200);
    assert.equal(asOther.data.owner, "谭嘉颖");
    assert.equal(asOther.data.editable, true);
  });
});

describe("AI 看板配置与个人看板同步（前端源码约束）", () => {
  const core = read("assets/portal/core.js");
  const bridge = read("assets/portal-bridge.js");
  const page = read("assets/portal/page-ai-home-config.js");
  const home = read("assets/portal/page-ai-home.js");
  const css = read("assets/portal-ai-home.css");
  const html = read("index.html");

  test("配置入口：路由、侧栏、页面标题、懒加载与容器齐全，且仅管理员可见", () => {
    assert.match(read("assets/portal-routes.js"), /page: "AI 看板配置", path: "\/ai\/home-config"/);
    const aiNav = bridge.slice(bridge.indexOf('{ group: "AI 中心"'), bridge.indexOf("];", bridge.indexOf('{ group: "AI 中心"')));
    assert.ok(aiNav.includes('name: "AI 看板配置"'), "AI 中心应包含 AI 看板配置入口");
    assert.match(bridge, /"AI 看板配置": \["AI 看板配置",/);
    assert.match(bridge, /"AI 看板配置"\) return "ai"/);
    assert.match(bridge, /getElementById\("aiHomeConfigView"\)\?\.classList\.toggle\("hidden", page !== "AI 看板配置"\)/);
    assert.match(bridge, /getElementById\("aiHomeConfigView"\)\?\.classList\.add\("hidden"\)/);
    assert.match(html, /<div class="manager-view hidden" id="aiHomeConfigView"><\/div>/);
    assert.match(html, /assets\/portal-ai-home\.css\?v=[^"]+/);
    assert.match(core, /"AI 看板配置": "ai-home-config"/);
    assert.match(core, /"AI 看板配置": \["assets\/portal\/page-ai-home-config\.js"\]/);
    assert.match(core, /const homeConfigSync = \{/);
    assert.match(core, /if \(menu === "AI 看板配置"\) return homeConfigSync\.ready && homeConfigSync\.canManage;/);
    assert.ok(read("assets/portal/manifest.json").includes('"page-ai-home-config.js"'));
    assert.match(page, /mount\("#aiHomeConfigView", AiHomeConfigApp, "ai-home-config"\)/);
    assert.match(read("assets/portal/page-head.js"), /"AI 主页", "工作台", "AI 看板配置", "星图集市"/);
  });

  test("配置页具备默认启动、启用范围、按组/成员、业务线、关注指标/规则/达标值编辑与保存", () => {
    assert.match(page, /data-test="ahc-default-page"/);
    assert.match(page, /data-test="ahc-enabled-groups"/);
    assert.match(page, /data-test="ahc-save-startup"/);
    assert.match(page, /data-test="ahc-scope-group"/);
    assert.match(page, /data-test="ahc-scope-user"/);
    assert.match(page, /:data-test="'ahc-line-' \+ l"/);
    assert.match(page, /'ahc-follow-' \+ m\.id/);
    assert.match(page, /'ahc-rule-' \+ m\.id/);
    assert.match(page, /'ahc-target-' \+ m\.id/);
    assert.match(page, /data-test="ahc-save-template"/);
    assert.match(page, /data-test="ahc-remove-template"/);
    assert.match(page, /GET|fetchGateway\("\/v1\/ai-home\/config"\)/);
    assert.match(page, /method: "PUT"/);
    assert.match(page, /JSON\.stringify\(\{ startup: \{ defaultPage: this\.startup\.defaultPage, enabledGroups: enabled \} \}\)/);
    assert.match(page, /JSON\.stringify\(\{ templates: \{ groups, users \} \}\)/);
    assert.match(page, /homeConfigSync\.applyStartup\(startup\)/);
    assert.match(page, /P\.sanitizeProfile\(profile, this\.seedFor\(scopeKey, name\)\)/);
    assert.match(css, /\.pv-ahc-hero\s*\{/);
    assert.match(css, /\.pv-ahc-template-grid\s*\{/);
    assert.match(css, /\.pv-ahc-follow\.is-on \.pv-ahc-follow-check::after/);
  });

  test("默认启动：bootstrap 拉取后，未带地址的首次打开按配置替换默认页；带地址的链接优先原地址", () => {
    assert.match(core, /const homeConfigSync = \{/);
    assert.match(core, /fetchGateway\("\/v1\/ai-home\/bootstrap"\)/);
    assert.match(core, /enabledFor\(user\)/);
    assert.match(read("assets/portal/boot.js"), /Promise\.all\(\[orgSync\.load\(\), boardSync\.load\(\), homeConfigSync\.load\(\)\]\)/);
    assert.match(read("assets/portal/boot.js"), /bridge\.applyStartupDefault\?\.\(\)/);
    assert.match(read("assets/portal/boot.js"), /bridge\.recheckRoute\?\.\(\)/);
    assert.match(bridge, /applyStartupDefault: \(\) => \{[\s\S]*?if \(routeBootExplicit\) return;[\s\S]*?if \(activePage === target\) return;[\s\S]*?openRoute\(PortalRoutes\.toHash\(target\) \|\| "#\/home", \{ replace: true \}\);/);
    assert.match(bridge, /const denied = accessDenied\(target\);[\s\S]*?target = denied\.page && !accessDenied\(denied\.page\) \? denied\.page : "工作台";/);
    // 启动时未带地址先按旧逻辑进入 AI 主页，但地址被标记为非显式，bootstrap 返回后会替换为管理员配置的默认页
    assert.match(bridge, /routeBootExplicit = Boolean\(rawHash\);/);
    assert.match(bridge, /const source = rawHash \|\| "#\/ai-home";/);
  });

  test("个人看板服务端化：读取生效配置、个人修改 PUT 到网关、旧本机修改迁移、模板不写入本地草稿", () => {
    assert.match(home, /const serverProfiles = new Map\(\);/);
    assert.match(home, /loadProfileFor\(ownerName, user, line\)[\s\S]*?const hit = cachedProfile\(ownerName, line\);[\s\S]*?if \(hit\) return P\.sanitizeProfile\(hit\.profile, seed\);/);
    assert.match(home, /fetchGateway\("\/v1\/ai-home\/profile\?owner=" \+ encodeURIComponent\(ownerName\) \+ "&line=" \+ encodeURIComponent\(D\.normalizeLine\(line\)\)\)/);
    assert.match(home, /fetchGateway\("\/v1\/ai-home\/profile", \{[\s\S]*?method: "PUT"[\s\S]*?body: JSON\.stringify\(\{ line: D\.normalizeLine\(line\), profile: \{ followed: profile\.followed, targets: profile\.targets, rules: profile\.rules \} \}\)/);
    assert.match(home, /syncProfilesForCurrentLine\(\)[\s\S]*?current\.source !== "personal" && ownerName === this\.selfName && this\.canEditCurrent[\s\S]*?readLocalProfileDraft\(ownerName, line\)[\s\S]*?putServerProfile\(line, draft\)/);
    assert.match(home, /persistProfile\(\)[\s\S]*?localStorage\.setItem\(profileStoreKey\(this\.ownerName, this\.businessLine\), JSON\.stringify\(payload\)\)[\s\S]*?this\.putServerProfile\(line, payload\)/);
    assert.match(home, /当前修改仅保存在本机：云端同步失败/);
    assert.match(home, /memberRows\(\)[\s\S]*?this\.profileVersion;/);
    assert.match(home, /this\.syncProfilesForCurrentLine\(\);\s*\n\s*this\.\$nextTick\(\(\) => this\.renderAllCharts\(\)\);/);
    assert.match(home, /this\.profileVersion \+= 1;\s*\n\s*this\.syncProfilesForCurrentLine\(\);/);
  });
});
