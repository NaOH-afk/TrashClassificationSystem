/**
 * 将 LLM 输出中的 model_a / model_b 占位符替换为真实模型名
 */
export function buildModelAliasMap(modelA, modelB) {
  const nameA = modelA?.name || '模型 A';
  const nameB = modelB?.name || '模型 B';
  return {
    model_a: nameA,
    model_b: nameB,
    'model a': nameA,
    'model b': nameB,
    Model_A: nameA,
    Model_B: nameB,
    模型A: nameA,
    模型B: nameB,
    '模型 A': nameA,
    '模型 B': nameB,
    模型a: nameA,
    模型b: nameB,
    '模型 a': nameA,
    '模型 b': nameB,
  };
}

export function localizeAiText(text, aliasMap) {
  if (text == null) return text;
  if (typeof text !== 'string') return text;
  let result = text;
  const entries = Object.entries(aliasMap || {}).sort((a, b) => b[0].length - a[0].length);
  entries.forEach(([key, name]) => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(escaped, 'gi'), name);
  });
  return result;
}

/** 将 LLM 可能返回的字符串/单对象统一为数组，避免 .map 崩溃 */
export function normalizeAiList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (typeof value === 'object') return [value];
  return [String(value)];
}

export function localizeAiList(items, aliasMap) {
  const list = normalizeAiList(items);
  if (!list.length) return list;
  return list.map((item) => {
    if (typeof item === 'string') return localizeAiText(item, aliasMap);
    if (item && typeof item === 'object') {
      const next = { ...item };
      if (next.detail) next.detail = localizeAiText(next.detail, aliasMap);
      if (next.reason) next.reason = localizeAiText(next.reason, aliasMap);
      if (next.title) next.title = localizeAiText(next.title, aliasMap);
      return next;
    }
    return item;
  });
}

/** 模型对比列表项：字符串或 { category, reason } 等对象 → 可渲染文本 */
export function formatCompareListItem(item, aliasMap) {
  if (item == null) return '';
  if (typeof item === 'string') return localizeAiText(item, aliasMap);
  if (typeof item === 'object') {
    const category = item.category || item.scenario || '';
    const reason = item.reason || item.detail || item.title || '';
    const localizedReason = reason ? localizeAiText(reason, aliasMap) : '';
    if (category && localizedReason) return `${category}：${localizedReason}`;
    if (localizedReason) return localizedReason;
    if (category) return category;
    return '';
  }
  return String(item);
}

export function formatCompareList(items, aliasMap) {
  return normalizeAiList(items)
    .map((item) => formatCompareListItem(item, aliasMap))
    .filter(Boolean);
}
