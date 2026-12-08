import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { BottomNav } from './ui/BottomNav';
import styles from './AppShell.module.css';

/** Teclado virtual aberto → classe `kb-open` no <html> (esconde a nav e o FAB) e o campo focado rola para a área visível. */
function useKeyboardAware() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const open = window.innerHeight - vv.height > 150;
      root.classList.toggle('kb-open', open);
      if (open) {
        const el = document.activeElement as HTMLElement | null;
        if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    vv.addEventListener('resize', update);
    return () => {
      vv.removeEventListener('resize', update);
      root.classList.remove('kb-open');
    };
  }, []);
}

/** Layout das telas principais: faixa da barra de status + conteúdo + BottomNav fixa. */
export function AppShell() {
  const { pathname } = useLocation();
  useKeyboardAware();
  return (
    <>
      {/* fundo fixo atrás da barra de status: o conteúdo rolado não passa por baixo dela */}
      <div className={styles.statusBar} aria-hidden />
      {pathname === '/' && <div className={styles.hero} aria-hidden />}
      <main key={pathname} className={styles.page}>
        <Outlet />
      </main>
      <BottomNav />
    </>
  );
}

/** Sem perfil (primeira abertura): vai para o onboarding. */
export function RequireProfile() {
  const profile = useProfile();
  if (profile === undefined) return null; // carregando
  if (profile === null) return <Navigate to="/boas-vindas" replace />;
  return <Outlet />;
}
