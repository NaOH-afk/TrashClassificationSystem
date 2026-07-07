import { API_BASE_URL } from '../config/env.js';

function toSameOriginPath(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/** 将后端返回的 image_url 转为可请求的完整地址 */
export function resolveSampleImageUrl(imageUrl) {
  if (!imageUrl) return null;

  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    if (!API_BASE_URL) {
      return toSameOriginPath(imageUrl);
    }
    return imageUrl;
  }

  if (imageUrl.startsWith('/')) {
    return API_BASE_URL ? `${API_BASE_URL}${imageUrl}` : imageUrl;
  }

  return API_BASE_URL ? `${API_BASE_URL}/${imageUrl}` : `/${imageUrl}`;
}

/** 样本库图片逻辑路径前缀（相对 MEDIA_ROOT，磁盘在 media/dataset、media/recognitions） */
const SAMPLE_IMAGE_PATH_PREFIXES = [
  'dataset/',
  'recognitions/',
  'media/dataset/',
  'media/recognitions/',
];

export function isManagedSampleImagePath(filePath) {
  if (!filePath) return false;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return SAMPLE_IMAGE_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/** 样本图片均走 admin 图片接口（需 JWT） */
export function needsAuthForSampleImage(sample) {
  if (!sample) return false;
  const url = sample.image_url || '';
  if (url.includes('/admin/samples/image/')) return true;
  if (url.includes('/media/')) return false;
  return isManagedSampleImagePath(sample.file_path);
}

/** 由 file_path 构造 admin 图片接口地址（image_url 缺失时的兜底） */
export function buildAdminSampleImageUrl(filePath) {
  if (!filePath) return null;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const path = `/api/v1/admin/samples/image/?path=${encodeURIComponent(normalized)}`;
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}
