# Configurar o Supabase do Loopy

Este guia mostra como criar o projeto, rodar as migrations e o seed, e ligar o app.

As partes de **push** (VAPID, Edge Function e pg_cron) entram na etapa 10 e estão no fim deste arquivo.

> Não precisa instalar nada: o CLI roda com `npx supabase@latest`.
> Se não quiser usar o CLI, há o **Caminho B**, que é só colar SQL no painel.

---

## 1. Criar o projeto

1. Entre em <https://supabase.com/dashboard> e clique em **New project**.
2. Preencha:
   - **Name:** `loopy`
   - **Database password:** gere uma senha forte e **guarde-a**. O CLI pede essa senha.
   - **Region:** `South America (São Paulo)`
3. Espere o projeto ficar pronto (cerca de 2 minutos).

## 2. Copiar URL e chave pública para o `.env`

1. No painel, abra **Project Settings → API** (ou **Data API / API Keys**, dependendo da versão do painel).
2. Copie:
   - **Project URL**: `https://xxxx.supabase.co`
   - **anon public key**, ou a nova **publishable key** (`sb_publishable_...`). Qualquer uma das duas funciona.
3. Na pasta `loopy/`, copie `.env.example` para `.env` e preencha:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...   (ou sb_publishable_...)
VITE_VAPID_PUBLIC=               (fica vazio até a etapa 10)
```

> ⚠️ **Nunca** coloque a `service_role` key (ou `sb_secret_...`) no `.env` do front.
> Ela ignora o RLS. Ela só vai como secret da Edge Function (etapa 10).

## 3. Login por e-mail e senha

Em **Authentication → Sign In / Providers → Email**:

- Deixe **Email** ativado.
- **Confirm email:** pode desligar, já que o app é só seu. Se deixar ligado, confirme pelo link que chega no e-mail.

Em **Authentication → URL Configuration**:

- **Site URL:** a URL do deploy (ex.: `https://loopy.vercel.app`). Enquanto não houver deploy, use `http://localhost:5173`.
- **Redirect URLs:** adicione `http://localhost:5173/**`, a URL do túnel HTTPS que você usar e a do deploy. Isso faz o link de "Esqueci a senha" funcionar.

> 🔒 Depois de criar **a sua** conta pelo app (etapa 4), desligue novos cadastros em **Authentication → Sign In / Providers → "Allow new users to sign up"**.
> O RLS já isola os dados de cada conta, mas assim ninguém mais consegue criar conta no seu projeto.

## 4. Criar as tabelas, o RLS, o bucket e o seed

### Caminho A: CLI (recomendado)

No terminal, dentro de `loopy/`:

```bash
npx supabase@latest login                          # abre o navegador para autorizar
npx supabase@latest link --project-ref SEU_REF     # SEU_REF = o "xxxx" da URL; pede a senha do banco
npx supabase@latest db push --include-seed         # roda supabase/migrations/*.sql e supabase/seed.sql
```

Para conferir: `npx supabase@latest migration list` deve mostrar `0001`, `0002` e `0003` aplicadas no remoto.

### Caminho B: SQL Editor do painel

Em **SQL Editor → New query**, cole e rode **nesta ordem**, um arquivo por vez:

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_storage.sql`
4. `supabase/seed.sql`

> Se usar o Caminho B, não misture depois com `db push`: o CLI não sabe que essas migrations já rodaram.
> Para voltar ao CLI, rode `npx supabase@latest migration repair --status applied 0001 0002 0003`.

## 5. Conferir

- **Table Editor:** existem 15 tabelas (`profiles`, `foods`, `meals`, `water_entries`, `exercises`, `workouts`, `workout_templates`, `events`, `notes`, `routine_blocks`, `recipes`, `shopping_items`, `measurements`, `push_subscriptions`, `reminders`), todas com o selo **RLS enabled**.
- `foods` tem **40** linhas e `exercises` tem **44**, todas com `user_id` vazio (seed global).
- **Storage:** o bucket `photos` aparece como **Private**.
- **Advisors → Security Advisor:** nenhum alerta de "RLS disabled".

## 6. Teste de RLS (opcional, precisa de Docker)

```bash
npx supabase@latest start      # sobe o Supabase local (Docker)
npx supabase@latest db reset   # aplica as migrations e o seed no banco local
npx supabase@latest test db    # roda supabase/tests/rls.sql (pgTAP)
```

## Como os dados são organizados (resumo)

| Coluna | Quem define | Para quê |
|---|---|---|
| `id` | cliente (`crypto.randomUUID()`) | o mesmo id no Dexie e no Supabase |
| `user_id` | servidor (`default auth.uid()`) | RLS; não pode ser trocado depois |
| `updated_at` | **cliente**, a cada alteração | conflito: *last-write-wins*. O trigger ignora um `update` com `updated_at` mais antigo que o salvo |
| `deleted_at` | cliente | soft delete, que propaga a exclusão entre aparelhos |
| `synced_at` | **servidor** (trigger) | o pull busca `synced_at > último pull`. Assim, um relógio errado no celular não faz perder alterações |

> A spec previa o pull por `updated_at`. Eu acrescentei o `synced_at`, carimbado pelo servidor, para o sync não depender do relógio do aparelho.
> O índice `(user_id, updated_at)` também existe.

- **Fotos:** o caminho é `{user_id}/{tabela}/{id}/{uuid}.webp`, e o banco guarda só `photo_paths text[]` (no perfil, `photo_path`).
- **Perfil:** no Dexie a linha tem `id = 'me'`. No Supabase, `profiles.id = user_id`. O motor de sync (etapa 4) converte.
- **Seed:** a fonte única é `src/db/seedData.ts`. Para regenerar `supabase/seed.sql` depois de editar, rode `npm run seed:sql`.

---

## 7. Notificações push (lembretes da agenda e da rotina)

Sem estes passos o app funciona normalmente, mas os lembretes só aparecem **com o app aberto** (o app tem um aviso local de reserva que confere a cada 15 s).

### 7.1 Gerar as chaves VAPID (uma vez só)

```bash
npx web-push generate-vapid-keys
```

O comando mostra uma **Public Key** e uma **Private Key**.

- A chave **pública** vai no `.env`, em `VITE_VAPID_PUBLIC=...`. Ela pode ficar no front.
- A chave **privada** só vai para os secrets da function. Nunca coloque no `.env` nem no código.

### 7.2 Publicar a Edge Function

```bash
npx supabase@latest login
npx supabase@latest link --project-ref SEU-REF
npx supabase@latest secrets set   VAPID_PUBLIC=CHAVE_PUBLICA   VAPID_PRIVATE=CHAVE_PRIVADA   VAPID_SUBJECT=mailto:voce@exemplo.com   CRON_SECRET=UM-SEGREDO-LONGO-ALEATORIO
npx supabase@latest functions deploy send-reminders
```

Para gerar o `CRON_SECRET`, use, por exemplo, `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"`.

A function está com `verify_jwt = false` (em `supabase/config.toml`) porque quem a chama é o `pg_cron`. Ela recusa qualquer chamada sem `Authorization: Bearer <CRON_SECRET>`.

### 7.3 Agendar o envio a cada minuto (pg_cron + pg_net)

1. Em **Database → Extensions**, ative `pg_cron` e `pg_net`.
2. No **SQL Editor**, crie os dois segredos no Vault. Use o **mesmo** `CRON_SECRET` do passo anterior:

   ```sql
   select vault.create_secret('https://SEU-REF.supabase.co', 'project_url');
   select vault.create_secret('UM-SEGREDO-LONGO-ALEATORIO', 'cron_secret');
   ```

3. Rode `supabase/migrations/0004_cron.sql`, colando no SQL Editor ou com `npx supabase@latest db push`.
4. Rode `supabase/migrations/0005_realtime.sql`. É ele que faz outro aparelho receber as mudanças na hora.
5. Rode `supabase/migrations/0006_fase2.sql` (favoritos de alimentos e `workouts.template_id`). **Sem ela o sync da versão nova falha**, porque o app envia essas colunas e a tabela `food_favorites`.

### 7.4 Conferir

- No app, abra **Configurações → Notificações**, ative e toque em **Testar**.
- Crie um compromisso para daqui a 3 minutos, com lembrete "na hora", e feche o app. A notificação deve chegar com os botões **Concluir** e **Adiar 10 min**.
- No painel, **Edge Functions → send-reminders → Logs** mostra cada execução, e a query `select * from cron.job_run_details order by start_time desc limit 5;` mostra as últimas rodadas do cron.

### Como funciona

1. O app grava na tabela `reminders` os próximos disparos de cada compromisso e bloco de rotina. Isso passa pela fila do sync, então funciona offline e sobe quando a conexão volta.
2. A cada minuto, o `pg_cron` chama a `send-reminders`.
3. A function pega os lembretes vencidos e ainda não enviados e manda o push para cada inscrição do usuário.
   - Lembretes com mais de 30 minutos de atraso são descartados.
   - Inscrições que respondem 404 ou 410 são apagadas.
4. O service worker mostra a notificação.
   - **Concluir** marca o compromisso como feito.
   - **Adiar 10 min** cria um novo lembrete.

## 8. IA (foto do prato, voz, assistente, sugestões e resumo semanal)

Tudo roda em Edge Functions. O app só manda o JWT do usuário; **nenhuma chave de IA vai para o front**.

### 8.1 Migração

Rode `supabase/migrations/0007_ia.sql` (SQL Editor ou `npx supabase@latest db push`). Ela cria:

- `profiles.timezone` (o app preenche com o fuso do aparelho);
- `ai_usage`: contador diário por usuário. O usuário só **lê** a própria linha; quem incrementa é a função `ai_usage_take`, chamada pelas Edge Functions com a service role. Assim ninguém zera o próprio limite;
- `taco_foods` e a busca `taco_search` (sem acento, por similaridade);
- `weekly_summaries` (RLS do dono) e o cron `weekly-summary`, domingo 19:00 de Fortaleza (`0 22 * * 0` em UTC). Usa os mesmos segredos do Vault do passo 7.3 (`project_url` e `cron_secret`).

### 8.2 Tabela TACO

1. Coloque o CSV da TACO em `supabase/seed/taco.csv`. O script aceita `;` ou `,`, decimais com vírgula e `Tr`/`NA` (viram 0). Precisa das colunas de nome, energia (kcal), proteína, carboidrato e lipídeos.
2. `npm run seed:taco` gera `supabase/seed/taco.sql`.
3. Rode esse SQL no SQL Editor (pode rodar de novo: ele atualiza as linhas).

Sem a TACO a foto continua funcionando, mas todos os itens saem como "Valores estimados pela IA".

### 8.3 Secrets e deploy

```bash
npx supabase@latest secrets set ANTHROPIC_API_KEY=sk-ant-...      # obrigatório
npx supabase@latest secrets set AI_MODEL=claude-opus-5-5           # opcional (padrão)
npx supabase@latest secrets set AI_DAILY_LIMIT=30                  # opcional (padrão 30 por usuário/dia)
# voz: qualquer serviço compatível com POST /audio/transcriptions (formato OpenAI)
npx supabase@latest secrets set TRANSCRIBE_URL=https://.../v1/audio/transcriptions TRANSCRIBE_API_KEY=... TRANSCRIBE_MODEL=whisper-1

npx supabase@latest functions deploy analyze-food-photo voice-note ask-data suggest-food weekly-summary
```

- Sem `TRANSCRIBE_*`, a gravação de voz responde "transcrição não configurada", mas o campo "Ou digite aqui" funciona.
- `weekly-summary` usa `verify_jwt = false` (é chamada pelo cron) e exige `Authorization: Bearer <CRON_SECRET>`. O push do resumo usa as mesmas chaves VAPID do passo 7.
- As chamadas ao Claude usam *structured outputs* (JSON validado de novo com zod, 1 nova tentativa) e o *fallback* do servidor (`fallbacks: 'default'`): se o modelo recusar, a API tenta o modelo reserva recomendado.

### 8.4 Limite diário

Cada chamada de IA conta 1 em `ai_usage` (no dia do fuso do usuário). Passou de `AI_DAILY_LIMIT`, a função responde **429** e o app mostra "Você usou as N análises de IA de hoje. Amanhã tem mais." O resumo semanal não conta.

### 8.5 Conferir

- `npm run build && npm run check:secrets` deve terminar com "OK: nenhum segredo".
- **Comida → Adicionar → câmera**: tire a foto e, em poucos segundos, aparece a lista para revisar.
- **Agenda → microfone**: diga "Dentista quinta às 15h". Aparece o card "Criar compromisso?" com quinta, 15:00.
- **Início → … → Assistente**: "quanta proteína comi ontem?" deve bater com o total do dia na tela Comida.
- Para testar o 429: `secrets set AI_DAILY_LIMIT=1`, use a IA duas vezes e volte o valor.

## 9. Fase 4 (hábitos, corpo, desafios, clima, agenda .ics)

### 9.1 Migração e deploy

Rode `supabase/migrations/0008_fase4.sql` e publique as duas funções novas:

```bash
npx supabase@latest functions deploy water-goal ics-sync
```

Nenhuma precisa de secret novo. A Open-Meteo é gratuita e não usa chave.

### 9.2 O que a migração cria

- **Tabelas sincronizadas** (soft delete + `synced_at`, RLS do dono, Realtime): `habits`, `habit_logs`, `checkins`, `progress_photos`.
- **Sem duplicar o que já existia:** o peso continua em `measurements.weight_kg` (não existe `body_weight`) e a água em `water_entries`.
- **`profiles`:** `lat`, `lon` (2 casas, ~1 km, só depois do consentimento), `mascot_enabled`, `animations_enabled`.
- **`events`:** `source` (`manual`/`voice`/`ics`) e `ics_uid`, para reimportar sem duplicar.
- **Bucket privado `progress-photos`:** política só do dono, pasta `{user_id}/progress_photos/...`. Não há URL pública. O app baixa com o JWT de quem é dono.
- **Desafios** (`challenges`, `challenge_members`), que ficam fora do sync offline porque são compartilhados:
  - o membro só vê os desafios em que participa;
  - entrar em um desafio alheio só é possível pelo convite (`join_challenge(código, nome)`);
  - cada um só altera a própria linha de progresso, e só o dono altera ou apaga o desafio;
  - os outros membros veem apenas o primeiro nome e o progresso.

### 9.3 Como funcionam

- **`water-goal`:** lê `lat`/`lon` do perfil, consulta a máxima do dia e devolve o bônus (≥ 32 °C: +500 ml; ≥ 35 °C: +750 ml). O app chama 1 vez por dia. Sem localização, a meta é fixa.
- **`ics-sync`:** baixa uma agenda assinada (https/webcal, até 2 MB, sem redirecionar, bloqueando endereços internos) e devolve o texto. A leitura e a gravação dos eventos acontecem no aparelho, que chama a função a cada 6 h por link enquanto o app está aberto. Os eventos sobem pelo sync normal.
- **Lembretes de água e do treino do dia:** usam a tabela `reminders` e a `send-reminders` que já existiam. Os ids fixos são `…a001` (água) e `…a002` (treino).

### 9.4 Conferir

- `npx supabase test db` roda `supabase/tests/rls_fase4.sql`: um segundo usuário não lê nem altera os dados do primeiro, e quem está fora do desafio não vê nada.
- Abra `/?add=agua500`: registra 500 ml e mostra o "Desfazer".
- Configurações → **Água pelo clima** → "Usar minha localização". Em dia quente, o card de água mostra "+500 ml (dia quente)".
