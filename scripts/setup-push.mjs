#!/usr/bin/env node
/**
 * Configura push e o cron num passo só:
 *   node scripts/setup-push.mjs voce@email.com
 *
 * 1. Gera o par de chaves VAPID e um CRON_SECRET (nada é mostrado na tela).
 * 2. Põe a chave pública no .env (VITE_VAPID_PUBLIC).
 * 3. Grava VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT e CRON_SECRET em `supabase secrets`.
 * 4. Cria supabase/colar-push.sql (no .gitignore) com os segredos do Vault + agendamentos.
 *    Cole esse arquivo no SQL Editor e apague-o depois.
 *
 * Rodar de novo gera chaves novas: quem já ativou as notificações precisa ativar outra vez.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const email = process.argv[2];
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Uso: node scripts/setup-push.mjs voce@email.com');
  process.exit(1);
}

const envPath = path.join(root, '.env');
let envText = fs.readFileSync(envPath, 'utf8');
const url = envText.match(/^VITE_SUPABASE_URL=(\S+)/m)?.[1];
const ref = url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
if (!ref) {
  console.error('Não achei VITE_SUPABASE_URL no .env.');
  process.exit(1);
}
if (/^VITE_VAPID_PUBLIC=\S+/m.test(envText) && !process.argv.includes('--force')) {
  console.error('O .env já tem VITE_VAPID_PUBLIC. Para gerar chaves novas, rode de novo com --force.');
  process.exit(1);
}

// VAPID = ECDSA P-256. Pública: ponto não comprimido (0x04||x||y); privada: d. Ambas em base64url.
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = privateKey.export({ format: 'jwk' });
const b64u = (b) => Buffer.from(b).toString('base64url');
const pub = b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]));
const priv = jwk.d;
const cron = randomBytes(32).toString('hex');

console.log('1/3 Gravando os segredos no Supabase…');
// Os valores vão por um arquivo temporário (--env-file), não pela linha de comando:
// assim não aparecem em mensagens de erro nem na lista de processos.
const tmp = path.join(root, 'supabase', `.push-secrets-${process.pid}.env`);
fs.writeFileSync(tmp, `VAPID_PUBLIC=${pub}\nVAPID_PRIVATE=${priv}\nVAPID_SUBJECT=mailto:${email}\nCRON_SECRET=${cron}\n`, { mode: 0o600 });
let ok = false;
try {
  execFileSync('npx', ['--yes', 'supabase@latest', 'secrets', 'set', '--project-ref', ref, '--env-file', tmp, '--yes'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32'
  });
  ok = true;
} catch (e) {
  const hide = (s) => String(s ?? '').replaceAll(priv, '***').replaceAll(cron, '***');
  console.error('Não consegui gravar os segredos no Supabase. Nada foi alterado.\n' + hide(e.stderr) + hide(e.stdout));
} finally {
  fs.rmSync(tmp, { force: true });
}
if (!ok) process.exit(1);

console.log('2/3 Atualizando o .env…');
envText = /^VITE_VAPID_PUBLIC=.*$/m.test(envText)
  ? envText.replace(/^VITE_VAPID_PUBLIC=.*$/m, `VITE_VAPID_PUBLIC=${pub}`)
  : envText.trimEnd() + `\nVITE_VAPID_PUBLIC=${pub}\n`;
fs.writeFileSync(envPath, envText);

console.log('3/3 Criando supabase/colar-push.sql…');
const strip = (f) => fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8');
const sql = `-- Gerado por scripts/setup-push.mjs. Contém o CRON_SECRET: cole no SQL Editor, rode e APAGUE este arquivo.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Segredos do Vault (cria ou atualiza)
do $$
declare s record;
begin
  for s in select * from (values ('project_url', 'https://${ref}.supabase.co'), ('cron_secret', '${cron}')) as v(name, value) loop
    if exists (select 1 from vault.secrets where name = s.name) then
      perform vault.update_secret((select id from vault.secrets where name = s.name), s.value);
    else
      perform vault.create_secret(s.value, s.name);
    end if;
  end loop;
end
$$;

-- ===== 0004_cron (lembretes a cada minuto) =====
${strip('0004_cron.sql').replace(/^create extension if not exists pg_(cron|net);\s*$/gm, '')}
-- ===== 0005_realtime =====
${strip('0005_realtime.sql')}
`;
fs.writeFileSync(path.join(root, 'supabase/colar-push.sql'), sql);

console.log(`
Pronto. Falta:
  a) Colar supabase/colar-push.sql no SQL Editor, clicar em Run e apagar o arquivo.
  b) Reiniciar o app (npm run dev) ou refazer o build/deploy do site, para ele ler a chave nova.
  c) No app: Configurações → Notificações → Ativar → Testar.`);
