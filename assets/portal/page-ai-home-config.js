/**
 * 页面：AI 看板配置（管理员）
 * 依赖 core.js（window.PortalVue）、ai-home-data.js、ai-home-profile.js。
 * 配置保存在服务端 DATA_DIR/ai-home-config.json：
 *  1. 默认启动页：未带页面地址打开站点时进入的页面（AI 主页 / 工作台 / 灵犀智析 / 数据看板）
 *  2. AI 主页启用范围：哪些权限组可以使用 AI 主页（未启用时默认页自动回退）
 *  3. 默认看板模板：按权限组 / 按成员，再按业务线分别配置关注指标、达标值与计算规则
 * 成员自己在工作台保存的配置（个人覆盖）优先于模板，管理员保存模板不会覆盖个人配置。
 */
(() => {
  "use strict";
  if (!window.PortalVue || !window.PortalAiHomeData || !window.PortalAiHomeProfile) return;
  const { ep, fetchGateway, homeConfigSync, mount } = window.PortalVue;
  const D = window.PortalAiHomeData;
  const P = window.PortalAiHomeProfile;

  const clone = value => JSON.parse(JSON.stringify(value));
  const isPercent = metric => String(metric && metric.format || "").indexOf("percent") === 0;
  const round = (value, digits) => Math.round(value * Math.pow(10, digits)) / Math.pow(10, digits);
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);

  const AiHomeConfigApp = {
    template: `
      <div class="pv-ahc" data-test="ai-home-config-page">
        <div class="pv-ahc-hero">
          <div class="pv-ahc-hero-main">
            <span class="pv-ahc-hero-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h5M7 17h3"/><path d="M16.5 13.5l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="currentColor" stroke="none"/></svg>
            </span>
            <div>
              <div class="pv-ahc-eyebrow">AI 工作台 · 管理员配置</div>
              <h2>AI 看板配置</h2>
              <p>统一设置登录后的默认启动页与 AI 主页启用范围，并按权限组、成员和业务线分配默认看板。成员自己的调整始终优先，模板不会覆盖个人已保存的配置。</p>
            </div>
          </div>
          <div class="pv-ahc-hero-side">
            <span class="pv-ahc-saved" data-test="ahc-updated">最近更新：{{ updatedText }}</span>
            <button type="button" class="pv-ahc-btn is-ghost" data-test="ahc-reload" :disabled="loading" @click="reload">{{ loading ? '加载中…' : '重新加载' }}</button>
          </div>
        </div>

        <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon class="pv-ahc-alert" data-test="ahc-error" />

        <div v-if="loading && !config.groupOptions.length" class="pv-ahc-loading">正在读取配置…</div>

        <template v-else-if="config.groupOptions.length">
          <section class="pv-ahc-card" data-test="ahc-startup">
            <header class="pv-ahc-card-head">
              <div>
                <h3><span class="pv-ahc-step">01</span>默认启动与启用范围</h3>
                <p>控制登录后默认进入哪个页面，以及哪些权限组可以使用 AI 主页。</p>
              </div>
            </header>
            <div class="pv-ahc-startup-grid">
              <div class="pv-ahc-field">
                <label>默认启动页</label>
                <el-select v-model="startup.defaultPage" size="large" style="width:100%" data-test="ahc-default-page">
                  <el-option v-for="p in config.startPages" :key="p" :label="p" :value="p" />
                </el-select>
                <p class="pv-ahc-hint">未带页面地址打开站点时进入此页；带页面地址的链接和刷新仍优先原地址。默认页没有访问权限时自动回退到有权限的页面。</p>
              </div>
              <div class="pv-ahc-field">
                <div class="pv-ahc-field-head">
                  <label>AI 主页启用范围</label>
                  <span class="pv-ahc-count">已选 {{ startup.enabledGroups.length }} / {{ config.groupOptions.length }} 个权限组</span>
                </div>
                <el-checkbox-group v-model="startup.enabledGroups" class="pv-ahc-group-checks" data-test="ahc-enabled-groups">
                  <el-checkbox v-for="g in config.groupOptions" :key="g.name" :value="g.name" border>{{ g.name }}</el-checkbox>
                </el-checkbox-group>
                <div class="pv-ahc-group-actions">
                  <button type="button" class="pv-ahc-link" data-test="ahc-toggle-all-groups" @click="toggleAllGroups">{{ allGroupsEnabled ? '清空' : '全选' }}</button>
                  <span class="pv-ahc-hint">未启用的权限组看不到 AI 主页；默认启动页选为 AI 主页时，会自动回退到该用户第一个可访问的页面。</span>
                </div>
              </div>
            </div>
            <footer class="pv-ahc-card-foot">
              <span class="pv-ahc-muted">当前默认页：<b>{{ startup.defaultPage }}</b></span>
              <button type="button" class="pv-ahc-btn is-primary" data-test="ahc-save-startup" :disabled="savingStartup" @click="saveStartup">{{ savingStartup ? '保存中…' : '保存启动配置' }}</button>
            </footer>
          </section>

          <section class="pv-ahc-card" data-test="ahc-templates">
            <header class="pv-ahc-card-head">
              <div>
                <h3><span class="pv-ahc-step">02</span>默认看板模板</h3>
                <p>按权限组或指定成员分配看板默认值，再按业务线分别设置。模板只影响未做个人修改的成员。</p>
              </div>
              <div class="pv-ahc-head-actions">
                <span v-if="dirty" class="pv-ahc-dirty" data-test="ahc-dirty">有未保存的模板修改</span>
                <button type="button" class="pv-ahc-btn" data-test="ahc-remove-template" :disabled="!currentTemplate || savingTemplate" @click="removeLine">移除该业务线模板</button>
                <button type="button" class="pv-ahc-btn is-primary" data-test="ahc-save-template" :disabled="savingTemplate" @click="saveTemplate">{{ savingTemplate ? '保存中…' : '保存模板' }}</button>
              </div>
            </header>
            <div class="pv-ahc-template-grid">
              <aside class="pv-ahc-targets">
                <div class="pv-ahc-scope" role="tablist" aria-label="模板范围">
                  <button type="button" role="tab" :aria-selected="scope === 'group' ? 'true' : 'false'" :class="{ 'is-active': scope === 'group' }" data-test="ahc-scope-group" @click="switchScope('group')">按权限组</button>
                  <button type="button" role="tab" :aria-selected="scope === 'user' ? 'true' : 'false'" :class="{ 'is-active': scope === 'user' }" data-test="ahc-scope-user" @click="switchScope('user')">按成员</button>
                </div>
                <div class="pv-ahc-target-list">
                  <button v-for="t in targets" :key="t.name" type="button" class="pv-ahc-target" :class="{ 'is-active': target === t.name }" :data-test="'ahc-target-' + t.name" @click="selectTarget(t.name)">
                    <span class="pv-ahc-target-name">{{ t.name }}<em v-if="t.templates">{{ t.templates }}</em></span>
                    <small>{{ t.meta }}</small>
                  </button>
                  <p v-if="!targets.length" class="pv-ahc-hint">暂无可配置的{{ scope === 'group' ? '权限组' : '成员' }}。</p>
                </div>
              </aside>

              <div v-if="target" class="pv-ahc-editor">
                <div class="pv-ahc-editor-head">
                  <div>
                    <h4>{{ target }} <span class="pv-ahc-editor-scope">{{ scope === 'group' ? '权限组模板' : '成员模板' }}</span></h4>
                    <p>{{ scope === 'group' ? '组内成员在未单独设置模板、也没有个人修改时使用。' : '该成员的配置优先于所属权限组模板。' }}</p>
                  </div>
                  <span class="pv-ahc-state" :class="currentTemplate ? 'is-set' : 'is-default'" data-test="ahc-state">{{ currentTemplate ? '已配置当前业务线模板' : '未配置，当前显示内置默认' }}</span>
                </div>

                <div class="pv-ahc-lines" role="tablist" aria-label="业务线">
                  <button v-for="l in config.lines" :key="l" type="button" role="tab" :aria-selected="line === l ? 'true' : 'false'" class="pv-ahc-line" :class="{ 'is-active': line === l }" :data-test="'ahc-line-' + l" @click="line = l">
                    {{ l }}<i v-if="hasLineTemplate(l)"></i>
                  </button>
                </div>

                <div class="pv-ahc-follow-head">
                  <div><strong>关注指标</strong><span class="pv-ahc-count">已选 {{ followed.length }} / {{ maxFollowed }}</span></div>
                  <span class="pv-ahc-hint">点击切换；成员首页默认展示这些指标卡。</span>
                </div>
                <div class="pv-ahc-follow-grid">
                  <button v-for="m in metrics" :key="m.id" type="button" class="pv-ahc-follow" :class="{ 'is-on': followed.includes(m.id) }" :data-test="'ahc-follow-' + m.id" :aria-pressed="followed.includes(m.id) ? 'true' : 'false'" @click="toggleFollow(m.id)">
                    <span class="pv-ahc-follow-check" aria-hidden="true"></span>
                    <span><b>{{ m.short }}</b><small>{{ m.label }}</small></span>
                  </button>
                </div>

                <div class="pv-ahc-metrics">
                  <div v-for="m in followedMetrics" :key="m.id" class="pv-ahc-metric-row" :data-test="'ahc-metric-' + m.id">
                    <div class="pv-ahc-metric-info">
                      <div class="pv-ahc-metric-title">
                        <strong>{{ m.label }}</strong>
                        <span class="pv-ahc-status" :class="'is-' + (m.status && m.status.tone || 'info')">{{ m.kpiText }} · {{ m.status && m.status.text }}</span>
                      </div>
                      <p>{{ m.description }}</p>
                      <small>{{ m.footRight }}</small>
                    </div>
                    <div class="pv-ahc-metric-controls">
                      <label class="pv-ahc-inline">
                        <span>计算规则</span>
                        <el-select :model-value="ruleOf(m.id)" style="width:220px" :data-test="'ahc-rule-' + m.id" @change="value => setRule(m.id, value)">
                          <el-option v-for="opt in ruleOptions(m.id)" :key="opt.id" :label="opt.label" :value="opt.id" />
                        </el-select>
                      </label>
                      <label v-if="hasTarget(m.id)" class="pv-ahc-inline">
                        <span>达标值{{ percentMetric(m.id) ? '（%）' : '' }}</span>
                        <input class="pv-ahc-number" type="number" min="0" :step="percentMetric(m.id) ? 0.1 : 0.01" :value="targetInput(m.id)" :data-test="'ahc-target-' + m.id" @change="onTargetInput(m.id, $event)" />
                      </label>
                      <button type="button" class="pv-ahc-link" :disabled="!hasOverride(m.id)" :data-test="'ahc-reset-' + m.id" @click="resetMetric(m.id)">恢复默认</button>
                    </div>
                  </div>
                  <p v-if="!followedMetrics.length" class="pv-ahc-empty-note">还没有关注指标，请先在上方选择。</p>
                </div>

                <p class="pv-ahc-precedence">生效顺序：成员个人修改 → 成员模板 → 权限组模板 → 内置默认；同一级优先当前业务线，其次「全部业务线」。移除或切换后请点击右上角「保存模板」。</p>
              </div>
              <div v-else class="pv-ahc-editor pv-ahc-empty">请选择要配置的{{ scope === 'group' ? '权限组' : '成员' }}。</div>
            </div>
          </section>
        </template>

        <div v-else-if="!loading && !error" class="pv-ahc-loading">暂无可配置的权限组，请先到「权限组」页面创建。</div>
      </div>
    `,
    data() {
      return {
        loading: false,
        error: "",
        config: {
          startPages: ["AI 主页", "工作台", "灵犀智析", "数据看板"],
          lines: D.BUSINESS_LINES.slice(),
          groupOptions: [],
          userOptions: [],
          updatedAt: "",
          updatedBy: ""
        },
        startup: { defaultPage: "AI 主页", enabledGroups: [] },
        templates: { groups: {}, users: {} },
        savedTemplates: { groups: {}, users: {} },
        scope: "group",
        target: "",
        line: D.ALL_LINES,
        dirty: false,
        savingStartup: false,
        savingTemplate: false
      };
    },
    computed: {
      metrics() { return D.METRICS; },
      maxFollowed() { return P.MAX_FOLLOWED || 6; },
      allGroupsEnabled() { return this.config.groupOptions.length > 0 && this.startup.enabledGroups.length === this.config.groupOptions.length; },
      targets() {
        if (this.scope === "group") {
          return this.config.groupOptions.map(group => ({ name: group.name, meta: group.desc || "权限组", templates: Object.keys(this.templates.groups[group.name] || {}).length }));
        }
        return this.config.userOptions.map(user => ({
          name: user.name,
          meta: (user.group || "未分配") + (user.active === false ? " · 已停用" : ""),
          templates: Object.keys(this.templates.users[user.name] || {}).length
        }));
      },
      currentTemplate() {
        const key = this.scope === "group" ? "groups" : "users";
        return (this.templates[key][this.target] || {})[this.line] || null;
      },
      currentProfile() { return this.currentTemplate || this.seedForCurrent(); },
      followed() {
        const p = this.currentProfile || {};
        return Array.isArray(p.followed) ? p.followed : [];
      },
      followedMetrics() {
        const p = this.currentProfile;
        return P.followedMetricsForProfile(p, this.line).filter(metric => this.followed.includes(metric.id));
      },
      updatedText() {
        if (!this.config.updatedAt) return "尚未保存过，使用内置默认";
        const date = new Date(this.config.updatedAt);
        const text = Number.isNaN(date.getTime()) ? this.config.updatedAt : date.toLocaleString("zh-CN", { hour12: false });
        return text + (this.config.updatedBy ? " · " + this.config.updatedBy : "");
      }
    },
    mounted() { this.load(); },
    methods: {
      /** 与网关同一套种子：成员按姓名 / 岗位；权限组按组名回落到岗位示例 */
      seedFor(scopeKey, name) {
        if (scopeKey === "users") {
          const user = this.config.userOptions.find(item => item.name === name);
          return P.sanitizeProfile(P.profileSeedFor({ name, group: user && user.group || "", role: user && user.group || "" }));
        }
        return P.sanitizeProfile(P.profileSeedFor({ group: name, role: name }));
      },
      seedForCurrent() { return this.seedFor(this.scope === "group" ? "groups" : "users", this.target); },
      async load() {
        if (this.loading) return;
        this.loading = true;
        this.error = "";
        try {
          const { response, error } = await fetchGateway("/v1/ai-home/config");
          if (!response) {
            this.error = error === "timeout" ? "读取配置超时，请稍后重试" : "无法连接分析网关，请确认网关已启动后重试";
            return;
          }
          if (response.status === 403) { this.error = "只有门户管理员可以查看与修改 AI 看板配置"; return; }
          const data = await response.json().catch(() => ({}));
          if (!response.ok) { this.error = data.error || "读取配置失败（HTTP " + response.status + "）"; return; }
          this.applyConfig(data);
        } catch (err) {
          this.error = "读取配置失败：" + (err && err.message || "未知错误");
        } finally {
          this.loading = false;
        }
      },
      reload() {
        if (this.loading) return;
        if (!this.dirty) { this.load(); return; }
        ep.ElMessageBox.confirm("有未保存的模板修改，重新加载会丢弃这些修改。", "重新加载", {
          type: "warning", confirmButtonText: "重新加载", cancelButtonText: "取消"
        }).then(() => this.load()).catch(() => {});
      },
      applyConfig(data) {
        const templates = data && data.templates || {};
        this.config = {
          startPages: Array.isArray(data.startPages) && data.startPages.length ? data.startPages.slice() : ["AI 主页", "工作台", "灵犀智析", "数据看板"],
          lines: Array.isArray(data.lines) && data.lines.length ? data.lines.slice() : D.BUSINESS_LINES.slice(),
          groupOptions: Array.isArray(data.groupOptions) ? data.groupOptions.slice() : [],
          userOptions: Array.isArray(data.userOptions) ? data.userOptions.slice() : [],
          updatedAt: data.updatedAt || "",
          updatedBy: data.updatedBy || ""
        };
        const startup = data.startup || {};
        this.startup = {
          defaultPage: this.config.startPages.includes(startup.defaultPage) ? startup.defaultPage : "AI 主页",
          enabledGroups: Array.isArray(startup.enabledGroups) ? startup.enabledGroups.filter(name => this.config.groupOptions.some(group => group.name === name)) : []
        };
        this.templates = { groups: clone(templates.groups || {}), users: clone(templates.users || {}) };
        this.savedTemplates = clone(this.templates);
        if (!this.target || !this.targets.some(item => item.name === this.target)) this.target = this.targets[0] ? this.targets[0].name : "";
        if (!this.config.lines.includes(this.line)) this.line = this.config.lines[0] || D.ALL_LINES;
        this.dirty = false;
      },
      applyTemplates(data) {
        const templates = data && data.templates || {};
        this.templates = { groups: clone(templates.groups || {}), users: clone(templates.users || {}) };
        this.savedTemplates = clone(this.templates);
        this.config.updatedAt = data && data.updatedAt || "";
        this.config.updatedBy = data && data.updatedBy || "";
        this.dirty = false;
      },
      switchScope(value) {
        if (this.scope === value) return;
        this.scope = value;
        const list = this.targets;
        this.target = list[0] ? list[0].name : "";
      },
      selectTarget(name) { this.target = name; },
      hasLineTemplate(line) {
        const key = this.scope === "group" ? "groups" : "users";
        const byLine = this.templates[key][this.target] || {};
        return Boolean(byLine[line]);
      },
      toggleAllGroups() {
        this.startup.enabledGroups = this.allGroupsEnabled ? [] : this.config.groupOptions.map(group => group.name);
      },
      mutateProfile(mutator) {
        if (!this.target) return;
        const key = this.scope === "group" ? "groups" : "users";
        const bucket = this.templates[key];
        if (!bucket[this.target]) bucket[this.target] = {};
        if (!bucket[this.target][this.line]) bucket[this.target][this.line] = clone(this.seedForCurrent());
        mutator(bucket[this.target][this.line]);
        this.dirty = true;
      },
      toggleFollow(id) {
        const profile = this.currentProfile || {};
        const selected = Array.isArray(profile.followed) ? profile.followed : [];
        const has = selected.includes(id);
        if (has && selected.length <= 1) { ep.ElMessage.warning("至少保留 1 个关注指标"); return; }
        if (!has && selected.length >= this.maxFollowed) { ep.ElMessage.warning("最多关注 " + this.maxFollowed + " 个指标"); return; }
        this.mutateProfile(profile => {
          const current = Array.isArray(profile.followed) ? profile.followed : [];
          profile.followed = has ? current.filter(item => item !== id) : [...current, id];
        });
      },
      ruleOptions(id) { return D.RULE_OPTIONS[id] || []; },
      ruleOf(id) {
        const profile = this.currentProfile || {};
        const options = this.ruleOptions(id);
        const value = profile.rules && profile.rules[id];
        return value && options.some(option => option.id === value) ? value : (options[0] ? options[0].id : "");
      },
      setRule(id, value) {
        const options = this.ruleOptions(id);
        if (!options.some(option => option.id === value)) return;
        this.mutateProfile(profile => {
          profile.rules = profile.rules || {};
          profile.rules[id] = value;
        });
      },
      hasTarget(id) {
        const metric = D.METRIC_MAP[id];
        return Boolean(metric) && metric.targetMode !== null && metric.targetMode !== undefined;
      },
      percentMetric(id) { return isPercent(D.METRIC_MAP[id] || {}); },
      targetOf(id) {
        const profile = this.currentProfile || {};
        if (profile.targets && hasOwn(profile.targets, id)) return profile.targets[id];
        const metric = D.METRIC_MAP[id];
        return metric ? metric.target : undefined;
      },
      targetInput(id) {
        const value = this.targetOf(id);
        if (value === null || value === undefined || !Number.isFinite(Number(value))) return "";
        return this.percentMetric(id) ? round(Number(value) * 100, 4) : value;
      },
      onTargetInput(id, event) {
        const metric = D.METRIC_MAP[id];
        if (!metric) return;
        const raw = event && event.target ? event.target.value : "";
        if (raw === "" || raw === null) { if (event && event.target) event.target.value = this.targetInput(id); return; }
        let value = Number(raw);
        const percent = isPercent(metric);
        if (!Number.isFinite(value) || value <= 0 || (percent && value >= 150)) {
          ep.ElMessage.warning(percent ? "百分比请输入大于 0 且小于 150 的数值（如 3.5 表示 3.5%）" : "请输入大于 0 的数值");
          if (event && event.target) event.target.value = this.targetInput(id);
          return;
        }
        if (percent) value = round(value / 100, 4);
        else if (metric.format === "int") value = Math.round(value);
        this.mutateProfile(profile => {
          profile.targets = profile.targets || {};
          profile.targets[id] = value;
        });
      },
      hasOverride(id) {
        const seed = this.seedForCurrent();
        const options = this.ruleOptions(id);
        const seedRule = seed.rules && seed.rules[id] || (options[0] ? options[0].id : "");
        if (this.ruleOf(id) !== seedRule) return true;
        if (!this.hasTarget(id)) return false;
        const seedTarget = seed.targets && hasOwn(seed.targets, id) ? seed.targets[id] : (D.METRIC_MAP[id] && D.METRIC_MAP[id].target);
        return Math.abs(Number(this.targetOf(id)) - Number(seedTarget)) > 1e-9;
      },
      resetMetric(id) {
        const seed = this.seedForCurrent();
        this.mutateProfile(profile => {
          profile.rules = profile.rules || {};
          if (seed.rules && seed.rules[id]) profile.rules[id] = seed.rules[id];
          else delete profile.rules[id];
          profile.targets = profile.targets || {};
          if (seed.targets && hasOwn(seed.targets, id)) profile.targets[id] = seed.targets[id];
          else delete profile.targets[id];
        });
      },
      removeLine() {
        if (!this.currentTemplate) return;
        const key = this.scope === "group" ? "groups" : "users";
        const byLine = this.templates[key][this.target];
        if (byLine) {
          delete byLine[this.line];
          if (!Object.keys(byLine).length) delete this.templates[key][this.target];
        }
        this.dirty = true;
        ep.ElMessage.info("已移除当前业务线模板，点击「保存模板」后生效");
      },
      async saveStartup() {
        if (this.savingStartup) return;
        const enabled = this.startup.enabledGroups.filter(name => this.config.groupOptions.some(group => group.name === name));
        this.savingStartup = true;
        try {
          const { response, error } = await fetchGateway("/v1/ai-home/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ startup: { defaultPage: this.startup.defaultPage, enabledGroups: enabled } })
          });
          if (!response) { ep.ElMessage.error(error === "timeout" ? "保存超时，请稍后重试" : "保存失败：无法连接分析网关"); return; }
          const data = await response.json().catch(() => ({}));
          if (!response.ok) { ep.ElMessage.error(data.error || "保存失败（HTTP " + response.status + "）"); return; }
          const startup = data.startup || { defaultPage: this.startup.defaultPage, enabledGroups: enabled };
          this.startup = { defaultPage: startup.defaultPage, enabledGroups: Array.isArray(startup.enabledGroups) ? startup.enabledGroups.slice() : [] };
          this.config.updatedAt = data.updatedAt || "";
          this.config.updatedBy = data.updatedBy || "";
          homeConfigSync.applyStartup(startup);
          ep.ElMessage.success("启动配置已保存；权限组启用范围立即生效，默认启动页在新打开站点时生效");
        } catch (err) {
          ep.ElMessage.error("保存失败：" + (err && err.message || "未知错误"));
        } finally {
          this.savingStartup = false;
        }
      },
      async saveTemplate() {
        if (this.savingTemplate) return;
        const groups = {};
        const users = {};
        [["groups", groups], ["users", users]].forEach(([scopeKey, output]) => {
          Object.entries(this.templates[scopeKey] || {}).forEach(([name, byLine]) => {
            const lines = {};
            Object.entries(byLine || {}).forEach(([line, profile]) => {
              if (!D.BUSINESS_LINES.includes(line) || !profile || typeof profile !== "object") return;
              lines[line] = P.sanitizeProfile(profile, this.seedFor(scopeKey, name));
            });
            if (Object.keys(lines).length) output[name] = lines;
          });
        });
        this.savingTemplate = true;
        try {
          const { response, error } = await fetchGateway("/v1/ai-home/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ templates: { groups, users } })
          });
          if (!response) { ep.ElMessage.error(error === "timeout" ? "保存超时，请稍后重试" : "保存失败：无法连接分析网关"); return; }
          const data = await response.json().catch(() => ({}));
          if (!response.ok) { ep.ElMessage.error(data.error || "保存失败（HTTP " + response.status + "）"); return; }
          this.applyTemplates(data);
          ep.ElMessage.success("看板模板已保存，未做个人修改的成员会按新模板展示");
        } catch (err) {
          ep.ElMessage.error("保存失败：" + (err && err.message || "未知错误"));
        } finally {
          this.savingTemplate = false;
        }
      }
    }
  };

  mount("#aiHomeConfigView", AiHomeConfigApp, "ai-home-config");
})();
