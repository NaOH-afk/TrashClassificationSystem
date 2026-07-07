import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import apiService from '../services/api';
import { getWasteType } from '../constants/wasteTypes';

const MAJOR_CLASS_TABS = [
  { id: null, name: '全部', short: '全部' },
  { id: 1, name: '可回收垃圾', short: '可回收' },
  { id: 2, name: '厨余垃圾', short: '厨余' },
  { id: 3, name: '有害垃圾', short: '有害' },
  { id: 4, name: '其他垃圾', short: '其他' },
];

const POPULAR_SEARCHES = ['塑料瓶', '废电池', '果皮', '纸箱', '灯泡', '烟头'];

const PAGE_SIZE = 9;

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path d="M20 20l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const majorFromUrl = searchParams.get('major');
  const initialTab = majorFromUrl ? Number(majorFromUrl) : null;

  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [sortBy, setSortBy] = useState('name');
  const [viewMode, setViewMode] = useState('grid');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const m = searchParams.get('major');
    if (m) {
      setActiveTab(Number(m));
    }
  }, [searchParams]);

  useEffect(() => {
    if (!searched) {
      loadCategories(activeTab);
    }
  }, [activeTab, searched]);

  useEffect(() => {
    setPage(1);
  }, [query, activeTab, sortBy, viewMode, searched]);

  const loadCategories = async (majorClassId) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getCategories({
        majorClassId: majorClassId || undefined,
      });
      setCategories(data.data || []);
    } catch (err) {
      setError(err.message || '加载分类列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchSearchResults = async (searchQuery, tabId) => {
    const data = await apiService.searchCategories(searchQuery);
    const list = data.data || [];
    return tabId ? list.filter((cat) => cat.major_class?.id === tabId) : list;
  };

  const handleSearch = async (e, overrideQuery) => {
    if (e) e.preventDefault();
    const keyword = (overrideQuery ?? query).trim();
    if (overrideQuery !== undefined) {
      setQuery(overrideQuery);
    }

    if (!keyword) {
      setSearched(false);
      loadCategories(activeTab);
      return;
    }

    setLoading(true);
    setSearched(true);
    setError('');
    try {
      const filtered = await fetchSearchResults(keyword, activeTab);
      setCategories(filtered);
    } catch (err) {
      setError(err.message || '搜索失败');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (tabId) {
      setSearchParams({ major: String(tabId) });
    } else {
      setSearchParams({});
    }
    if (searched && query.trim()) {
      setLoading(true);
      fetchSearchResults(query, tabId)
        .then(setCategories)
        .catch((err) => setError(err.message || '搜索失败'))
        .finally(() => setLoading(false));
    } else if (!searched) {
      loadCategories(tabId);
    }
  };

  const handleReset = () => {
    setQuery('');
    setSearched(false);
    setActiveTab(null);
    setSearchParams({});
    loadCategories(null);
  };

  const sortedCategories = useMemo(() => {
    const list = [...categories];
    if (sortBy === 'category') {
      list.sort((a, b) => {
        const ma = a.major_class?.name || '';
        const mb = b.major_class?.name || '';
        if (ma !== mb) return ma.localeCompare(mb, 'zh-CN');
        return (a.name || '').localeCompare(b.name || '', 'zh-CN');
      });
    } else {
      list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh-CN'));
    }
    return list;
  }, [categories, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sortedCategories.length / PAGE_SIZE));
  const pagedCategories = sortedCategories.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const useWideGrid = sortedCategories.length > 0 && sortedCategories.length <= 6;
  const showPopular = !searched && !query.trim() && !loading;

  const getTabStyle = (tab) => {
    if (activeTab !== tab.id) return {};
    if (!tab.id) {
      return {
        background: 'var(--primary)',
        borderColor: 'var(--primary)',
        color: '#fff',
      };
    }
    const type = getWasteType(tab.name);
    return {
      background: type.color,
      borderColor: type.color,
      color: '#fff',
    };
  };

  return (
    <div className="search-page">
      <section className="search-query-panel home-card">
        <div className="search-query-head">
          <h1 className="search-page-title">
            {/* <span className="search-page-title-icon" aria-hidden="true">🔎</span> */}
            垃圾分类查询
          </h1>
        </div>

        <form onSubmit={handleSearch} className="search-form">
          <div className="search-input-wrap">
            <span className="search-input-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入垃圾名称，如：塑料瓶、废电池、果皮..."
            />
            <button type="submit" className="search-submit-btn" disabled={loading}>
              {loading ? '搜索中...' : '搜索'}
            </button>
          </div>
        </form>

        {showPopular && (
          <div className="search-popular">
            <span className="search-popular-label">热门搜索</span>
            <div className="search-popular-tags">
              {POPULAR_SEARCHES.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="search-popular-tag"
                  onClick={() => handleSearch(null, tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="search-filter-row">
          <div className="class-tabs class-tabs--compact">
            {MAJOR_CLASS_TABS.map((tab) => (
              <button
                key={tab.id ?? 'all'}
                type="button"
                className={`class-tab ${activeTab === tab.id ? 'active' : ''}`}
                style={getTabStyle(tab)}
                onClick={() => handleTabChange(tab.id)}
              >
                {tab.short}
              </button>
            ))}
          </div>

          <div className="search-toolbar">
            {!loading && sortedCategories.length > 0 && (
              <span className="search-result-count">共 {sortedCategories.length} 条结果</span>
            )}
            <select
              className="search-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="排序方式"
            >
              <option value="name">按名称</option>
              <option value="category">按分类</option>
            </select>
            <div className="search-view-toggle" role="group" aria-label="视图切换">
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
              >
                网格
              </button>
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
              >
                列表
              </button>
            </div>
            {(searched || activeTab) && (
              <button type="button" onClick={handleReset} className="search-reset-btn">
                重置
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading search-loading">
          <div className="spinner"></div>
        </div>
      ) : sortedCategories.length > 0 ? (
        <>
          <div
            className={`search-results ${viewMode === 'list' ? 'search-results--list' : 'search-results--grid'} ${useWideGrid ? 'search-results--wide' : ''}`}
          >
            {pagedCategories.map((category) => {
              const majorName = category.major_class?.name || '其他垃圾';
              const typeStyle = getWasteType(majorName);
              return (
                <Link
                  key={category.id}
                  to={`/category/${category.id}`}
                  state={{ category }}
                  className="search-result-card"
                  style={{
                    '--card-accent': typeStyle.color,
                    '--card-bg': typeStyle.bgTint,
                  }}
                >
                  <div className="search-result-accent" aria-hidden="true" />
                  <div className="search-result-body">
                    <div className="search-result-header">
                      <img
                        src={typeStyle.svg}
                        alt=""
                        className="search-result-type-icon"
                      />
                      <div className="search-result-title-wrap">
                        <span className="search-result-name">{category.name}</span>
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
                      </div>
                    </div>

                    <p className={`search-result-desc ${category.description?.trim() ? '' : 'search-result-desc--empty'}`}>
                      {category.description?.trim() || '暂无详细描述'}
                    </p>

                    {category.disposal_tip && (
                      <p className="search-result-tip">{category.disposal_tip}</p>
                    )}
                  </div>

                  <div className="search-result-footer">
                    <span className="search-result-more">查看详情</span>
                    <span className="search-result-arrow" aria-hidden="true">→</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="pagination search-pagination">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                上一页
              </button>
              <span className="pagination-info">
                第 {page} / {totalPages} 页
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="search-empty home-card">
          <div className="search-empty-icon" aria-hidden="true"><img src="../img/搜索.png" alt="" /></div>
          <p className="search-empty-title">
            {searched && query.trim()
              ? `未找到「${query.trim()}」相关分类`
              : '暂无分类数据'}
          </p>
          <p className="search-empty-hint">
            {searched
              ? '试试其他关键词，或切换上方分类筛选'
              : '在上方搜索框输入垃圾名称，或点击热门搜索'}
          </p>
          {searched && (
            <div className="search-popular search-popular--empty">
              <span className="search-popular-label">试试这些</span>
              <div className="search-popular-tags">
                {POPULAR_SEARCHES.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="search-popular-tag"
                    onClick={() => handleSearch(null, tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Search;
