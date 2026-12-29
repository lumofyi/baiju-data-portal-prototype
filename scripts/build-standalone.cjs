const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const sourcePath = path.join(root, "index.html");
const outputPath = path.join(root, "baiju-data-portal-feishu-standalone.html");

const imagePaths = [
  "assets/momentx-observatory-logo.jpg",
  "assets/momentx-observatory-favicon-32.png",
  "assets/momentx-observatory-icon.png",
  "assets/nav-dashboard-default.svg",
  "assets/nav-dashboard-active.svg",
  "assets/nav-service-default.svg",
  "assets/nav-service-active.svg",
  "assets/nav-asset-default.svg",
  "assets/nav-asset-active.svg",
  "assets/nav-permission-default.svg",
  "assets/nav-permission-active.svg",
  "assets/nav-push-default.svg",
  "assets/nav-push-active.svg",
  // 侧栏图标按「默认/选中」成对列举：漏一个就会让单文件版在别人电脑上缺图标
  "assets/nav-home-default.svg",
  "assets/nav-home-active.svg",
  // AI 主页：房屋 + 灵犀星芒，默认 / 选中两态成对
  "assets/nav-aihome-default.svg",
  "assets/nav-aihome-active.svg",
  "assets/nav-analysis-default.svg",
  "assets/nav-analysis-active.svg",
  "assets/nav-alert-default.svg",
  "assets/nav-alert-active.svg",
  "assets/nav-system-default.svg",
  "assets/nav-system-active.svg",
  "assets/nav-ai-default.svg",
  "assets/nav-ai-active.svg",
  // 大数据工具箱：一级图标 + 每个工具卡片/页签用的区分图标
  "assets/nav-toolbox-default.svg",
  "assets/nav-toolbox-active.svg",
  "assets/tool-backfill.svg",
  "assets/tool-compare.svg",
  "assets/tool-env.svg",
  "assets/nav-toolbox-biz-default.svg",
  "assets/nav-toolbox-biz-active.svg",
  "assets/tool-audience.svg",
  "assets/tool-drama-account.svg",
  // AI 中心 · Skill 图标：Skill 配置列表与工作台场景卡片共用，漏配会让分享出去的单文件版缺图
  "assets/skill-query.svg",
  "assets/skill-asset.svg",
  "assets/skill-lineage.svg",
  "assets/skill-attribution.svg",
  "assets/skill-single-table.svg",
  "assets/lingxi-mark.svg",
  "assets/feishu-icon.svg",
  "assets/home-hero.png",
  "assets/hub-card-boards.png",
  "assets/hub-card-ai.png",
  "assets/hub-card-tables.png",
  "assets/hub-card-perm.png"
];

const textAssets = [
  { assetPath: "assets/vendor/element-plus.css", kind: "style" },
  { assetPath: "assets/cp-vue-module.css", kind: "style" },
  { assetPath: "assets/portal-vue-module.css", kind: "style" },
  { assetPath: "assets/portal-shell.css", kind: "style" },
  { assetPath: "assets/portal-lanhu-theme.css", kind: "style" },
  { assetPath: "assets/portal-ai-ui.css", kind: "style" },
  { assetPath: "assets/portal-ai-chat.css", kind: "style" },
  { assetPath: "assets/portal-home.css", kind: "style" },
  { assetPath: "assets/portal-heroui-theme.css", kind: "style" },
  { assetPath: "assets/portal-ai-home.css", kind: "style" },
  { assetPath: "assets/gateway-auth.js", kind: "script" }, // 必须在 portal-bridge.js 之前：负责登录态与请求鉴权
  { assetPath: "assets/portal-routes.js", kind: "script" }, // 必须在 portal-bridge.js 之前：页面名与地址的对照表
  { assetPath: "assets/portal-bridge.js", kind: "script" },
  { assetPath: "assets/cp-bridge.js", kind: "script" },
  { assetPath: "assets/vendor/vue.global.prod.js", kind: "script" },
  { assetPath: "assets/vendor/element-plus.full.min.js", kind: "script" },
  { assetPath: "assets/vendor/element-plus.zh-cn.min.js", kind: "script" },
  { assetPath: "assets/vendor/gpt-vis.min.js", kind: "script" },
  { assetPath: "assets/cp-vue-module.js", kind: "script" },
  // 门户前端按页面拆成 assets/portal/*.js，按 manifest.json 的加载顺序逐个内联
  ...JSON.parse(fs.readFileSync(path.join(root, "assets/portal/manifest.json"), "utf8")).map(file => ({ assetPath: `assets/portal/${file}`, kind: "script" }))
];

let html = fs.readFileSync(sourcePath, "utf8");
const lazyInlineScripts = [];

for (const { assetPath, kind } of textAssets) {
  const absolutePath = path.join(root, assetPath);
  const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tagPattern = kind === "style"
    ? new RegExp(`<link rel="stylesheet" href="${escaped}(\\?v=[^"]*)?"\\s*/?>`)
    : new RegExp(`<script src="${escaped}(\\?v=[^"]*)?"><\\/script>`);
  if (!fs.existsSync(absolutePath)) throw new Error(`Missing standalone asset: ${assetPath}`);
  const source = fs.readFileSync(absolutePath, "utf8");
  const inlineTag = kind === "style"
    ? `<style data-inline-source="${assetPath}">${source.replace(/<\/style/gi, "<\\/style")}</style>`
    : `<script data-inline-source="${assetPath}">${source.replace(/<\/script/gi, "<\\/script")}</script>`;
  if (tagPattern.test(html)) {
    html = html.replace(tagPattern, () => inlineTag);
  } else if (kind === "script" && assetPath.startsWith("assets/portal/")) {
    // 路径 1：多文件 Web 版已将非首屏页面改为动态按路由加载；单文件版自动收集并在 boot.js 前内联，保持离线可双击打开
    lazyInlineScripts.push(inlineTag);
  } else {
    throw new Error(`Standalone asset tag not found in index.html: ${assetPath}`);
  }
}

if (lazyInlineScripts.length) {
  const bootMarker = `<script data-inline-source="assets/portal/boot.js">`;
  const flagScript = `<script>window.__PORTAL_STANDALONE__ = true;</script>\n  `;
  if (!html.includes(bootMarker)) throw new Error("Standalone boot.js marker not found");
  html = html.replace(bootMarker, () => `${flagScript}${lazyInlineScripts.join("\n  ")}\n  ${bootMarker}`);
}

for (const imagePath of imagePaths) {
  const imageBuffer = fs.readFileSync(path.join(root, imagePath));
  const mimeType = imagePath.endsWith(".svg")
    ? "image/svg+xml"
    : imagePath.endsWith(".jpg")
      ? "image/jpeg"
      : "image/png";
  const dataUri = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
  const escapedImg = imagePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  html = html.replace(new RegExp(`${escapedImg}(\\?v=[^"'\\s)]*)?`, "g"), () => dataUri);
}

fs.writeFileSync(outputPath, html);
console.log(`Standalone prototype generated: ${outputPath}`);
