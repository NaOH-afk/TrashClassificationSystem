const { setupPlaceholderPage } = require('../../utils/page-placeholder');

function createAdminPlaceholderPage(moduleId) {
  return {
    data: { title: '', desc: '', apis: [] },
    onLoad() {
      setupPlaceholderPage(this, moduleId);
    },
  };
}

module.exports = { createAdminPlaceholderPage };
