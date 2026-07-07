const API = require('../config/api');
const { request } = require('../utils/request');
const { unwrapData, unwrapList } = require('../utils/response');

function ensureOk(res) {
  const data = unwrapData(res.data);
  if (data && data.__error) {
    return Promise.reject({ type: 'business', message: data.message, data: data.raw });
  }
  return data;
}

function fetchAdminCategories(query) {
  return request({
    url: API.admin.categories,
    method: 'GET',
    needAuth: true,
    query,
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function createCategory(body) {
  return request({
    url: API.admin.categories,
    method: 'POST',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function updateCategory(id, body) {
  return request({
    url: API.admin.categoryDetail(id),
    method: 'PATCH',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function deleteCategory(id) {
  return request({
    url: API.admin.categoryDetail(id),
    method: 'DELETE',
    needAuth: true,
  }).then(ensureOk);
}

function fetchMajorClasses() {
  return request({
    url: API.admin.majorClasses,
    method: 'GET',
    needAuth: true,
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function createMajorClass(body) {
  return request({
    url: API.admin.majorClasses,
    method: 'POST',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function updateMajorClass(id, body) {
  return request({
    url: API.admin.majorClassDetail(id),
    method: 'PATCH',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function fetchSamples(page = 1, pageSize = 20, filters = {}) {
  const query = { page, page_size: pageSize };
  if (filters.split) query.split = filters.split;
  if (filters.source) query.source = filters.source;
  if (filters.backflow) query.backflow = '1';
  if (filters.category_id) query.category_id = filters.category_id;

  return request({
    url: API.admin.samples,
    method: 'GET',
    needAuth: true,
    query,
  }).then((res) => {
    const parsed = unwrapList(res.data);
    if (parsed.error) {
      return Promise.reject({ type: 'business', message: parsed.error });
    }
    return parsed;
  });
}

function importSamples(body) {
  return request({
    url: API.admin.samplesImport,
    method: 'POST',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function fetchSampleStats() {
  return request({
    url: API.admin.samplesStats,
    method: 'GET',
    needAuth: true,
  }).then(ensureOk);
}

function fetchSampleDetail(id) {
  return request({
    url: API.admin.sampleDetail(id),
    method: 'GET',
    needAuth: true,
  }).then(ensureOk);
}

function updateSample(id, body) {
  return request({
    url: API.admin.sampleDetail(id),
    method: 'PATCH',
    needAuth: true,
    data: body,
  }).then(ensureOk);
}

function deleteSample(id) {
  return request({
    url: API.admin.sampleDetail(id),
    method: 'DELETE',
    needAuth: true,
  }).then(ensureOk);
}

function bulkDeleteSamples(ids) {
  return request({
    url: API.admin.samplesBulkDelete,
    method: 'POST',
    needAuth: true,
    data: { ids },
  }).then(ensureOk);
}

function exportSamples(query) {
  dd.showLoading({ content: '打包导出中…' });
  return request({
    url: API.admin.samplesExport,
    method: 'GET',
    needAuth: true,
    query: query || {},
    timeout: 120000,
  })
    .then(ensureOk)
    .finally(() => {
      dd.hideLoading();
    });
}

function fetchModels(page = 1, pageSize = 20) {
  return request({
    url: API.admin.models,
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

function fetchModelDetail(id) {
  return request({
    url: API.admin.modelDetail(id),
    method: 'GET',
    needAuth: true,
  }).then(ensureOk);
}

function activateModel(id) {
  return request({
    url: API.admin.modelActivate(id),
    method: 'POST',
    needAuth: true,
    data: {},
  }).then(ensureOk);
}

function fetchModelEvaluation(id) {
  return request({
    url: API.admin.modelEvaluation(id),
    method: 'GET',
    needAuth: true,
  }).then(ensureOk);
}

module.exports = {
  fetchAdminCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  fetchMajorClasses,
  createMajorClass,
  updateMajorClass,
  fetchSamples,
  importSamples,
  fetchSampleStats,
  fetchSampleDetail,
  updateSample,
  deleteSample,
  bulkDeleteSamples,
  exportSamples,
  fetchModels,
  fetchModelDetail,
  activateModel,
  fetchModelEvaluation,
};
