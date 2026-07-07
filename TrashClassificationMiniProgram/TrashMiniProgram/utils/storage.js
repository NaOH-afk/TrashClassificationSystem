const KEYS = {
  ACCESS: 'access_token',
  REFRESH: 'refresh_token',
  USERNAME: 'login_username',
  USER_INFO: 'user_info',
  LAST_RECOGNIZE_RESULT: 'last_recognize_result',
  REMEMBER_PASSWORD: 'login_remember_password',
  REMEMBER_USERNAME: 'login_remember_username',
  SAVED_PASSWORD: 'login_saved_password',
};

function set(key, data) {
  dd.setStorageSync({ key, data });
}

function get(key) {
  const res = dd.getStorageSync({ key });
  return res.data;
}

function remove(key) {
  dd.removeStorageSync({ key });
}

function clearAuth() {
  remove(KEYS.ACCESS);
  remove(KEYS.REFRESH);
  remove(KEYS.USERNAME);
  remove(KEYS.USER_INFO);
}

function isLoggedIn() {
  return !!get(KEYS.ACCESS);
}

module.exports = {
  KEYS,
  set,
  get,
  remove,
  clearAuth,
  isLoggedIn,
};
