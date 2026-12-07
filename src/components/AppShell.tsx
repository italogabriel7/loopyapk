import { Navigate, Outlet } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { BottomBar } from './BottomBar';

/** Layout das telas principais: conteúdo + BottomBar fixa. */
export function AppShell() {
  return (
    <>
      <main>
        <Outlet />
      </main>
      <BottomBar />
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
