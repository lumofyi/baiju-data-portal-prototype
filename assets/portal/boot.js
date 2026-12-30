/**
 * 启动：全部页面挂载完成后的收尾（对外 API、首次页面同步、服务端权限同步）
 * 依赖 core.js（window.PortalVue）；由 portal-vue-module.js 按页面拆分而来。
 */
(() => {
  "use strict";
  if (!window.PortalVue) return;
  const {
    bridge,
    canEditMenu,
    canEditPage,
    canViewMenu,
    currentPage,
    denyEdit,
    ensureMounted,
    ensurePageMounted,
    knowledgeSync,
    orgSync,
    boardSync,
    catalogSync,
    homeConfigSync,
    reportBatchSync,
    track,
    refreshTick,
    state,
    syncPrimaryAction
  } = window.PortalVue;


  document.getElementById("portalApp").dataset.elementMigrated = "true";
  document.querySelector(".page-head")?.classList.toggle("portal-vue-head-hidden", ["新增API","新建人群包","Quick BI 展示","配置权限","无权限","维表数据维护","AI 看板配置"].includes(currentPage.value));
  window.portalVueModuleApi = {
    refresh(page = bridge.getPage()) {
      ensurePageMounted(page);
      currentPage.value = page;
      refreshTick.value += 1;
      syncPrimaryAction();
    },
    ensureMounted,
    ensurePageMounted,
    canEdit: canEditMenu,
    canView: canViewMenu,
    canEditPage,
    denyEdit,
    state,
    orgSync,
    boardSync,
    catalogSync,
    homeConfigSync
  };
  syncPrimaryAction();
  const initialPage = bridge.getPage();
  ensurePageMounted(initialPage);
  window.dispatchEvent(new CustomEvent("portal:page-change", { detail: { page: initialPage } }));
  /* 访问记录：每次切页上报一条页面访问；离开数据看板就结束看板访问 */
  window.addEventListener("portal:page-change", event => {
    const page = event.detail?.page;
    if (!page) return;
    track.pageView(page);
    if (page !== "数据看板" && page !== "工作台") track.stopBoardVisit();
  });
  /* 首屏仅拉取鉴权/菜单与工作台卡片所需的轻量接口；catalog / knowledge / report-batches 改为按路由按需拉取 */
  Promise.all([orgSync.load(), boardSync.load(), homeConfigSync.load()]).finally(() => {
    // 没有明确地址的首屏按管理员配置的默认启动页打开；带地址的链接与刷新仍优先原地址
    bridge.applyStartupDefault?.();
    bridge.recheckRoute?.();
  });
})();
