import React, { useEffect, useState } from 'react';
import apiService from '../../services/api';
import { buildAdminSampleImageUrl, needsAuthForSampleImage, resolveSampleImageUrl } from '../../utils/sampleImage';

function SampleImage({
  sample,
  imageUrl,
  alt = '样本图片',
  className = '',
  size = 'thumb',
  onClick,
}) {
  const [src, setSrc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const resolvedUrl =
    resolveSampleImageUrl(imageUrl || sample?.image_url) ||
    buildAdminSampleImageUrl(sample?.file_path);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setFailed(false);
      setSrc(null);

      if (!resolvedUrl) {
        setFailed(true);
        setLoading(false);
        return;
      }

      try {
        if (needsAuthForSampleImage(sample || { image_url: resolvedUrl })) {
          objectUrl = await apiService.fetchSampleImageObjectUrl(resolvedUrl);
          if (!cancelled) setSrc(objectUrl);
        } else if (!cancelled) {
          setSrc(resolvedUrl);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resolvedUrl, sample?.file_path, sample?.image_url]);

  const rootClass = `sample-image sample-image--${size}${className ? ` ${className}` : ''}`;

  if (loading) {
    return (
      <div className={`${rootClass} sample-image--loading`} aria-hidden="true">
        <div className="spinner sample-image-spinner" />
      </div>
    );
  }

  if (failed || !src) {
    return (
      <div className={`${rootClass} sample-image--empty`} title="图片不可用">
        <span>无图</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={rootClass}
      onClick={onClick}
      onError={() => {
        setSrc(null);
        setFailed(true);
      }}
    />
  );
}

export default SampleImage;
