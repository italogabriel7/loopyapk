# Loopy: relatório final

O Loopy é um PWA pessoal de rotina, com tema escuro e acento lima, em pt-BR. Funciona offline e sincroniza com o Supabase.

## Como rodar

```bash
npm install
cp .env.example .env      # preencha a URL e a chave pública do Supabase
npm run dev               # http://localhost:5173 (e o IP da rede, para abrir no celular)
```

| Comando | O que faz |
|---|---|
| `npm run build` | Typecheck e build de produção em `dist/` |
| `npm test` | Vitest: 6 arquivos, 39 testes |
| `npm run lint` | ESLint |
| `npm run icons` | Gera os ícones PNG a partir do SVG |
| `npm run seed:sql` | Regera `supabase/seed.sql` a partir de `src/db/seedData.ts` |

Para testar no celular com HTTPS, o que é necessário para câmera, push e instalação, há duas opções:

- publicar na Vercel ou na Netlify (já existem `vercel.json` e `public/_redirects`);
- usar `npx cloudflared tunnel --url http://localhost:5173`.

## Variáveis de ambiente

| Onde | Variável | Observação |
|---|---|---|
| `.env` (front) | `VITE_SUPABASE_URL` | `https://SEU-REF.supabase.co` |
| `.env` (front) | `VITE_SUPABASE_ANON_KEY` | Chave pública (anon ou publishable) |
| `.env` (front) | `VITE_VAPID_PUBLIC` | Chave pública VAPID. Vazia: o push fica desligado. |
| Secrets da function | `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` | A chave privada fica só aqui |
| Secrets da function | `CRON_SECRET` | O mesmo valor do Vault `cron_secret` |
| Vault do Postgres | `project_url`, `cron_secret` | Lidos pelo job do `pg_cron` |

A chave `service_role` não é usada em lugar nenhum do front.

Sem Supabase no `.env`, o app roda **só local**: não pede login e não sincroniza.

## Dependências principais

| Uso | Pacotes |
|---|---|
| Base do app | React 18, React Router 6, Vite 5, TypeScript (strict) |
| Dados locais | Dexie 4 e dexie-react-hooks |
| Servidor | Supabase JS 2 |
| PWA | vite-plugin-pwa (injectManifest) e Workbox 7 |
| Datas e ícones | date-fns (ptBR) e lucide-react |
| Código de barras | `@zxing/browser`, só quando não há `BarcodeDetector` |
| Testes | Vitest, Testing Library, fake-indexeddb, jsdom |
| Edge Function | Deno com `npm:web-push` e `npm:@supabase/supabase-js` |

## Funcionalidades

- **Início:**
  - calorias (consumido, gasto e restante, com macros);
  - água, passos, treino do dia, semana em barras e última refeição;
  - próximos compromissos, bloco atual da rotina, notas fixadas e ações rápidas.
- **Comida:**
  - refeições por dia, com busca nos alimentos e quantidade em gramas;
  - alimento próprio, código de barras (base local primeiro, depois Open Food Facts), fotos e "copiar dia".
- **Água:** copos configuráveis, meta por peso, histórico do dia e desfazer.
- **Treino:**
  - registro com exercícios e kcal estimadas por MET;
  - fichas (templates) com modo execução e timer de descanso;
  - histórico.
- **Agenda:**
  - mês e dia, compromissos com cor, recorrência (diária, semanal por dias, mensal) e lembretes múltiplos;
  - pela notificação, "Concluir" e "Adiar 10 min".
- **Notas:** cores, fixar, checklist, busca e salvamento automático.
- **Rotina:** timeline semanal das 05:00 às 24:00, blocos com lembrete e "copiar dia".
- **Marmitas:** receitas com porções e nutrientes; "gerar lista" alimenta a lista de compras.
- **Compras:** a lista de compras, agrupada e com itens marcáveis.
- **Progresso:** peso e medidas com gráfico; pergunta se deve atualizar o peso do perfil.
- **Perfil e configurações:**
  - metas recalculáveis;
  - notificações (ativar e testar);
  - status do sync e "sincronizar agora";
  - backup JSON com fotos (exportar e importar);
  - "apagar tudo" com confirmação dupla, sair e versão.

Em todas as telas:

- todo item pode ser criado, editado e excluído, e a exclusão mostra um toast com **Desfazer**;
- toda lista vazia tem um botão para criar;
- o botão voltar do Android fecha primeiro o que está aberto.

## O que funciona offline

**Tudo, menos:**

- **Login e cadastro:** precisam de rede na primeira vez. Depois, a sessão salva abre o app offline.
- **Busca de código de barras no Open Food Facts:** os produtos já cadastrados localmente funcionam.
- **Fotos de outro aparelho que nunca foram baixadas:** as que você tirou ficam no cache e sobem quando a conexão voltar.
- **Lembretes com o app fechado:** dependem do servidor (push). Com o app aberto, o aviso local funciona offline.

As escritas feitas offline ficam com `dirty=1`, e os lembretes ficam na outbox. Tudo sobe sozinho quando a conexão volta.

## Limitações de PWA

- **Passos:** um PWA não acessa o Health Connect ou o Google Fit. Os passos são digitados à mão, e a interface `HealthSource` já está pronta para uma fonte nativa no futuro.
- **Widget na tela inicial:** não existe para PWA. No lugar, há 4 atalhos no ícone (pressione e segure o ícone): + Refeição, + Água, + Treino e + Compromisso.
- **Push no iOS:** só funciona com o app instalado na tela de início (iOS 16.4 ou mais novo).
- **Atraso das notificações:** o cron roda de minuto em minuto, então uma notificação pode chegar até cerca de 1 minuto atrasada. Notificações com mais de 30 minutos de atraso são descartadas.
- **Lanterna no leitor de código de barras:** depende de o aparelho expor `torch`. Em muitos aparelhos não aparece.

## Desvios da especificação (e por quê)

1. **`synced_at` em todas as tabelas, carimbado pelo trigger no servidor:**
   - O pull usa `synced_at > último pull` em vez de `updated_at`.
   - Com `updated_at`, um aparelho com o relógio atrasado poderia gravar mudanças que os outros nunca puxariam.
   - O `updated_at` continua decidindo os conflitos (vence o mais novo), no cliente e no trigger.
2. **`npm:web-push` na Edge Function** em vez de implementar a criptografia do Web Push na mão. É a biblioteca de referência e roda no Deno.
3. **`AgendaEvent` em vez de `Event`:** evita colidir com o tipo `Event` do DOM.
4. **Fotos fora do registro:**
   - Os registros guardam só `{path}`, e os blobs ficam em `db.photoCache`: as pendentes até subirem, as demais num cache LRU de 200 MB.
   - Isso evita sincronizar e indexar blobs, e deixa o backup e o sync independentes.
5. **Passos só locais:** ficam em `settings` (`steps:YYYY-MM-DD`) e não sobem para o Supabase, porque são um dado provisório até existir uma fonte nativa.
6. **Tabela `reminders` e outbox:** os lembretes são materializados no servidor para o cron enviar. A outbox garante que um compromisso criado offline também agenda o lembrete quando a conexão voltar.
7. **Rotas carregadas sob demanda:** o bundle inicial caiu de cerca de 777 kB para cerca de 126 kB (40 kB gzip), o que ajuda no Lighthouse e na abertura no celular.

## Estado do Supabase deste projeto

| Item | Situação |
|---|---|
| Migrations 0001 a 0003 (tabelas, RLS, Storage) e seed com 40 alimentos e 44 exercícios | Aplicadas |
| Leitura sem login | Bloqueada pelo RLS (resposta 42501) |
| 0004 (cron) | **Pendente.** Precisa da function publicada e dos segredos no Vault. Veja `SUPABASE_SETUP.md`, seção 7. |
| 0005 (realtime) | **Pendente.** Pode ser rodada a qualquer momento. |

**Segurança:** troque a senha do banco em **Project Settings → Database → Reset database password**. Ela foi compartilhada durante a configuração.

## Testes

| Arquivo | O que cobre |
|---|---|
| `calories.test.ts` | Mifflin-St Jeor, TDEE, metas, MET e balanço |
| `recurrence.test.ts` | Ocorrências diárias, semanais e mensais, e fim de mês |
| `repos.test.ts` | CRUD, desfazer, soft delete e copiar dia |
| `backup.test.ts` | Exportar e importar com fotos |
| `sync.test.ts` | Push, pull, conflitos, exclusões, fotos e outbox, com um remote falso |
| `flows.test.tsx` | Onboarding, refeição e card de calorias do Início |
| `supabase/tests/rls.sql` | pgTAP: um usuário não lê nem grava dados de outro |
