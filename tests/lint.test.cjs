/**
 * 前端静态检查：assets 下所有脚本不能引用未定义的变量（no-undef）。
 * 前端是无构建的多个 <script>，这类错误只有运行到那段代码才会报 ReferenceError；这里把它提前到测试阶段。
 * 拆分 / 修改前端文件后必须保持通过。
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

test("assets 下的脚本没有未定义的变量引用", () => {
  try {
    execFileSync(process.execPath, [path.join(__dirname, "..", "node_modules", "eslint", "bin", "eslint.js"), "assets"], { cwd: path.join(__dirname, ".."), stdio: "pipe" });
  } catch (error) {
    assert.fail(`发现未定义的变量引用：\n${String(error.stdout || error.message).split("\n").slice(0, 20).join("\n")}`);
  }
});

test("assets/portal/manifest.json、index.html 的同步脚本与 PAGE_SCRIPTS 懒加载声明、磁盘文件一致", () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const root = path.join(__dirname, "..");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "assets/portal/manifest.json"), "utf8"));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const core = fs.readFileSync(path.join(root, "assets/portal/core.js"), "utf8");
  const tags = [...html.matchAll(/<script src="assets\/portal\/([^"?]+)\?v=[^"]+"><\/script>/g)].map(match => match[1]);
  // 入口只同步加载首屏所需的公共库与核心页面，其余页面脚本由 core.js 的 PAGE_SCRIPTS 按路由懒加载。
  // 保留与旧断言同等的覆盖面：同步脚本 + PAGE_SCRIPTS 必须恰好覆盖 manifest，且同步脚本顺序不变。
  assert.deepEqual(tags, manifest.filter(file => tags.includes(file)), "index.html 中同步加载的 portal 脚本必须保持 manifest.json 中的相对顺序");
  assert.ok(tags.includes("core.js"), "入口必须同步加载 core.js");
  assert.ok(tags.includes("boot.js"), "入口必须同步加载 boot.js");
  assert.equal(tags.at(-1), "boot.js", "同步脚本里 boot.js 必须最后加载");
  const onDisk = fs.readdirSync(path.join(root, "assets/portal")).filter(file => file.endsWith(".js")).sort();
  assert.deepEqual([...manifest].sort(), onDisk, "manifest.json 必须覆盖 assets/portal 下的全部脚本，不能多也不能少");
  assert.equal(manifest[0], "core.js", "core.js 必须最先加载");
  assert.equal(manifest.at(-1), "boot.js", "boot.js 必须最后加载");
  const marker = "const PAGE_SCRIPTS = ";
  const pageStart = core.indexOf(marker);
  const pageEnd = core.indexOf("\n  };", pageStart);
  assert.ok(pageStart >= 0 && pageEnd > pageStart, "core.js 应声明 PAGE_SCRIPTS 懒加载表");
  const pageScripts = vm.runInNewContext("(" + core.slice(pageStart + marker.length, pageEnd + 4) + ")", {});
  const lazy = new Set();
  Object.entries(pageScripts).forEach(([page, list]) => {
    assert.ok(Array.isArray(list), `PAGE_SCRIPTS[${page}] 应是数组`);
    list.forEach(rel => {
      assert.ok(rel.startsWith("assets/portal/"), `PAGE_SCRIPTS[${page}] 的脚本路径应在 assets/portal/ 下：${rel}`);
      const file = rel.slice("assets/portal/".length);
      assert.ok(manifest.includes(file), `PAGE_SCRIPTS[${page}] 引用了 manifest 之外的脚本：${file}`);
      assert.ok(onDisk.includes(file), `PAGE_SCRIPTS[${page}] 引用了磁盘上不存在的脚本：${file}`);
      assert.ok(!tags.includes(file), `脚本已由 index.html 同步加载，不应再声明为懒加载：${file}`);
      lazy.add(file);
    });
  });
  assert.deepEqual([...lazy, ...tags].sort(), [...manifest].sort(), "index.html 同步脚本 + PAGE_SCRIPTS 懒加载声明必须恰好覆盖 manifest.json 中的全部脚本");
  const versions = new Set([...html.matchAll(/assets\/portal\/[^"?]+\?v=([^"]+)/g)].map(match => match[1]));
  assert.equal(versions.size, 1, `assets/portal 下的脚本必须使用同一个版本号，当前有：${[...versions].join("、")}`);
});
