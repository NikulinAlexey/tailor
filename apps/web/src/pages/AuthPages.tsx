import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { useAuth } from '../store/auth';

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-page__aside">
        <div className="auth-page__brand">
          <Brand to="/login" />
        </div>
        <div className="auth-page__hero">
          <h1>Из фотографии — в готовые лекала</h1>
          <p>
            Загрузите 1–3 фото куртки, брюк, шапки или мягкой игрушки. Tailor распознает фасон, построит
            лекала по вашим меркам и соберёт PDF для печати на домашнем принтере A4 в масштабе 1:1.
          </p>
        </div>
        <ol className="auth-page__steps">
          <li>
            <span>1</span> Фото изделия — спереди, сзади или деталь
          </li>
          <li>
            <span>2</span> Распознавание фасона и элементов кроя
          </li>
          <li>
            <span>3</span> Мерки и размер — типовые или свои
          </li>
          <li>
            <span>4</span> Лекала и PDF на A4 с припусками и инструкцией
          </li>
        </ol>
      </aside>
      <main className="auth-page__main">
        <div className="auth-page__card">{children}</div>
      </main>
    </div>
  );
}

function useRedirectTarget(): string {
  const location = useLocation();
  const state = location.state as { from?: { pathname?: string } } | null;
  return state?.from?.pathname ?? '/';
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const from = useRedirectTarget();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Введите email и пароль');
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="auth-page__title">Вход в аккаунт</h1>
      <p className="auth-page__lead">Продолжите работу над своими проектами.</p>
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {error && (
          <div className="notice notice--error" role="alert">
            <span className="notice__icon">!</span>
            <div className="notice__body">{error}</div>
          </div>
        )}
        <div className="field">
          <label className="field__label" htmlFor="login-email">
            Email
          </label>
          <input
            id="login-email"
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="login-password">
            Пароль
          </label>
          <input
            id="login-password"
            className="input"
            type="password"
            autoComplete="current-password"
            placeholder="••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}>
          {busy && <span className="spinner" />}
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
      <p className="auth-page__switch">
        Нет аккаунта? <Link to="/register" state={{ from: { pathname: from } }}>Зарегистрироваться</Link>
      </p>
      <div className="auth-page__demo">
        Локальный режим: письма не отправляются, подтверждение email не требуется. Пароль хранится в виде
        хеша, сессия — в защищённой cookie.
      </div>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const from = useRedirectTarget();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Введите корректный email');
      return;
    }
    if (password.length < 6) {
      setError('Пароль должен быть не короче 6 символов');
      return;
    }
    setBusy(true);
    try {
      await register(email.trim(), password, name.trim() || undefined);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось зарегистрироваться');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="auth-page__title">Создать аккаунт</h1>
      <p className="auth-page__lead">История проектов и параметры лекал будут сохраняться в вашем аккаунте.</p>
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {error && (
          <div className="notice notice--error" role="alert">
            <span className="notice__icon">!</span>
            <div className="notice__body">{error}</div>
          </div>
        )}
        <div className="field">
          <label className="field__label" htmlFor="reg-name">
            Имя <span className="muted">(необязательно)</span>
          </label>
          <input
            id="reg-name"
            className="input"
            type="text"
            autoComplete="name"
            placeholder="Как к вам обращаться"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="reg-email">
            Email
          </label>
          <input
            id="reg-email"
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="reg-password">
            Пароль
          </label>
          <input
            id="reg-password"
            className="input"
            type="password"
            autoComplete="new-password"
            placeholder="Не короче 6 символов"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
          <span className="field__hint">Минимум 6 символов. Письмо с подтверждением не отправляется.</span>
        </div>
        <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}>
          {busy && <span className="spinner" />}
          {busy ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
        </button>
      </form>
      <p className="auth-page__switch">
        Уже есть аккаунт? <Link to="/login" state={{ from: { pathname: from } }}>Войти</Link>
      </p>
    </AuthShell>
  );
}
