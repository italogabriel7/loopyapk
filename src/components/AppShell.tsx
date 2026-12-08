import { Navigate, Outlet } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { BottomNav } from './ui/BottomNav';

/** Layout das telas principais: conteúdo + BottomNav fixa. */
export function AppShell() {
  return (
    <>
      <main>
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
