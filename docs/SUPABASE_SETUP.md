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
