const API = require('../config/api');
const { request } = require('../utils/request');
const { unwrapData } = require('../utils/response');

function fetchStat(url, query) {
  return request({
    url,
    method: 'GET',
    needAuth: true,
    query,
  }).then((res) => {
    const data = unwrapData(res.data);
    if (data && data.__error) {
      return Promise.reject({ type: 'business', message: data.message, data: data.raw });
    }
    return data != null ? data : res.data;
  });
}

function fetchClassDistribution(query) {
  return fetchStat(API.stats.classDistribution, query);
}

function fetchRecognitionTrend(granularity) {
  return fetchStat(API.stats.recognitionTrend, { granularity: granularity || 'day' });
}

function fetchModelAccuracy(query) {
  return fetchStat(API.stats.modelAccuracy, query);
}

function fetchConfusionMatrix(query) {
  return fetchStat(API.stats.confusionMatrix, query);
}

function fetchTopClasses(n) {
  return fetchStat(API.stats.topClasses, { n: n || 5 });
}

module.exports = {
  fetchClassDistribution,
  fetchRecognitionTrend,
  fetchModelAccuracy,
  fetchConfusionMatrix,
  fetchTopClasses,
};
