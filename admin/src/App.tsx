import type { Session } from '@supabase/supabase-js';
import {
  Bell,
  BookOpen,
  Calendar,
  Flag,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { isSupabaseConfigured, supabase } from './lib/supabase';
import { BannersNewsPage } from './pages/BannersNewsPage';
import { CommunityReportsPage } from './pages/CommunityReportsPage';
import { CustomQuizzesPage } from './pages/CustomQuizzesPage';
import { DailyChallengesPage } from './pages/DailyChallengesPage';
import { DashboardPage } from './pages/DashboardPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { QuestionsPage } from './pages/QuestionsPage';
import { ReferencesPage } from './pages/ReferencesPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersPage } from './pages/UsersPage';

type PortalRole = 'admin' | 'parish' | 'none';

type TabId =
  | 'dashboard'
  | 'daily'
  | 'questions'
  | 'custom-quizzes'
  | 'references'
  | 'banners'
  | 'reports'
  | 'community-reports'
  | 'users'
  | 'notifications';

const ADMIN_NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Resumen', icon: LayoutDashboard },
  { id: 'daily', label: 'Desafío del Día', icon: Calendar },
  { id: 'questions', label: 'Preguntas', icon: HelpCircle },
  { id: 'custom-quizzes', label: 'Códigos y Parroquias', icon: KeyRound },
  { id: 'references', label: 'Fuentes Biblia/CIC', icon: BookOpen },
  { id: 'banners', label: 'Banners y Noticias', icon: Megaphone },
  { id: 'reports', label: 'Reportes', icon: Flag },
  { id: 'community-reports', label: 'Denuncias', icon: ShieldAlert },
  { id: 'users', label: 'Usuarios', icon: Users },
  { id: 'notifications', label: 'Notificaciones Push', icon: Bell },
];

const PARISH_NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'custom-quizzes', label: 'Mis Cuestionarios', icon: KeyRound },
];

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [portalRole, setPortalRole] = useState<PortalRole>('none');
  const [parishName, setParishName] = useState<string>('');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState<TabId>('dashboard');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const verifyPortalSession = async (currentSession: Session | null) => {
    if (!supabase || !currentSession) {
      setSession(null);
      setPortalRole('none');
      setParishName('');
      setCheckingAuth(false);
      return;
    }

    // 1. Intentar el RPC unificado get_portal_role() (Migración 015: admin o parish)
    const { data: roleData, error: roleError } = await supabase.rpc('get_portal_role');
    if (!roleError && roleData) {
      const firstRow = Array.isArray(roleData) ? roleData[0] : roleData;
      const parsed = (firstRow ?? {}) as { role?: string; parish_name?: string };
      if (parsed.role === 'admin') {
        setAuthError(null);
        setSession(currentSession);
        setPortalRole('admin');
        setParishName(parsed.parish_name ?? 'Trivia Católica');
        setCheckingAuth(false);
        return;
      }
      if (parsed.role === 'parish') {
        setAuthError(null);
        setSession(currentSession);
        setPortalRole('parish');
        setParishName(parsed.parish_name ?? 'Mi Parroquia');
        setTab('custom-quizzes');
        setCheckingAuth(false);
        return;
      }
    } else {
      // Fallback para instalaciones previas a Migración 015
      const { data: adminFlag, error: adminErr } = await supabase.rpc('is_admin');
      if (!adminErr && adminFlag) {
        setAuthError(null);
        setSession(currentSession);
        setPortalRole('admin');
        setParishName('Trivia Católica');
        setCheckingAuth(false);
        return;
      }
    }

    setAuthError(
      'Esta cuenta no tiene acceso habilitado como Administrador ni como Parroquia/Catequista. Verificá tu alta con el equipo de Trivia Católica.'
    );
    await supabase.auth.signOut();
    setSession(null);
    setPortalRole('none');
    setParishName('');
    setCheckingAuth(false);
  };

  useEffect(() => {
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      void verifyPortalSession(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void verifyPortalSession(nextSession);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthError(null);
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setSigningIn(false);
    if (error) {
      setAuthError(error.message);
    }
  };

  if (!isSupabaseConfigured) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="brand">
            <div className="brand-mark">TC</div>
            <div>
              <div className="brand-title">Trivia Católica Portal</div>
              <div className="brand-sub">app.triviacatolica.com</div>
            </div>
          </div>
          <div className="alert error">
            Faltan las variables <code>VITE_SUPABASE_URL</code> y{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> en <code>admin/.env.local</code> (o en Vercel).
          </div>
        </div>
      </div>
    );
  }

  if (checkingAuth) {
    return (
      <div className="login-page">
        <div className="card">Verificando sesión…</div>
      </div>
    );
  }

  if (!session || portalRole === 'none') {
    return (
      <div className="login-page">
        <form className="login-card" onSubmit={(e) => void handleLogin(e)}>
          <div className="brand" style={{ padding: 0 }}>
            <div className="brand-mark">TC</div>
            <div>
              <div className="brand-title">Trivia Católica</div>
              <div className="brand-sub">Portal de administración y parroquias · Lienzo</div>
            </div>
          </div>

          {authError ? <div className="alert error">{authError}</div> : null}

          <div className="field">
            <label className="label">Correo habilitado</label>
            <input
              type="email"
              required
              className="input"
              placeholder="catequesis@parroquia.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label">Contraseña</label>
            <input
              type="password"
              required
              className="input"
              placeholder="Tu contraseña de acceso"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={signingIn}>
            {signingIn ? 'Ingresando…' : 'Ingresar al portal'}
          </button>
        </form>
      </div>
    );
  }

  const isAdmin = portalRole === 'admin';
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : PARISH_NAV_ITEMS;
  const activeTab: TabId = isAdmin ? tab : 'custom-quizzes';

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">TC</div>
          <div>
            <div className="brand-title">
              {isAdmin ? 'Trivia Católica' : parishName || 'Portal Parroquia'}
            </div>
            <div className="brand-sub">
              {isAdmin ? 'app.triviacatolica.com' : 'Catequesis y Códigos'}
            </div>
          </div>
        </div>

        <nav className="nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="admin-email">{session.user.email}</div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void supabase?.auth.signOut()}
          >
            <LogOut size={15} /> Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="main">
        {isAdmin && activeTab === 'dashboard' ? (
          <DashboardPage onNavigate={(next) => setTab(next as TabId)} />
        ) : null}
        {isAdmin && activeTab === 'daily' ? <DailyChallengesPage /> : null}
        {isAdmin && activeTab === 'questions' ? <QuestionsPage /> : null}
        {activeTab === 'custom-quizzes' ? (
          <CustomQuizzesPage
            isAdmin={isAdmin}
            defaultParishName={parishName}
            userEmail={session.user.email ?? ''}
          />
        ) : null}
        {isAdmin && activeTab === 'references' ? <ReferencesPage /> : null}
        {isAdmin && activeTab === 'banners' ? <BannersNewsPage /> : null}
        {isAdmin && activeTab === 'reports' ? <ReportsPage /> : null}
        {isAdmin && activeTab === 'community-reports' ? <CommunityReportsPage /> : null}
        {isAdmin && activeTab === 'users' ? <UsersPage /> : null}
        {isAdmin && activeTab === 'notifications' ? <NotificationsPage /> : null}
      </main>
    </div>
  );
}
