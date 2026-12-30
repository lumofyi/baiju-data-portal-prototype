/**
 * AI 工作台（AI 主页）配置存储
 *
 * 保存三件事：
 *  - startup：登录后默认打开的页面、哪些权限组可以使用 AI 主页；
 *  - templates：按权限组 / 按用户配置的看板模板，再按业务线分别保存（关注指标、达标值、计算规则）；
 *  - overrides：成员自己在工作台里调整后的个人配置（只由本人接口写入，管理员配置页不改它）。
 *
 * 有效看板配置的优先级（当前业务线）：
 *   个人覆盖[业务线] → 个人覆盖[全部业务线] → 用户模板[业务线] → 用户模板[全部业务线]
 *   → 组模板[业务线] → 组模板[全部业务线] → 内置个人/岗位默认种子。
 *
 * 校验直接复用前端同一份纯函数（ai-home-data.js / ai-home-profile.js），避免两端对合法范围理解不一致。
 */

const fs = require("fs");
const path = require("path");
/* 本地：scripts/../assets/portal；容器（Dockerfile 把 scripts 里的文件平铺到 /app）：/app/assets/portal。
   两种目录结构都要能找到同一份前端纯函数，避免容器启动时 require 失败。 */
const portalDir = [
  path.join(__dirname, "..", "assets", "portal"),
  path.join(__dirname, "assets", "portal")
].find(dir => fs.existsSync(path.join(dir, "ai-home-data.js")));
if (!portalDir) throw new Error("找不到 assets/portal/ai-home-data.js");
const D = require(path.join(portalDir, "ai-home-data.js"));
const P = require(path.join(portalDir, "ai-home-profile.js"));

const START_PAGES = ["AI 主页", "工作台", "灵犀智析", "数据看板"];
const DEFAULT_PAGE = "AI 主页";

const isPlain = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

function createAiHomeStore({ dataDir, orgStore, accounts, isActive, startPages = START_PAGES, now = () => new Date().toISOString() }) {
  const file = path.join(dataDir, "ai-home-config.json");
  const accountList = () => (typeof accounts === "function" ? accounts() : (accounts || Object.keys(orgStore.effective().userGroups)));
  const isKnownAccount = name => accountList().includes(name);
  const activeOf = name => (typeof isActive === "function" ? isActive(name) : true);

  function blank() {
    return {
      version: 1,
      startup: { defaultPage: DEFAULT_PAGE, enabledGroups: null },
      templates: { groups: {}, users: {} },
      overrides: {},
      updatedAt: "",
      updatedBy: ""
    };
  }

  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!isPlain(raw)) return blank();
      const base = blank();
      base.version = 1;
      base.startup = {
        defaultPage: typeof raw.startup?.defaultPage === "string" ? raw.startup.defaultPage : DEFAULT_PAGE,
        enabledGroups: Array.isArray(raw.startup?.enabledGroups) ? raw.startup.enabledGroups.filter(item => typeof item === "string") : null
      };
      base.templates = {
        groups: isPlain(raw.templates?.groups) ? raw.templates.groups : {},
        users: isPlain(raw.templates?.users) ? raw.templates.users : {}
      };
      base.overrides = isPlain(raw.overrides) ? raw.overrides : {};
      base.updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : "";
      base.updatedBy = typeof raw.updatedBy === "string" ? raw.updatedBy : "";
      return base;
    } catch (error) {
      return blank();
    }
  }

  function write(raw) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(raw, null, 2));
    fs.renameSync(tmp, file);
  }

  const groups = () => orgStore.effective().groups;
  const groupNames = () => groups().map(group => group.name);

  function startupOf(raw = load()) {
    const available = groupNames();
    const wanted = raw.startup.enabledGroups;
    const enabled = Array.isArray(wanted)
      ? [...new Set(wanted.filter(name => available.includes(name)))]
      : available.slice();
    return {
      defaultPage: startPages.includes(raw.startup.defaultPage) ? raw.startup.defaultPage : DEFAULT_PAGE,
      enabledGroups: enabled
    };
  }

  function enabledFor(name) {
    const group = orgStore.groupOf(name);
    return startupOf().enabledGroups.includes(group);
  }

  function bootstrapFor(name) {
    const role = orgStore.isAdmin(name) ? "admin" : "user";
    return {
      startup: startupOf(),
      selfName: name,
      group: orgStore.groupOf(name),
      role,
      canManage: orgStore.isAdmin(name)
    };
  }

  function seedForUser(name, group) {
    return P.profileSeedFor({ name, group, role: group });
  }

  function sanitizeProfile(raw, seed) {
    return P.sanitizeProfile(raw, seed);
  }

  /** 校验一组模板 { 名称: { 业务线: profile } } */
  function sanitizeTemplateMap(input, allowedNames, label, seedOf) {
    if (input === undefined) return { ok: true, value: {} };
    if (!isPlain(input)) return { ok: false, error: `${label}模板格式不正确` };
    const result = {};
    for (const [ownerName, byLine] of Object.entries(input)) {
      if (!allowedNames.includes(ownerName)) return { ok: false, error: `${label}模板包含不存在的对象：${ownerName}` };
      if (!isPlain(byLine)) return { ok: false, error: `${label}「${ownerName}」的业务线模板格式不正确` };
      const lines = {};
      for (const [line, profile] of Object.entries(byLine)) {
        if (!D.BUSINESS_LINES.includes(line)) return { ok: false, error: `${label}「${ownerName}」包含未知业务线：${line}` };
        if (!isPlain(profile)) return { ok: false, error: `${label}「${ownerName} · ${line}」的看板模板格式不正确` };
        lines[line] = sanitizeProfile(profile, seedOf(ownerName));
      }
      if (Object.keys(lines).length) result[ownerName] = lines;
    }
    return { ok: true, value: result };
  }

  function configView() {
    const raw = load();
    const org = orgStore.effective();
    return {
      startPages: startPages.slice(),
      lines: D.BUSINESS_LINES.slice(),
      startup: startupOf(raw),
      templates: {
        groups: isPlain(raw.templates.groups) ? raw.templates.groups : {},
        users: isPlain(raw.templates.users) ? raw.templates.users : {}
      },
      groupOptions: org.groups.map(group => ({ name: group.name, desc: group.desc || "", status: group.status || "启用" })),
      userOptions: Object.entries(org.userGroups).map(([name, group]) => ({ name, group, active: activeOf(name) })),
      updatedAt: raw.updatedAt || "",
      updatedBy: raw.updatedBy || ""
    };
  }

  /**
   * 保存管理员配置。只更新 startup / templates，个人 overrides 原样保留。
   * input: { startup?: { defaultPage, enabledGroups }, templates?: { groups, users } }
   */
  function saveConfig(input, actor = "") {
    if (!isPlain(input)) return { ok: false, error: "配置格式不正确" };
    const raw = load();
    const currentStartup = startupOf(raw);

    if (input.startup !== undefined) {
      if (!isPlain(input.startup)) return { ok: false, error: "默认启动配置格式不正确" };
      const defaultPage = String(input.startup.defaultPage ?? currentStartup.defaultPage);
      if (!startPages.includes(defaultPage)) return { ok: false, error: `默认首页必须是：${startPages.join("、")}` };
      if (input.startup.enabledGroups !== undefined && !Array.isArray(input.startup.enabledGroups)) return { ok: false, error: "AI 主页启用范围必须是权限组列表" };
      const wanted = input.startup.enabledGroups === undefined ? currentStartup.enabledGroups : input.startup.enabledGroups;
      const known = groupNames();
      const unknown = [...new Set(wanted.filter(name => typeof name !== "string" || !known.includes(name)))];
      if (unknown.length) return { ok: false, error: `AI 主页启用范围包含不存在的权限组：${unknown.join("、")}` };
      raw.startup = { defaultPage, enabledGroups: [...new Set(wanted)] };
    }

    if (input.templates !== undefined) {
      if (!isPlain(input.templates)) return { ok: false, error: "看板模板格式不正确" };
      const userGroups = orgStore.effective().userGroups;
      const users = sanitizeTemplateMap(input.templates.users === undefined ? raw.templates.users : input.templates.users, Object.keys(userGroups), "用户", name => seedForUser(name, userGroups[name]));
      if (!users.ok) return users;
      const groupTemplates = sanitizeTemplateMap(input.templates.groups === undefined ? raw.templates.groups : input.templates.groups, groupNames(), "权限组", name => P.profileSeedFor({ group: name, role: name }));
      if (!groupTemplates.ok) return groupTemplates;
      raw.templates = { groups: groupTemplates.value, users: users.value };
    }

    raw.updatedAt = now();
    raw.updatedBy = actor;
    write(raw);
    return { ok: true, config: configView() };
  }

  /** 解析某位成员在指定业务线下生效的看板配置 */
  function resolveProfile(raw, owner, line) {
    const scope = D.BUSINESS_LINES.includes(line) ? line : D.ALL_LINES;
    const group = orgStore.groupOf(owner);
    const seed = seedForUser(owner, group);
    const candidates = [];
    const add = (map, scopeSource) => {
      if (!isPlain(map)) return;
      if (scope !== D.ALL_LINES && isPlain(map[scope])) candidates.push({ source: scopeSource, value: map[scope] });
      if (isPlain(map[D.ALL_LINES])) candidates.push({ source: scopeSource, value: map[D.ALL_LINES] });
    };
    add(raw.overrides?.[owner], "personal");
    add(raw.templates?.users?.[owner], "user-template");
    add(raw.templates?.groups?.[group], "group-template");
    const picked = candidates[0];
    const profile = sanitizeProfile(picked ? picked.value : seed, seed);
    return {
      owner,
      line: scope,
      group,
      profile,
      source: picked ? picked.source : "default",
      editable: false
    };
  }

  function profileFor(owner, line) {
    const raw = load();
    return resolveProfile(raw, owner, line);
  }

  function profileExists(owner) {
    return isKnownAccount(owner);
  }

  function saveProfile(owner, line, input, actor = "") {
    if (!isKnownAccount(owner)) return { ok: false, status: 404, error: "账号不存在" };
    if (!activeOf(owner)) return { ok: false, status: 403, error: "账号已停用" };
    const requested = line === undefined || line === null || line === "" ? D.ALL_LINES : line;
    if (!D.BUSINESS_LINES.includes(requested)) return { ok: false, status: 400, error: "未知业务线" };
    const scope = requested;
    if (!isPlain(input)) return { ok: false, status: 400, error: "看板配置格式不正确" };
    const raw = load();
    const group = orgStore.groupOf(owner);
    const seed = seedForUser(owner, group);
    const profile = sanitizeProfile({ followed: input.followed, targets: input.targets, rules: input.rules }, seed);
    if (!raw.overrides[owner]) raw.overrides[owner] = {};
    raw.overrides[owner][scope] = profile;
    write(raw);
    return { ok: true, view: { ...resolveProfile(raw, owner, scope), editable: true } };
  }

  return { file, load, startupOf, enabledFor, bootstrapFor, configView, saveConfig, profileFor, profileExists, saveProfile, resolveProfile };
}

module.exports = { createAiHomeStore, START_PAGES, DEFAULT_PAGE, BUSINESS_LINES: D.BUSINESS_LINES, ALL_LINES: D.ALL_LINES };
