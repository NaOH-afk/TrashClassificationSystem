export const AI_OFFLINE_MESSAGE = '本地 AI 服务未启动';

export function formatAiError(error) {
  if (!error) return '分析失败';
  if (error.status === 503 || error.code === 503) {
    return AI_OFFLINE_MESSAGE;
  }
  const msg = error.message || '';
  if (/ollama|连接|超时|503/i.test(msg)) {
    return AI_OFFLINE_MESSAGE;
  }
  return msg || '分析失败';
}

export function isAiOfflineError(error) {
  return formatAiError(error) === AI_OFFLINE_MESSAGE;
}
