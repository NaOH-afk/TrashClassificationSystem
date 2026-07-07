import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../App';
import { isAdminUser, getRoleLabel } from '../utils/auth';
import { USE_MOCK } from '../config/env';
import { CameraIcon } from '../components/AppIcons';

const DEFAULT_AVATAR = '../img/个人头像.png';

function getEnvLabel() {
  if (USE_MOCK) return '当前环境：Mock 模式';
  if (import.meta.env.PROD) return '当前环境：生产环境（prod）';
  return '当前环境：开发环境（dev）';
}

function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const avatarInputRef = useRef(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showBindEmail, setShowBindEmail] = useState(false);
  const [bindEmail, setBindEmail] = useState('');

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setAvatarPreview(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBindEmailSubmit = (e) => {
    e.preventDefault();
    setShowBindEmail(false);
    setBindEmail('');
    // 后端绑定接口就绪后可在此对接
    window.alert('邮箱绑定功能即将上线，请稍后再试。');
  };

  const roleLabel = getRoleLabel(user);
  const roleClass = user?.role === 'admin' ? 'role-admin' : 'role-user';
  const hasEmail = Boolean(user?.email);

  return (
    <div className="profile-page">
      <h1 className="page-title">我的</h1>

      <div className="profile-card">
        <div className="profile-avatar-wrap">
          <label className="profile-avatar" title="修改头像">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/jpg,image/webp"
              className="profile-avatar-input"
              onChange={handleAvatarChange}
            />
            <span className="profile-avatar-inner">
              <img src={avatarPreview || DEFAULT_AVATAR} alt="" />
            </span>
            <span className="profile-avatar-edit" aria-hidden="true">
              <CameraIcon size={16} strokeWidth={1.75} />
              <span className="profile-avatar-edit-tip">修改头像</span>
            </span>
          </label>
        </div>

        <div className="profile-info">
          <h2 className="profile-name">{user?.username}</h2>
          <p className="profile-email-row">
            {hasEmail ? (
              <span className="profile-email-text">{user.email}</span>
            ) : (
              <>
                <span className="profile-email-text">未绑定邮箱</span>
                <button
                  type="button"
                  className="profile-bind-link"
                  onClick={() => setShowBindEmail(true)}
                >
                  去绑定
                </button>
              </>
            )}
          </p>
          <span
            className={`profile-role ${roleClass}`}
            title={
              roleClass === 'role-admin'
                ? '您拥有管理员权限，可进入后台管理系统'
                : undefined
            }
          >
            {roleLabel}
          </span>
        </div>
      </div>

      <div className="profile-menu">
        <Link to="/history" className="profile-menu-item">
          <span className="menu-icon"><img src="../img/历史记录.png" alt="" /></span>
          <div className="menu-text">
            <span className="menu-title">我的识别记录</span>
            <span className="menu-desc">查看历史识别结果</span>
          </div>
          <span className="menu-arrow">›</span>
        </Link>

        <button type="button" className="profile-menu-item" onClick={() => setShowHelp(true)}>
          <span className="menu-icon"><img src="../img/使用帮助.png" alt="" /></span>
          <div className="menu-text">
            <span className="menu-title">使用帮助</span>
            <span className="menu-desc">了解系统功能与操作说明</span>
          </div>
          <span className="menu-arrow">›</span>
        </button>

        {isAdminUser(user) && (
          <Link to="/admin" className="profile-menu-item">
            <span className="menu-icon"><img src="../img/管理后台.png" alt="" /></span>
            <div className="menu-text">
              <span className="menu-title">管理后台</span>
              <span className="menu-desc">数据统计与类别管理</span>
            </div>
            <span className="menu-arrow">›</span>
          </Link>
        )}

        <div className="profile-menu-item profile-env">
          <span className="menu-icon"><img src="../img/接口环境.png" alt="" /></span>
          <div className="menu-text">
            <span className="menu-title">接口环境</span>
            <span className="menu-desc">{getEnvLabel()}</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowLogoutConfirm(true)}
        className="btn btn-primary profile-logout"
      >
        退出登录
      </button>

      {showBindEmail && (
        <div className="modal-overlay" onClick={() => setShowBindEmail(false)}>
          <div className="modal-content profile-bind-modal" onClick={(e) => e.stopPropagation()}>
            <h3>绑定邮箱</h3>
            <p className="profile-bind-hint">绑定后可用于找回账号与接收通知</p>
            <form onSubmit={handleBindEmailSubmit} className="profile-bind-form">
              <input
                type="email"
                className="profile-bind-input"
                value={bindEmail}
                onChange={(e) => setBindEmail(e.target.value)}
                placeholder="请输入邮箱地址"
                required
              />
              <div className="profile-confirm-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowBindEmail(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  确认绑定
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showHelp && (
        <div className="modal-overlay" onClick={() => setShowHelp(false)}>
          <div className="modal-content profile-help-modal" onClick={(e) => e.stopPropagation()}>
            <h3>使用帮助</h3>
            <ul>
              <li><strong>首页</strong>：上传或拖拽垃圾图片进行识别；未登录也可识别。</li>
              <li><strong>分类查询</strong>：搜索垃圾名称，按四大类筛选，点击查看详情。</li>
              <li><strong>识别历史</strong>：登录后查看过往记录，点击进入详情。</li>
              <li><strong>我的</strong>：账号信息、帮助与管理入口（管理员可见）。</li>
            </ul>
            <p className="help-note">历史记录需登录；管理员账号可进入管理后台。</p>
            <button type="button" className="btn btn-primary" onClick={() => setShowHelp(false)}>
              知道了
            </button>
          </div>
        </div>
      )}

      {showLogoutConfirm && (
        <div className="modal-overlay" onClick={() => setShowLogoutConfirm(false)}>
          <div className="modal-content profile-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>退出登录</h3>
            <p className="profile-confirm-text">确定要退出登录吗？</p>
            <div className="profile-confirm-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowLogoutConfirm(false)}
              >
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={handleLogout}>
                确定退出
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;
