function unwrapData(body) {
  if (!body || typeof body !== 'object') {
    return body;
  }
  if (body.code !== undefined) {
    if (body.code !== 0) {
      return { __error: true, message: body.message || '请求失败', raw: body };
    }
    if (body.data !== undefined) {
      return body.data;
    }
  }
  return body;
}

function unwrapList(body) {
  const data = unwrapData(body);
  if (data && data.__error) {
    return { error: data.message, items: [], total: 0 };
  }
  if (Array.isArray(data)) {
    return { items: data, total: data.length };
  }
  if (data && Array.isArray(data.results)) {
    return {
      items: data.results,
      total: data.count != null ? data.count : data.results.length,
      next: data.next,
    };
  }
  if (data && Array.isArray(data.items)) {
    return { items: data.items, total: data.total || data.items.length };
  }
  return { items: [], total: 0 };
}

function getErrorMessage(err, fallback) {
  if (!err) return fallback || '请求失败';
  if (err.message) return err.message;
  const data = err.data;
  if (data && data.message) return data.message;
  return fallback || '请求失败';
}

function mediaUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const { getBaseUrl } = require('./config');
  const base = getBaseUrl().replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}

module.exports = {
  unwrapData,
  unwrapList,
  getErrorMessage,
  mediaUrl,
};
