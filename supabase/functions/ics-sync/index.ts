// Busca uma agenda .ics assinada (URL https/webcal) e devolve o texto para o app importar.
// Existe porque o navegador não consegue ler a maioria dessas URLs (CORS).
// O app chama a cada 6 h por URL; a leitura e a gravação dos eventos acontecem no aparelho
// (offline-first), e daí sobem pelo sync normal.
import { requireUser } from '../_shared/auth.ts';
import { handler, HttpError, json } from '../_shared/http.ts';

const MAX_BYTES = 2_000_000;

/** Bloqueia endereços internos (SSRF): só hosts públicos por nome ou IP público. */
function assertPublic(u: URL) {
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) throw new HttpError(400, 'Endereço não permitido.', 'url');
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224)
      throw new HttpError(400, 'Endereço não permitido.', 'url');
  }
  if (h.includes(':')) throw new HttpError(400, 'Use um endereço com nome (não IPv6).', 'url');
}

Deno.serve(
  handler(async (req) => {
    await requireUser(req);
    const { url: raw } = (await req.json().catch(() => ({}))) as { url?: unknown };
    if (typeof raw !== 'string' || raw.length > 2000) throw new HttpError(400, 'Informe a URL da agenda.', 'url');
    let u: URL;
    try {
      u = new URL(raw.trim().replace(/^webcals?:\/\//i, 'https://'));
    } catch {
      throw new HttpError(400, 'URL inválida.', 'url');
    }
    if (u.protocol !== 'https:') throw new HttpError(400, 'Use uma URL https:// ou webcal://.', 'url');
    if (u.port && u.port !== '443') throw new HttpError(400, 'Endereço não permitido.', 'url');
    assertPublic(u);

    const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { Accept: 'text/calendar, */*' } }).catch(() => null);
    if (!r) throw new HttpError(502, 'Não consegui baixar a agenda.', 'download');
    if (r.status >= 300 && r.status < 400) throw new HttpError(400, 'A URL redireciona para outro endereço. Use o link final da agenda.', 'url');
    if (!r.ok) throw new HttpError(502, `A agenda respondeu ${r.status}.`, 'download');
    const len = Number(r.headers.get('content-length') ?? 0);
    if (len > MAX_BYTES) throw new HttpError(413, 'Agenda grande demais (máx. 2 MB).', 'tamanho');
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new HttpError(413, 'Agenda grande demais (máx. 2 MB).', 'tamanho');
    const text = new TextDecoder().decode(buf);
    if (!text.includes('BEGIN:VCALENDAR')) throw new HttpError(422, 'Esse endereço não é uma agenda .ics.', 'formato');
    return json({ ics: text });
  })
);
