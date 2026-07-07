const { getModule } = require('../config/modules');

/**
 * 占位页通用逻辑：从 modules 注册表加载标题与接口说明
 */
function setupPlaceholderPage(page, moduleId) {
  const mod = getModule(moduleId);
  if (!mod) return;
  page.setData({
    title: mod.title,
    desc: mod.desc || '功能开发中，界面位置已固定',
    apis: mod.apis || [],
  });
}

module.exports = { setupPlaceholderPage };
