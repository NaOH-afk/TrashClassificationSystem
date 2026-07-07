/** 从识别记录中取展示用细分类（优先 effective，兼容识别接口扁平字段） */
export function getEffectiveCategory(record) {
  if (!record) return null;
  return record.effective_category || record.predicted_category || null;
}

/** 从识别记录中取展示用大类 */
export function getEffectiveMajorClass(record) {
  if (!record) return null;
  return (
    record.effective_major_class ||
    record.major_class ||
    getEffectiveCategory(record)?.major_class ||
    null
  );
}

export function getEffectiveCategoryName(record) {
  const cat = getEffectiveCategory(record);
  return cat?.name || record?.fine_class || '未知';
}

export function getEffectiveMajorClassName(record) {
  const mc = getEffectiveMajorClass(record);
  return mc?.name || '未知';
}

export function getDisposalTipFromRecord(record) {
  const cat = getEffectiveCategory(record);
  if (cat?.disposal_tip) return cat.disposal_tip;
  const name = getEffectiveCategoryName(record);
  const major = getEffectiveMajorClassName(record);
  if (name !== '未知' && major !== '未知') {
    return `请将「${name}」投放至「${major}」垃圾桶。`;
  }
  return null;
}

/** 将详情/修正接口返回的记录合并为识别结果页可用的展示结构 */
export function mapRecordToDisplayResult(record) {
  if (!record) return null;
  const effCat = getEffectiveCategory(record);
  const effMajor = getEffectiveMajorClass(record);
  return {
    ...record,
    record_id: record.id ?? record.record_id,
    fine_class: effCat?.name || record.fine_class,
    fine_class_code: effCat?.code || record.fine_class_code,
    major_class: effMajor?.name || record.major_class,
    major_class_code: effMajor?.code || record.major_class_code,
    predicted_category: record.predicted_category,
  };
}
