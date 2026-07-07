/** 开发环境 baseUrl，真机调试请用局域网地址 */
const ENV_OPTIONS = {
  lan: 'http://192.168.1.102:8000',
  local: 'http://127.0.0.1:8000',
};

const STORAGE_KEY_ENV = 'dev_base_env';

function getBaseUrl() {
  const env = dd.getStorageSync({ key: STORAGE_KEY_ENV }).data || 'lan';
  return ENV_OPTIONS[env] || ENV_OPTIONS.lan;
}

function setBaseEnv(env) {
  dd.setStorageSync({ key: STORAGE_KEY_ENV, data: env });
}

function getBaseEnv() {
  const env = dd.getStorageSync({ key: STORAGE_KEY_ENV }).data;
  return env || 'lan';
}

/** 小程序展示版本号 */
const APP_VERSION = '1.0.0';

/** 开发模式：为 true 时显示 Mock 等调试提示；上线前改为 false */
const DEV_MODE = true;

function isDevMode() {
  return DEV_MODE;
}

module.exports = {
  APP_VERSION,
  ENV_OPTIONS,
  STORAGE_KEY_ENV,
  getBaseUrl,
  setBaseEnv,
  getBaseEnv,
  isDevMode,
};
