const { getBaseUrl } = require('./config');
const storage = require('./storage');

function appendQuery(url, query) {
  if (!query || !Object.keys(query).length) return url;
  const qs = Object.keys(query)
    .filter((k) => query[k] !== undefined && query[k] !== null && query[k] !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`)
    .join('&');
  return qs ? (url.indexOf('?') >= 0 ? `${url}&${qs}` : `${url}?${qs}`) : url;
}

function getAuthHeader() {
  const token = storage.get(storage.KEYS.ACCESS);
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

function request(options) {
  const {
    url,
    method = 'GET',
    data,
    query,
    needAuth = false,
    header = {},
    timeout = 30000,
  } = options;

  const headers = {
    'Content-Type': 'application/json',
    ...header,
  };

  if (needAuth) {
    Object.assign(headers, getAuthHeader());
  }

  let body = data;
  if (body !== undefined && method !== 'GET' && method !== 'DELETE') {
    body = JSON.stringify(body);
  }

  const fullUrl = `${getBaseUrl()}${appendQuery(url, query)}`;

  return new Promise((resolve, reject) => {
    dd.httpRequest({
      url: fullUrl,
      method,
      headers,
      data: body,
      dataType: 'json',
      timeout,
      success(res) {
        const status = res.status || res.statusCode || 0;
        const payload = res.data;
        if (status >= 200 && status < 300) {
          resolve({ status, data: payload, headers: res.headers });
          return;
        }
        reject({
          type: 'http',
          status,
          data: payload,
          message: (payload && payload.message) || `请求失败 (${status})`,
        });
      },
      fail(err) {
        let message = (err && err.errorMessage) || '网络请求失败';
        if (/white\s*list|domain\s*list|合法域名|安全域名/i.test(message)) {
          message =
            '真机需在钉钉开放平台配置 HTTP 安全域名（如 http://192.168.1.101:8000），模拟器请勾选不校验域名';
        }
        reject({
          type: 'network',
          message,
          raw: err,
        });
      },
    });
  });
}

/**
 * POST /api/v1/recognize/  multipart: image + source
 */
function uploadFile(options) {
  const {
    url,
    filePath,
    fileName = 'image',
    formData = {},
    needAuth = false,
    withAuthIfPresent = false,
  } = options;
  const header =
    needAuth || withAuthIfPresent ? getAuthHeader() : {};

  return new Promise((resolve, reject) => {
    dd.uploadFile({
      url: `${getBaseUrl()}${url}`,
      filePath,
      fileName,
      fileType: 'image',
      header,
      formData,
      success(res) {
        const status = parseInt(res.statusCode, 10) || 0;
        let payload = res.data;
        try {
          if (typeof payload === 'string') payload = JSON.parse(payload);
        } catch (e) {
          /* 保持字符串 */
        }
        if (status >= 200 && status < 300) {
          resolve({ status, data: payload });
          return;
        }
        reject({
          type: 'http',
          status,
          data: payload,
          message: (payload && payload.message) || `上传失败 (${status})`,
        });
      },
      fail(err) {
        let message = (err && err.errorMessage) || '图片上传失败';
        if (/white\s*list|domain\s*list|合法域名|安全域名/i.test(message)) {
          message = '上传域名未加入白名单，请在钉钉开放平台配置 HTTP 安全域名';
        }
        reject({
          type: 'network',
          message,
          raw: err,
        });
      },
    });
  });
}

module.exports = { request, uploadFile, appendQuery, getAuthHeader };
