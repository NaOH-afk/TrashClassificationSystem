const API = require('../config/api');
const { request } = require('./request');
const storage = require('./storage');
const { unwrapData: unwrapBody } = require('./response');

function checkBusinessCode(body) {
  if (body && body.code !== undefined && body.code !== 0) {
    return Promise.reject({
      type: 'business',
      message: body.message || '请求失败',
      data: body,
    });
  }
  return null;
}

function extractTokens(payload) {
  const body = unwrapBody(payload) || payload;
  if (body && body.__error) return null;
  if (!body || typeof body !== 'object') {
    return null;
  }
  if (body.access) {
    return { access: body.access, refresh: body.refresh };
  }
  return null;
}

function extractUser(payload) {
  const body = unwrapBody(payload) || payload;
  if (body && body.__error) return null;
  if (!body || typeof body !== 'object') {
    return null;
  }
  if (body.user && typeof body.user === 'object') {
    return body.user;
  }
  if (body.username) {
    return body;
  }
  return null;
}

function saveSession(username, tokens, user) {
  storage.set(storage.KEYS.ACCESS, tokens.access);
  if (tokens.refresh) {
    storage.set(storage.KEYS.REFRESH, tokens.refresh);
  }
  storage.set(storage.KEYS.USERNAME, username);
  if (user) {
    storage.set(storage.KEYS.USER_INFO, user);
  }
}

function login(username, password) {
  return request({
    url: API.auth.login,
    method: 'POST',
    data: { username, password },
  }).then((res) => {
    const body = res.data;
    const bizErr = checkBusinessCode(body);
    if (bizErr) return bizErr;

    const tokens = extractTokens(body);
    if (!tokens || !tokens.access) {
      const msg =
        (body && body.message) ||
        '登录响应中未找到 access / refresh，请核对后端返回格式';
      return Promise.reject({ type: 'business', message: msg, data: body });
    }
    const user = extractUser(body);
    const displayName = (user && user.username) || username;
    saveSession(displayName, tokens, user);
    return { username: displayName, tokens, user };
  });
}

function register(payload) {
  return request({
    url: API.auth.register,
    method: 'POST',
    data: {
      username: payload.username,
      email: payload.email,
      password: payload.password,
      password_confirm: payload.password_confirm,
    },
  }).then((res) => {
    const body = res.data;
    const bizErr = checkBusinessCode(body);
    if (bizErr) return bizErr;
    const data = unwrapBody(body);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message, data: data.raw });
    }
    return { data: data || body, raw: body };
  });
}

function refreshToken() {
  const refresh = storage.get(storage.KEYS.REFRESH);
  if (!refresh) {
    return Promise.reject({ type: 'auth', message: '无 refresh token' });
  }
  return request({
    url: API.auth.refresh,
    method: 'POST',
    data: { refresh },
  }).then((res) => {
    const body = res.data;
    const bizErr = checkBusinessCode(body);
    if (bizErr) return bizErr;

    const tokens = extractTokens(body);
    if (!tokens || !tokens.access) {
      return Promise.reject({
        type: 'business',
        message: '刷新 token 失败：响应格式异常',
        data: body,
      });
    }
    storage.set(storage.KEYS.ACCESS, tokens.access);
    if (tokens.refresh) {
      storage.set(storage.KEYS.REFRESH, tokens.refresh);
    }
    return tokens;
  });
}

function fetchMe() {
  return request({
    url: API.auth.me,
    method: 'GET',
    needAuth: true,
  }).then((res) => {
    const body = res.data;
    const bizErr = checkBusinessCode(body);
    if (bizErr) return bizErr;

    const user = unwrapBody(body) || body;
    if (user && user.__error) {
      return Promise.reject({ type: 'business', message: user.message, data: user.raw });
    }
    if (user && typeof user === 'object') {
      storage.set(storage.KEYS.USER_INFO, user);
      if (user.username) {
        storage.set(storage.KEYS.USERNAME, user.username);
      }
    }
    return user;
  });
}

function healthCheck() {
  return request({
    url: API.health,
    method: 'GET',
  }).then((res) => {
    const body = res.data;
    const bizErr = checkBusinessCode(body);
    if (bizErr) return bizErr;
    const data = unwrapBody(body);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message, data: data.raw });
    }
    return data || body;
  });
}

function logout() {
  storage.clearAuth();
}

function getCachedUser() {
  return storage.get(storage.KEYS.USER_INFO);
}

/** 是否具备管理后台权限（与 profile 角色展示逻辑一致） */
function isAdminUser(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.is_superuser || user.is_staff) return true;
  const raw = user.role ? String(user.role).trim().toLowerCase() : '';
  return ['admin', 'administrator', 'staff', 'superuser'].indexOf(raw) >= 0;
}

module.exports = {
  login,
  register,
  refreshToken,
  fetchMe,
  healthCheck,
  logout,
  getCachedUser,
  isAdminUser,
  extractTokens,
  saveSession,
};
