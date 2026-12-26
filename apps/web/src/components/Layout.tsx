import { useNavigate, Outlet } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { Brand } from './Brand';
import { LogoutIcon } from './icons';

export function Layout() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container app-header__inner">
          <Brand />
          <div className="app-header__user">
            <span className="app-header__user-email" title={user?.email ?? ''}>
              {user?.name ? `${user.name} · ${user.email}` : user?.email}
            </span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void handleLogout()}>
              <LogoutIcon width={17} height={17} />
              Выйти
            </button>
          </div>
        </div>
      </header>
      <main className="app-main">
        <div className="container">
          <Outlet />
        </div>
      </main>
      <footer className="app-footer">
        <div className="container app-footer__inner">
          <span>Tailor — лекала по фото · локальный режим</span>
          <span>Печать на A4 · масштаб 1:1 · контрольный квадрат 10 × 10 см</span>
        </div>
      </footer>
    </div>
  );
}
