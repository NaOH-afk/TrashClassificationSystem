import { blobToUint8Array, createZipBlob } from './zipBundle';
import { resolveSampleImageUrl } from './sampleImage';

function sanitizeFilename(name) {
  return String(name || 'unknown').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
}

function getImageExtension(filePath, blob) {
  const fromPath = filePath?.match(/\.(jpe?g|png|webp|gif)$/i)?.[1];
  if (fromPath) {
    const ext = fromPath.toLowerCase();
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  if (blob.type === 'image/png') return 'png';
  if (blob.type === 'image/webp') return 'webp';
  if (blob.type === 'image/gif') return 'gif';
  return 'jpg';
}

/**
 * 打包为训练用 ZIP：images/ + labels.json
 * labels.json 内 items[].image 为 ZIP 内相对路径
 */
export async function exportSamplesAsZip(samples, { fetchImageBlob, onProgress, filters } = {}) {
  const zipEntries = [];
  const items = [];
  let failed = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    onProgress?.({ current: index + 1, total: samples.length, sample });

    const imageUrl = resolveSampleImageUrl(sample.image_url);
    if (!imageUrl || !fetchImageBlob) {
      failed += 1;
      continue;
    }

    try {
      const blob = await fetchImageBlob(imageUrl);
      const ext = getImageExtension(sample.file_path, blob);
      const code = sanitizeFilename(sample.category?.code || 'unknown');
      const imageName = `${String(sample.id).padStart(5, '0')}_${code}.${ext}`;
      const zipPath = `images/${imageName}`;
      const data = await blobToUint8Array(blob);
      zipEntries.push({ name: zipPath, data });

      items.push({
        image: zipPath,
        sample_id: sample.id,
        category_id: sample.category?.id ?? sample.category_id,
        category_name: sample.category?.name ?? null,
        category_code: sample.category?.code ?? null,
        major_class: sample.category?.major_class?.name ?? null,
        split: sample.split,
        source: sample.source || '',
        file_path: sample.file_path,
      });
    } catch {
      failed += 1;
    }
  }

  if (!items.length) {
    throw new Error('没有成功下载的图片，无法生成训练包');
  }

  const labels = {
    format: 'trash-classification-sample-export-v1',
    exported_at: new Date().toISOString(),
    filters: filters || {},
    total_samples: samples.length,
    exported_images: items.length,
    failed_images: failed,
    items,
  };

  zipEntries.push({
    name: 'labels.json',
    data: JSON.stringify(labels, null, 2),
  });

  zipEntries.push({
    name: 'README.txt',
    data: [
      '垃圾分类样本训练包',
      '',
      '目录说明：',
      '- images/   样本图片',
      '- labels.json   图片与类别标签（items[].image 为包内相对路径）',
      '',
      '二次训练建议：读取 labels.json，以 category_id 或 category_code 作为标签训练。',
      `导出时间：${labels.exported_at}`,
      `成功：${items.length} 张，失败：${failed} 张`,
    ].join('\n'),
  });

  const blob = createZipBlob(zipEntries);
  return { blob, exported: items.length, failed, labels };
}

export function buildSampleZipFilename({ source, split } = {}) {
  const date = new Date().toISOString().slice(0, 10);
  const parts = ['samples_dataset'];
  if (source === 'recognition_correction') parts.push('correction');
  if (split) parts.push(split);
  parts.push(date);
  return `${parts.join('_')}.zip`;
}

export function downloadBlobFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
