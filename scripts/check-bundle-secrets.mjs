// Falha se algo com cara de chave secreta entrou no bundle (dist/).
// Uso: npm run check:secrets (depois do build)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'dist';
const PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{10,}/, 'chave da Anthropic'],
  [/ANTHROPIC_API_KEY/, 'nome da variável da chave da IA'],
  [/TRANSCRIBE_API_KEY/, 'nome da variável da chave de transcrição'],
  [/SUPABASE_SERVICE_ROLE_KEY|service_role/, 'service role do Supabase'],
  [/sb_secret_[A-Za-z0-9_-]{10,}/, 'chave secreta do Supabase'],
  [/CRON_SECRET|VAPID_PRIVATE/, 'segredo do servidor'],
  [/\bsk-[A-Za-z0-9]{32,}/, 'chave estilo OpenAI'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'chave privada']
];

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|mjs|css|html|json|webmanifest|map|txt)$/.test(f)) files.push(p);
  }
};
try {
  walk(DIR);
} catch {
  console.error('dist/ não existe. Rode npm run build antes.');
  process.exit(1);
}

let bad = 0;
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const [re, what] of PATTERNS) {
    const m = re.exec(text);
    if (m) {
      bad++;
      console.error(`${f}: ${what} (“${m[0].slice(0, 12)}…”)`);
    }
  }
}
if (bad) process.exit(1);
console.log(`OK: nenhum segredo em ${files.length} arquivos de ${DIR}/.`);
