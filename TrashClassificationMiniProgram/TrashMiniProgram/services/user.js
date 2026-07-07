const API = require('../config/api');
const { request, uploadFile } = require('../utils/request');
const { unwrapData, unwrapList } = require('../utils/response');

function fetchCategories(query) {
  return request({
    url: API.user.categories,
    method: 'GET',
    query,
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function searchCategories(q) {
  return request({
    url: API.user.categoriesSearch,
    method: 'GET',
    query: { q },
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function fetchRecords(page = 1, pageSize = 20) {
  return request({
    url: API.user.records,
    method: 'GET',
    needAuth: true,
    query: { page, page_size: pageSize },
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function fetchRecordDetail(id) {
  return request({
    url: API.user.recordDetail(id),
    method: 'GET',
    needAuth: true,
  }).then((res) => {
    const data = unwrapData(res.data);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message });
    }
    return data;
  });
}

function ensureRecordMutation(res) {
  const data = unwrapData(res.data);
  if (data && data.__error) {
    return Promise.reject({ type: 'business', message: data.message, data: data.raw });
  }
  return data != null ? data : res.data;
}

function correctRecord(id, categoryId) {
  return request({
    url: API.user.recordCorrect(id),
    method: 'POST',
    needAuth: true,
    data: { category_id: categoryId },
  }).then((res) => {
    const data = unwrapData(res.data);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message, data: data.raw });
    }
    return data;
  });
}

function deleteRecord(id) {
  return request({
    url: API.user.recordDetail(id),
    method: 'DELETE',
    needAuth: true,
  }).then(ensureRecordMutation);
}

/** @param {{ ids?: number[], all?: boolean }} payload */
function bulkDeleteRecords(payload) {
  return request({
    url: API.user.recordsBulkDelete,
    method: 'POST',
    needAuth: true,
    data: payload,
  }).then(ensureRecordMutation);
}

function recognizeImage(filePath, source) {
  return uploadFile({
    url: API.user.recognize,
    filePath,
    fileName: 'image',
    formData: { source: source || 'upload' },
    withAuthIfPresent: true,
  }).then((res) => {
    const data = unwrapData(res.data);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message, data: data.raw });
    }
    return data;
  });
}

module.exports = {
  fetchCategories,
  searchCategories,
  fetchRecords,
  fetchRecordDetail,
  correctRecord,
  deleteRecord,
  bulkDeleteRecords,
  recognizeImage,
};
