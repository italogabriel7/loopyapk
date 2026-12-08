# Loopy

App pessoal de rotina, em português e com tema escuro, que funciona sem internet. Ele reúne comida, água, treino, agenda com lembretes, notas, rotina semanal, marmitas, lista de compras e progresso. É um **PWA**: instala pelo navegador e roda offline. Quando há conexão, sincroniza com o Supabase.

## Funcionalidades

- **Início:** painel do dia com calorias (consumido, gasto e restante), macros, água, passos, treino, semana, próximos compromissos e notas fixadas.
- **Comida:** refeições por dia, busca com recentes e favoritos (+ de 1 toque com a última porção), "repetir de ontem" por refeição, alimento próprio, leitor de código de barras (com Open Food Facts), fotos e "copiar dia".
- **Água:** copos configuráveis e meta calculada pelo peso.
- **Treino:** rotina semanal de fichas, sessão com peso/reps da última vez, descanso automático, tela sempre acesa, recordes (Epley) com comemoração e histórico de carga por exercício.
- **Agenda:** calendário, recorrência e lembretes por push com os botões "Concluir" e "Adiar 10 min".
- **Notas:** cores, fixar, checklist e salvamento automático.
- **Rotina:** timeline semanal com blocos e lembretes.
- **Marmitas e compras:** receitas com nutrientes por porção e lista de compras gerada a partir delas.
- **Progresso:** peso e medidas com gráfico.
- **IA (precisa do Supabase):** foto do prato → alimentos e porções (TACO) para revisar antes de salvar; nota ou compromisso por voz; assistente que responde sobre seus dados; "o que eu como?" com o que falta no dia; resumo semanal no domingo.
- **Engajamento:** mascote Loopy (muda com o dia e evolui com a sequência), hábitos com grade anual e pomodoro, sequência de dias com meta batida, desafios com amigos (convite por link, progresso ao vivo) e retrospectiva do mês para compartilhar.
- **Corpo:** média de 7 dias do peso, check-in matinal (energia e sono) e fotos de progresso num bucket privado, comparadas por mês.
- **Atalhos:** `/?add=agua250`, `/?add=agua500`, `/?start=treino`, `/?open=foto` (Siri, tela de bloqueio). A página **Atalhos** tem os links prontos.
- **Extras:** meta de água sobe em dia quente (Open-Meteo, com consentimento de localização), importar/assinar agenda `.ics`, lembretes de água e do treino do dia.
- **Configurações:** backup em JSON (com fotos), status do sync, notificações e "apagar tudo".

Todo item pode ser criado, editado e excluído. A exclusão pode ser desfeita.

## Stack

| Parte | Tecnologia |
|---|---|
| App | React 18, TypeScript (strict), Vite 5, React Router 6 e CSS Modules |
| Dados locais | Dexie 4 (IndexedDB). A interface lê só daqui. |
| Servidor | Supabase: Postgres com RLS, Auth, Storage, Realtime e Edge Function |
| PWA | vite-plugin-pwa (injectManifest) e Workbox |
| Push | Web Push, enviado pela Edge Function `send-reminders` que o pg_cron chama a cada minuto |
| IA | Edge Functions com o SDK da Anthropic (Claude). A chave fica só em `supabase secrets`. |
| Testes | Vitest, Testing Library e fake-indexeddb |

## Rodando localmente

```bash
npm install
cp .env.example .env    # preencha com os dados do seu projeto Supabase
npm run dev             # http://localhost:5173 (também abre pelo IP da rede no celular)
```

Sem o `.env` preenchido, o app funciona em **modo só local**, sem login e sem sincronização.

| Comando | O que faz |
|---|---|
| `npm run build` | Typecheck e build de produção em `dist/` |
| `npm test` | Testes |
| `npm run lint` | ESLint |
| `npm run icons` | Regera os ícones a partir de `public/icons/icon.svg` |
| `npm run seed:sql` | Regera `supabase/seed.sql` a partir de `src/db/seedData.ts` |
| `npm run seed:taco` | Gera `supabase/seed/taco.sql` a partir de `supabase/seed/taco.csv` |
| `npm run check:secrets` | Depois do build: falha se alguma chave secreta entrou em `dist/` |

### Variáveis de ambiente (`.env`)

| Variável | O que é |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto, no formato `https://SEU-REF.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Chave **pública** (anon ou publishable). Nunca use a `service_role`. |
| `VITE_VAPID_PUBLIC` | Chave pública VAPID. Se ficar vazia, o push fica desligado. |

## Supabase

As migrations ficam em `supabase/migrations/`:

| Migration | O que faz |
|---|---|
| `0001_schema.sql` | Tabelas |
| `0002_rls.sql` | Políticas de acesso (RLS) |
| `0003_storage.sql` | Bucket de fotos |
| `0004_cron.sql` | Agendamento dos lembretes |
| `0005_realtime.sql` | Atualização em tempo real entre aparelhos |
| `0006_fase2.sql` | Favoritos de alimentos e ficha usada em cada treino |
| `0007_ia.sql` | Fuso no perfil, limite diário de IA, tabela TACO, resumos semanais e o cron de domingo |
| `0008_fase4.sql` | Hábitos, check-in, fotos de progresso (bucket privado), desafios, localização e preferências do mascote no perfil, origem dos eventos (.ics) |

O passo a passo completo, incluindo o push e a IA, está em [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

## Deploy e celular

- **Hospedagem:** publique na Vercel (`vercel.json`) ou na Netlify (`public/_redirects`). Câmera, push e instalação precisam de **HTTPS**.
- **Instalar no Android:** no Chrome, toque em **⋮ → Instalar app**.
- **Gerar um APK:** veja [docs/APK_TWA.md](docs/APK_TWA.md).

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md): pastas, rotas, sync offline-first, fotos e lembretes.
- [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md): configurar o backend e o push.
- [docs/APK_TWA.md](docs/APK_TWA.md): empacotar como APK.
- [docs/RELATORIO_FINAL.md](docs/RELATORIO_FINAL.md): o que funciona offline, limitações de PWA e decisões técnicas.
