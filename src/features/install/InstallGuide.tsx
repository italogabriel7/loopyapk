import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, PlusSquare, Share } from 'lucide-react';
import { isIOS, isStandalone } from '../../lib/install';

/**
 * /instalar — no iPhone o Web Push só funciona com o app adicionado à tela de início (iOS 16.4+).
 * O aviso aparece em Configurações → Notificações quando display-mode não é standalone.
 */
export default function InstallGuide() {
  const navigate = useNavigate();
  const installed = isStandalone();
  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display">Instalar o Loopy</h1>
      </header>

      {installed ? (
        <p className="card body">O Loopy já está instalado neste aparelho. Ative os lembretes em Configurações → Notificações.</p>
      ) : (
        <>
          <p className="body">
            {isIOS()
              ? 'No iPhone, os lembretes (água, treino, compromissos e o resumo de domingo) só chegam com o Loopy adicionado à tela de início. Precisa do iOS 16.4 ou mais novo.'
              : 'Instale o Loopy para abrir em tela cheia, funcionar offline e receber lembretes com o app fechado.'}
          </p>
          {isIOS() ? (
            <ol className={`card stack`} style={{ margin: 0, paddingLeft: 36, gap: 14 }}>
              <li className="body">
                Abra esta página no <b>Safari</b> e toque em <b>Compartilhar</b> <Share size={16} aria-label="(ícone de compartilhar)" style={{ verticalAlign: -2 }} />.
              </li>
              <li className="body">
                Role e toque em <b>Adicionar à Tela de Início</b> <PlusSquare size={16} aria-label="(ícone de adicionar)" style={{ verticalAlign: -2 }} />.
              </li>
              <li className="body">Abra o Loopy pelo ícone novo na tela de início.</li>
              <li className="body">
                Vá em <b>Configurações → Notificações</b> e toque em <b>Ativar lembretes</b> <Bell size={16} aria-hidden style={{ verticalAlign: -2 }} />.
              </li>
            </ol>
          ) : (
            <ol className="card stack" style={{ margin: 0, paddingLeft: 36, gap: 14 }}>
              <li className="body">No Chrome, toque em <b>⋮</b> e em <b>Instalar app</b> (ou “Adicionar à tela inicial”).</li>
              <li className="body">Abra o Loopy pelo ícone e ative os lembretes em Configurações → Notificações.</li>
            </ol>
          )}
        </>
      )}
    </main>
  );
}
