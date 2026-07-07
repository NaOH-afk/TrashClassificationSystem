import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../App';
import PasswordInput from '../components/PasswordInput';
import apiService from '../services/api';
import { isAdminUser } from '../utils/auth';

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login: authLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const redirectTo =
    searchParams.get('redirect') ||
    location.state?.from?.pathname ||
    '/';

  const isAdminRedirect = redirectTo.startsWith('/admin');

  const guestTarget = (() => {
    if (redirectTo === '/' || redirectTo === '/search' || redirectTo.startsWith('/category/')) {
      return redirectTo;
    }
    return '/';
  })();

  const handleGuestEnter = () => {
    navigate(guestTarget, { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await apiService.login(username, password);
      const { access, refresh, user } = data.data;

      if (redirectTo.startsWith('/admin') && !isAdminUser(user)) {
        apiService.clearAuth();
        setError('该账号没有管理权限');
        return;
      }

      authLogin({ access, refresh, user });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || '登录失败，请检查用户名和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-icon" aria-hidden="true">♻️</span>
          <h1 className="auth-title">智能垃圾分类</h1>
        </div>
        <p className="auth-subtitle">用户与管理员统一登录</p>

        {isAdminRedirect && (
          <div className="alert alert-info auth-hint">
            登录后将进入管理后台
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="login-username">用户名</label>
            <input
              id="login-username"
              type="text"
              className="input auth-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">密码</label>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>

        {!isAdminRedirect && (
          <div className="auth-guest-section">
            <div className="auth-divider">
              <span>或</span>
            </div>
            <button
              type="button"
              className="btn auth-guest-btn"
              onClick={handleGuestEnter}
            >
              游客模式进入
            </button>
            <p className="auth-guest-hint">无需登录，可体验识别与分类查询</p>
          </div>
        )}

        <p className="auth-footer">
          还没有账号？
          <Link to="/register" className="auth-register-link">立即注册</Link>
        </p>

        <p className="auth-admin-hint">
          管理员账号登录后，可在「我的」进入管理后台
        </p>
      </div>
    </div>
  );
}

export default Login;
