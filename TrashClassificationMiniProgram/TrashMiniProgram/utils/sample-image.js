const API = require('../config/api');
const { getBaseUrl } = require('./config');
const { getAuthHeader, appendQuery } = require('./request');
const { mediaUrl } = require('./response');

const srcCache = Object.create(null);
const failedCache = Object.create(null);
const MAX_PREVIEW_RETRIES = 1;

function guessImageExt(filePath) {
  const ext = String(filePath || '').split('.').pop().toLowerCase();
  if (ext === 'png' || ext === 'webp' || ext === 'gif' || ext === 'jpg' || ext === 'jpeg') {
    return ext === 'jpg' ? 'jpeg' : ext;
  }
  return 'jpeg';
}

function normalizeSamplePath(filePath) {
  return String(filePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function isAdminSampleImageUrl(url) {
  return /\/api\/v1\/admin\/samples\/image\/?(?:\?|$)/i.test(url || '');
}

function resolveSampleFilePath(sample) {
  if (!sample) return '';
  if (sample.file_path) return sample.file_path;
  const url = sample.image_url || sample.image_path || '';
  if (!url) return '';
  const q = url.indexOf('?');
  if (q < 0) return '';
  const match = url.slice(q + 1).match(/(?:^|&)path=([^&]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

/** 将 sample.file_path 转为公开 /media/ 路径（与识别记录相同） */
function toSampleMediaUrlPath(filePath) {
  const path = normalizeSamplePath(filePath);
  if (!path) return '';
  if (path.startsWith('media/')) {
    return `/${path}`;
  }
  if (path.startsWith('recognitions/') || path.startsWith('dataset/')) {
    return `/media/${path}`;
  }
  return '';
}

/** 与识别记录相同：/media/ 下的图片可直接给 <image> 使用，无需 JWT */
function resolveSampleDirectUrl(sample) {
  if (!sample) return '';

  const filePath = normalizeSamplePath(resolveSampleFilePath(sample) || sample.file_path);
  const mediaPath = toSampleMediaUrlPath(filePath);
  if (mediaPath) {
    return mediaUrl(mediaPath);
  }

  const url = sample.image_url || sample.image_path || '';
  if (!url) return '';
  if (isAdminSampleImageUrl(url)) {
    const derived = toSampleMediaUrlPath(resolveSampleFilePath(sample));
    return derived ? mediaUrl(derived) : '';
  }
  if (/\/media\//i.test(url)) {
    return mediaUrl(url);
  }
  return '';
}

function needsAuthenticatedSampleFetch(sample) {
  const filePath = normalizeSamplePath(resolveSampleFilePath(sample));
  if (!filePath) return false;
  return !resolveSampleDirectUrl(sample);
}

function buildSampleImageUrl(filePath) {
  if (!filePath) return '';
  return `${getBaseUrl()}${appendQuery(API.admin.sampleImage, { path: filePath })}`;
}

function buildSampleImageUrlCandidates(filePath) {
  if (!filePath) return [];
  const candidates = [buildSampleImageUrl(filePath)];
  const rawPath = String(filePath);
  if (rawPath.startsWith('/')) {
    candidates.push(`${getBaseUrl()}${appendQuery(API.admin.sampleImage, { path: rawPath.slice(1) })}`);
  } else {
    candidates.push(`${getBaseUrl()}${appendQuery(API.admin.sampleImage, { path: `/${rawPath}` })}`);
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

function pickLocalPath(res) {
  if (!res) return '';
  return res.tempFilePath || res.apFilePath || res.filePath || '';
}

function verifyLocalImageFile(localPath) {
  return new Promise((resolve, reject) => {
    if (!localPath) {
      reject(new Error('未获取到本地图片路径'));
      return;
    }
    const fs = dd.getFileSystemManager && dd.getFileSystemManager();
    if (!fs || typeof fs.getFileInfo !== 'function') {
      resolve(localPath);
      return;
    }
    fs.getFileInfo({
      filePath: localPath,
      success(res) {
        if (res && res.size > 0) {
          resolve(localPath);
          return;
        }
        reject(new Error('下载的图片文件为空'));
      },
      fail(err) {
        reject(err || new Error('本地图片文件无效'));
      },
    });
  });
}

function writeBase64ToTempFile(base64, filePath) {
  return new Promise((resolve, reject) => {
    const fs = dd.getFileSystemManager && dd.getFileSystemManager();
    if (!fs || !base64) {
      reject(new Error('无法写入临时图片'));
      return;
    }

    const userDataPath = dd.env && dd.env.USER_DATA_PATH;
    if (!userDataPath) {
      reject(new Error('无法获取临时目录'));
      return;
    }

    const ext = guessImageExt(filePath);
    const tempPath = `${userDataPath}/sample_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    fs.writeFile({
      filePath: tempPath,
      data: base64,
      encoding: 'base64',
      success() {
        resolve(tempPath);
      },
      fail(err) {
        reject(err || new Error('写入临时图片失败'));
      },
    });
  });
}

function downloadSampleImage(url) {
  return new Promise((resolve, reject) => {
    if (typeof dd.downloadFile !== 'function') {
      reject(new Error('当前环境不支持 downloadFile'));
      return;
    }

    dd.downloadFile({
      url,
      header: getAuthHeader(),
      success(res) {
        const status = parseInt(res.statusCode, 10) || 0;
        const localPath = pickLocalPath(res);
        if (status >= 200 && status < 300 && localPath) {
          verifyLocalImageFile(localPath).then(resolve).catch(reject);
          return;
        }
        reject(new Error(`图片下载失败 (${status || 'unknown'})`));
      },
      fail(err) {
        reject(err || new Error('图片下载失败'));
      },
    });
  });
}

function requestSampleImageBase64(url) {
  return new Promise((resolve, reject) => {
    dd.httpRequest({
      url,
      method: 'GET',
      headers: getAuthHeader(),
      dataType: 'base64',
      timeout: 30000,
      success(res) {
        const status = res.status || res.statusCode || 0;
        if (status >= 200 && status < 300 && res.data) {
          resolve(res.data);
          return;
        }
        reject(new Error(`图片请求失败 (${status})`));
      },
      fail(err) {
        reject(err || new Error('图片请求失败'));
      },
    });
  });
}

function formatSampleImageError(err) {
  const msg = (err && err.message) || String(err || '');
  if (/http|https|域名|domain|white\s*list|安全域名/i.test(msg)) {
    return new Error(
      '图片请求被拦截。模拟器请在 IDE「详情-域名信息」勾选忽略 HTTP 域名校验，或改用 HTTPS 后端'
    );
  }
  return err instanceof Error ? err : new Error(msg || '图片加载失败');
}

function fetchSampleImageSrc(filePath, attempt) {
  if (!filePath) return Promise.resolve('');
  if (srcCache[filePath]) return Promise.resolve(srcCache[filePath]);
  if (attempt == null && failedCache[filePath]) {
    return Promise.reject(failedCache[filePath]);
  }

  const urls = buildSampleImageUrlCandidates(filePath);
  let lastError = null;

  const tryNext = (index) => {
    if (index >= urls.length) {
      return Promise.reject(lastError || new Error('未获取到本地图片路径'));
    }
    const url = urls[index];
    return requestSampleImageBase64(url)
      .then((base64) => writeBase64ToTempFile(base64, filePath))
      .then((localPath) => verifyLocalImageFile(localPath))
      .catch((err) => {
        lastError = err;
        return downloadSampleImage(url);
      })
      .catch((err) => {
        lastError = err;
        return tryNext(index + 1);
      });
  };

  return tryNext(0)
    .then((localPath) => {
      if (!localPath) {
        throw new Error('未获取到本地图片路径');
      }
      srcCache[filePath] = localPath;
      delete failedCache[filePath];
      return localPath;
    })
    .catch((err) => {
      const formatted = formatSampleImageError(err);
      if ((attempt || 0) >= MAX_PREVIEW_RETRIES) {
        failedCache[filePath] = formatted;
      }
      throw formatted;
    });
}

function loadSamplePreview(sample, attempt) {
  const directUrl = resolveSampleDirectUrl(sample);
  if (directUrl) return Promise.resolve(directUrl);

  const filePath = resolveSampleFilePath(sample);
  if (!filePath) return Promise.resolve('');
  return fetchSampleImageSrc(filePath, attempt);
}

function clearSampleImageCache(filePath) {
  if (filePath) {
    delete srcCache[filePath];
    delete failedCache[filePath];
    return;
  }
  Object.keys(srcCache).forEach((key) => {
    delete srcCache[key];
  });
  Object.keys(failedCache).forEach((key) => {
    delete failedCache[key];
  });
}

module.exports = {
  resolveSampleFilePath,
  resolveSampleDirectUrl,
  needsAuthenticatedSampleFetch,
  buildSampleImageUrl,
  fetchSampleImageSrc,
  loadSamplePreview,
  clearSampleImageCache,
};
