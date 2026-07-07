const API = require('../config/api');
const { request } = require('../utils/request');
const { unwrapData } = require('../utils/response');

/** Ollama 分析可能需 30s～180s */
const AI_REQUEST_TIMEOUT = 190000;

function ensureOk(res) {
  const data = unwrapData(res.data);
  if (data && data.__error) {
    const err = {
      type: 'business',
      message: data.message,
      data: data.raw,
      status: data.raw && data.raw.status,
    };
    if (data.raw && (data.raw.code === 503 || data.message)) {
      err.isOllama = /ollama|AI|503|未启动|超时/i.test(String(data.message));
    }
    return Promise.reject(err);
  }
  return data != null ? data : res.data;
}

function rejectHttp(res) {
  const payload = res.data;
  const message = (payload && payload.message) || `请求失败 (${res.status})`;
  const err = { type: 'http', status: res.status, data: payload, message };
  if (res.status === 503) {
    err.isOllama = true;
  }
  return Promise.reject(err);
}

function aiRequest(options) {
  return request({ ...options, timeout: AI_REQUEST_TIMEOUT }).then(ensureOk).catch((err) => {
    if (err && err.type === 'http' && err.status === 503) {
      err.isOllama = true;
      if (!err.message || err.message === `请求失败 (503)`) {
        err.message = '本地 AI 服务未启动或不可用，请先运行 ollama serve';
      }
    }
    throw err;
  });
}

function fetchAiStatus() {
  return request({
    url: API.admin.aiStatus,
    method: 'GET',
    needAuth: true,
  })
    .then((res) => {
      if (res.status >= 200 && res.status < 300) return ensureOk(res);
      return rejectHttp(res);
    });
}

function fetchAnalysisModels() {
  return request({
    url: API.admin.aiAnalysisModels,
    method: 'GET',
    needAuth: true,
  }).then(ensureOk);
}

function switchAnalysisModel(modelId) {
  return request({
    url: API.admin.aiAnalysisModelsSwitch,
    method: 'POST',
    needAuth: true,
    data: { model_id: modelId },
  }).then(ensureOk);
}

function postStatsAiInsights(body) {
  return aiRequest({
    url: API.stats.aiInsights,
    method: 'POST',
    needAuth: true,
    data: body || {},
  });
}

function postModelAiInsights(body) {
  return aiRequest({
    url: API.admin.aiModelInsights,
    method: 'POST',
    needAuth: true,
    data: body,
  });
}

module.exports = {
  AI_REQUEST_TIMEOUT,
  fetchAiStatus,
  fetchAnalysisModels,
  switchAnalysisModel,
  postStatsAiInsights,
  postModelAiInsights,
};
