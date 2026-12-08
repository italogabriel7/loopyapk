import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { SHORTCUT_LINKS } from '../../lib/quickActions';

/** /atalhos — links prontos para Siri / tela de bloqueio e como criar o atalho no iPhone. */
export default function ShortcutsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const origin = window.location.origin;

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.show('Link copiado');
    } catch {
      toast.show('Não deu para copiar. Toque e segure o link.');
    }
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display">Atalhos</h1>
      </header>

      <p className="body muted">Abrir um destes links executa a ação direto, sem passar por menus.</p>

      <section className="card" style={{ paddingTop: 4, paddingBottom: 4 }} aria-label="Links">
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {SHORTCUT_LINKS.map(({ path, label }) => (
            <li key={path} className="list-item" style={{ gap: 8 }}>
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="body-lg" style={{ display: 'block' }}>{label}</span>
                <code className="label ellipsis" style={{ display: 'block' }}>{origin + path}</code>
              </span>
              <button className="icon-btn" aria-label={`Copiar link: ${label}`} onClick={() => void copy(origin + path)}>
                <Copy size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack" style={{ gap: 8 }}>
        <h2 className="title-md">No iPhone (app Atalhos)</h2>
        <ol className="body" style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li>Copie um dos links acima.</li>
          <li>Abra o app <b>Atalhos</b> e toque em <b>+</b>.</li>
          <li>Adicione a ação <b>Abrir URLs</b> e cole o link.</li>
          <li>Dê um nome, como “Beber água”. Pronto: dá para chamar pela Siri (“E aí Siri, beber água”).</li>
          <li>Para a tela de bloqueio: segure a tela de bloqueio, <b>Personalizar</b>, toque na área de widgets e escolha <b>Atalhos</b>.</li>
        </ol>
        <p className="label">Com o Loopy instalado na tela de início, o link abre no app.</p>
      </section>

      <section className="card stack" style={{ gap: 8 }}>
        <h2 className="title-md">No Android</h2>
        <p className="body">Toque e segure o ícone do Loopy para ver os atalhos de água. Para outros, crie um atalho para o link na tela inicial pelo Chrome (⋮ → Adicionar à tela inicial).</p>
      </section>
    </main>
  );
}
