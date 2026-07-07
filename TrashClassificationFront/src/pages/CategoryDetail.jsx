import React, { useState, useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import apiService from '../services/api';
import { getWasteType, getMajorClassMeta, getWasteTip } from '../constants/wasteTypes';

function CategoryDetail() {
  const { id } = useParams();
  const location = useLocation();
  const [category, setCategory] = useState(location.state?.category || null);
  const [similar, setSimilar] = useState([]);
  const [loading, setLoading] = useState(!location.state?.category);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!category) {
      loadCategory();
    }
  }, [id]);

  useEffect(() => {
    if (!category?.major_class?.id) return;
    apiService
      .getCategories({ majorClassId: category.major_class.id })
      .then((data) => {
        const list = (data.data || [])
          .filter((item) => String(item.id) !== String(category.id))
          .slice(0, 3);
        setSimilar(list);
      })
      .catch(() => setSimilar([]));
  }, [category]);

  const loadCategory = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getCategoryById(id);
      setCategory(data.data);
    } catch (err) {
      setError(err.message || '加载分类详情失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="loading category-detail-loading">
        <div className="spinner"></div>
      </div>
    );
  }

  if (error || !category) {
    return (
      <div className="category-detail-page">
        <Link to="/search" className="category-back-link">← 返回查询</Link>
        <div className="alert alert-error">{error || '分类不存在'}</div>
      </div>
    );
  }

  const majorName = category.major_class?.name || '其他垃圾';
  const typeStyle = getWasteType(majorName);
  const majorMeta = getMajorClassMeta(majorName);
  const wasteTip = getWasteTip(majorName);
  const majorClassId = category.major_class?.id;
  const description = category.description?.trim();
  const searchMajorUrl = `/search${majorClassId ? `?major=${majorClassId}` : ''}`;

  return (
    <div className="category-detail-page">
      <nav className="category-breadcrumb" aria-label="面包屑">
        <Link to="/search">分类查询</Link>
        <span className="category-breadcrumb-sep">/</span>
        <Link to={searchMajorUrl}>{majorName}</Link>
        <span className="category-breadcrumb-sep">/</span>
        <span className="category-breadcrumb-current">{category.name}</span>
      </nav>

      <article
        className="category-detail-card home-card"
        style={{
          '--card-accent': typeStyle.color,
          '--card-bg': typeStyle.bgTint,
        }}
      >
        <header
          className="category-detail-hero"
          style={{ borderLeftColor: typeStyle.color }}
        >
          <div
            className="category-detail-hero-icon"
            style={{ backgroundColor: typeStyle.bgTint }}
          >
            <img src={typeStyle.svg} alt="" />
          </div>
          <h1 className="category-detail-name">{category.name}</h1>
          <span
            className="waste-tag"
            style={{
              color: typeStyle.color,
              backgroundColor: typeStyle.bgTint,
              borderColor: `${typeStyle.color}40`,
            }}
          >
            {majorName}
          </span>
        </header>

        <div className="category-detail-body">
          <div className="category-detail-main">
            <section className="category-detail-block">
              <h2 className="category-detail-block-title">说明</h2>
              <p className={`category-detail-desc ${description ? '' : 'category-detail-desc--empty'}`}>
                {description || '暂无详细说明，可参考右侧分类指引。'}
              </p>
            </section>

            {category.disposal_tip && (
              <section
                className="category-detail-tip-block"
                style={{
                  backgroundColor: typeStyle.bgTint,
                  borderLeftColor: typeStyle.color,
                }}
              >
                <h2 className="category-detail-tip-title">投放提示</h2>
                <p className="category-detail-tip-text">{category.disposal_tip}</p>
              </section>
            )}

            {majorMeta.precautions?.length > 0 && (
              <section className="category-detail-block">
                <h2 className="category-detail-block-title">注意事项</h2>
                <ul className="category-detail-list">
                  {majorMeta.precautions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {majorMeta.steps?.length > 0 && (
              <section className="category-detail-block">
                <h2 className="category-detail-block-title">投放步骤</h2>
                <p className="category-detail-steps">
                  {majorMeta.steps.map((step, index) => (
                    <span key={step}>
                      {index > 0 && <span className="category-step-arrow"> → </span>}
                      {index + 1}. {step}
                    </span>
                  ))}
                </p>
              </section>
            )}

            {majorMeta.misconceptions?.length > 0 && (
              <section className="category-detail-block">
                <h2 className="category-detail-block-title">常见误区</h2>
                <ul className="category-detail-misconceptions">
                  {majorMeta.misconceptions.map((item) => (
                    <li
                      key={item.text}
                      className={item.ok ? 'is-correct' : 'is-wrong'}
                    >
                      <span className="category-misconception-mark" aria-hidden="true">
                        {item.ok ? '✓' : '✗'}
                      </span>
                      {item.text}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="category-detail-block">
              <h2 className="category-detail-block-title">常见示例</h2>
              <div className="category-example-tags">
                {majorMeta.examples.map((example) => (
                  <span
                    key={example}
                    className="category-example-tag"
                    style={{
                      color: typeStyle.color,
                      backgroundColor: typeStyle.bgTint,
                      borderColor: `${typeStyle.color}30`,
                    }}
                  >
                    {example}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <aside
            className="category-detail-aside"
            style={{ backgroundColor: typeStyle.bgTint }}
          >
            <div className="category-aside-head">
              <img src={typeStyle.svg} alt="" className="category-aside-icon" />
              <h3 className="category-aside-title">{majorName}</h3>
            </div>
            <p className="category-aside-summary">{majorMeta.summary}</p>
            <blockquote
              className="category-aside-mnemonic"
              style={{ borderLeftColor: typeStyle.color }}
            >
              {wasteTip.text}
            </blockquote>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="category-similar">
            <h3 className="category-similar-title">同类垃圾</h3>
            <div className="category-similar-grid">
              {similar.map((item) => (
                <Link
                  key={item.id}
                  to={`/category/${item.id}`}
                  state={{ category: item }}
                  className="category-similar-card"
                  style={{ borderTopColor: typeStyle.color }}
                >
                  <span className="category-similar-card-name">{item.name}</span>
                  <span className="category-similar-card-meta">{majorName}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="category-detail-actions">
          <Link to="/" className="category-recognize-link">
            不确定？上传图片识别
          </Link>
          <div className="category-detail-action-btns">
            <Link to={searchMajorUrl} className="btn btn-primary btn-sm">
              查看更多同类
            </Link>
            <Link to="/search" className="btn btn-outline btn-sm">
              返回列表
            </Link>
          </div>
        </footer>
      </article>
    </div>
  );
}

export default CategoryDetail;
