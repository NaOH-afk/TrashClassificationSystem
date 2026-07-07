import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import apiService from './services/api';
import { isAdminUser } from './utils/auth';
import Login from './pages/Login';
import Register from './pages/Register';
import Home from './pages/Home';
import Search from './pages/Search';
import History from './pages/History';
import Profile from './pages/Profile';
import RecordDetail from './pages/RecordDetail';
import CategoryDetail from './pages/CategoryDetail';
import AdminHub from './pages/admin/AdminHub';
import { getAccessToken } from './utils/tokenStorage';
import AdminDashboard from './pages/admin/AdminDashboard';
import CategoryManagement from './pages/admin/CategoryManagement';
import MajorClassManagement from './pages/admin/MajorClassManagement';
import SampleManagement from './pages/admin/SampleManagement';
import ModelManagement from './pages/admin/ModelManagement';
import './App.css';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
  };

  return (
    <div className={`nav-user-menu ${open ? 'open' : ''}`} ref={menuRef}>
      <button
        type="button"
        className="nav-user-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className="nav-user-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
            <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <span className="nav-user-name">{user.username}</span>
        <span className="nav-user-chevron" aria-hidden="true">▾</span>
      </button>
      <div className="nav-user-dropdown">
        <Link to="/profile" className="nav-user-dropdown-item" onClick={() => setOpen(false)}>
          个人中心
        </Link>
        <button type="button" className="nav-user-dropdown-item nav-user-dropdown-logout" onClick={handleLogout}>
          退出登录
        </button>
      </div>
    </div>
  );
}

function NavBar() {
  const { user } = useAuth();
  const location = useLocation();

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <nav className="navbar">
      <div className="nav-container">
        <Link to="/" className="nav-brand">
          <span className="nav-icon" aria-hidden="true">♻️</span>
          <span className="nav-brand-text">智能垃圾分类</span>
        </Link>
        <div className="nav-links">
          <Link to="/" className={`nav-link ${isActive('/') ? 'active' : ''}`}>首页</Link>
          <Link to="/search" className={`nav-link ${isActive('/search') ? 'active' : ''}`}>分类查询</Link>
          {user ? (
            <>
              <Link to="/history" className={`nav-link ${isActive('/history') ? 'active' : ''}`}>识别历史</Link>
              <Link to="/profile" className={`nav-link ${isActive('/profile') ? 'active' : ''}`}>我的</Link>
            </>
          ) : (
            <>
              <Link to="/login" className={`nav-link ${isActive('/login') ? 'active' : ''}`}>登录</Link>
              <Link to="/register" className={`nav-link ${isActive('/register') ? 'active' : ''}`}>注册</Link>
            </>
          )}
        </div>
        <div className="nav-user">
          {user ? (
            <UserMenu />
          ) : (
            <span className="nav-guest-badge">游客模式</span>
          )}
        </div>
      </div>
    </nav>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} state={{ from: location }} replace />;
  }

  if (!isAdminUser(user)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function UserLayout({ children }) {
  const location = useLocation();
  const isAuthPage = ['/login', '/register'].includes(location.pathname);
  const isHomePage = location.pathname === '/';
  const isSearchPage = location.pathname === '/search';
  const isCategoryPage = location.pathname.startsWith('/category/');
  const isProfilePage = location.pathname === '/profile';
  const isRecordDetailPage = /^\/history\/[^/]+$/.test(location.pathname);
  const useSurfaceBg = isHomePage || isSearchPage || isCategoryPage || isProfilePage || isRecordDetailPage;

  return (
    <div className={`app ${isAuthPage ? 'app--auth' : ''}`}>
      {!isAuthPage && <NavBar />}
      <main className={`main-content ${isAuthPage ? 'main-content--auth' : ''} ${useSurfaceBg ? 'main-content--surface' : ''}`}>
        {children}
      </main>
      <footer className="footer">
        <p>© 2026 智能垃圾分类系统 - 让分类更简单</p>
      </footer>
    </div>
  );
}

function AppContent() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      if (!getAccessToken()) {
        setLoading(false);
        return;
      }
      try {
        const data = await apiService.getCurrentUser();
        setUser(data.data);
      } catch {
        try {
          await apiService.refreshAccessToken();
          const data = await apiService.getCurrentUser();
          setUser(data.data);
        } catch {
          apiService.clearAuth();
        }
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, []);

  const login = ({ access, refresh, user: userData }) => {
    apiService.setAuthTokens(access, refresh);
    setUser(userData);
  };

  const logout = () => {
    apiService.clearAuth();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      <BrowserRouter>
        <Routes>
          <Route path="/admin/login" element={<Navigate to="/login?redirect=/admin" replace />} />
          <Route path="/admin" element={<AdminRoute><AdminHub /></AdminRoute>} />
          <Route path="/admin/stats" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/categories" element={<AdminRoute><CategoryManagement /></AdminRoute>} />
          <Route path="/admin/major-classes" element={<AdminRoute><MajorClassManagement /></AdminRoute>} />
          <Route path="/admin/samples" element={<AdminRoute><SampleManagement /></AdminRoute>} />
          <Route path="/admin/models" element={<AdminRoute><ModelManagement /></AdminRoute>} />
          <Route path="/login" element={<UserLayout><Login /></UserLayout>} />
          <Route path="/register" element={<UserLayout><Register /></UserLayout>} />
          <Route path="/" element={<UserLayout><Home /></UserLayout>} />
          <Route path="/search" element={<UserLayout><Search /></UserLayout>} />
          <Route path="/category/:id" element={<UserLayout><CategoryDetail /></UserLayout>} />
          <Route path="/history" element={<UserLayout><ProtectedRoute><History /></ProtectedRoute></UserLayout>} />
          <Route path="/history/:id" element={<UserLayout><ProtectedRoute><RecordDetail /></ProtectedRoute></UserLayout>} />
          <Route path="/profile" element={<UserLayout><ProtectedRoute><Profile /></ProtectedRoute></UserLayout>} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}

function App() {
  return <AppContent />;
}

export default App;
