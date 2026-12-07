# Arquitetura do Loopy

> Documento vivo: é atualizado a cada etapa.

## Visão geral

```
React (telas) ──useLiveQuery──▶ Dexie (IndexedDB)  ◀── fonte de leitura da UI
      │                              ▲   │
      └── repos/*.ts ── grava ───────┘   │ dirty = 1
                                          ▼
                                 sync/syncEngine.ts ──push/pull──▶ Supabase (Postgres + RLS)
                                          │                         Storage (bucket photos)
                                          └── photoSync.ts ────────▶ Edge Function send-reminders ◀── pg_cron (1 min)
```

- **Offline-first:** as telas leem **sempre** do Dexie. Os repositórios gravam no Dexie com `dirty = 1`, e o `syncEngine` envia ao Supabase quando houver internet.
- **Conflito:** vence a escrita mais nova (last-write-wins por `updated_at`, que o cliente define). O servidor reforça a regra com um trigger.
- **Pull incremental:** pelo `synced_at`, que o servidor carimba (ver `docs/SUPABASE_SETUP.md`).

## Pastas

| Pasta | Papel |
|---|---|
| `src/styles` | tokens (seção 5.1), reset e classes globais (tipografia, `.card`, `.btn-primary`, `.input`) |
| `src/components` | componentes compartilhados (CSS Modules) |
| `src/features/*` | telas por área |
| `src/db` | schema Dexie, tipos, seed (`seedData.ts` é a fonte única, também do `supabase/seed.sql`) e backup |
| `src/repos` | CRUD sobre o Dexie (sempre `updatedAt` + `dirty`) |
| `src/sync` | outbox, push/pull, fotos e status |
| `src/domain` | cálculos puros (calorias, água, recorrência, datas) |
| `src/services` | integrações com o navegador (mídia, notificações, código de barras, saúde) |
| `src/sw.ts` | service worker (Workbox `injectManifest`): precache, fallback SPA, `NetworkOnly` para o Supabase e push |
| `supabase/` | migrations, seed, teste de RLS e Edge Functions |

## Rotas

As telas com BottomBar ficam dentro de `AppShell`:

- `/`, `/comida`, `/treino`, `/agenda`, `/notas`
- `/rotina`, `/marmitas`, `/compras`, `/progresso`, `/perfil`, `/configuracoes`

As telas cheias (sem BottomBar) são:

- `/boas-vindas`
- `/treino/fichas/:id`
- `/agenda/novo`, `/agenda/:id`
- `/notas/:id`
- `/marmitas/:id`

## Mapeamento Dexie ↔ Supabase

| Dexie (store) | Supabase (tabela) |
|---|---|
| profile | profiles (`id 'me'` ↔ `id = user_id`) |
| foods | foods |
| meals | meals |
| water | water_entries |
| exercises | exercises |
| workouts | workouts |
| templates | workout_templates |
| events | events |
| notes | notes |
| routine | routine_blocks |
| recipes | recipes |
| shopping | shopping_items |
| measurements | measurements |
| settings | `profiles.settings` (jsonb) |

- **Nomes de campos:** camelCase ↔ snake_case automático.
- **Fotos:** `photos: {path, blob?}[]` ↔ `photo_paths text[]`.
- **Campos que só existem no Dexie:** `dirty`.

> As fotos agora ficam fora do registro: o registro guarda só `{path}`, e o blob fica em `db.photoCache`. Detalhes abaixo.

## Sync (resumo)

A UI lê **só** do Dexie (`useLiveQuery`). Os repos gravam com `dirty=1` e `updatedAt=agora`.

O motor (`src/sync/syncEngine.ts`) roda nesta ordem:

1. **Outbox:** operações de lembrete (substituir, cancelar, inserir, confirmar envio).
2. **Fotos pendentes:** upload para o Storage, no caminho `{uid}/{tabela}/{id}/{uuid}.webp`.
3. **Push:** upsert em lotes de 100 de tudo que tem `dirty=1`.
4. **Pull:** busca `synced_at > último pull`. O `synced_at` é carimbado pelo trigger no servidor, então um relógio errado no aparelho não perde mudanças.

Regras:

- **Conflito:** vence o `updated_at` mais novo. A regra vale no cliente e também no trigger `loopy_before_write`, que ignora updates mais velhos.
- **Exclusão:** é soft delete com `deletedAt`. Nos 6 s em que o "Desfazer" está na tela, nada sobe. Depois que o servidor confirma, a linha local é apagada de vez.

O sync dispara:

- ao abrir o app;
- ao voltar a conexão;
- ao voltar para a aba;
- a cada 5 minutos;
- 2 s depois de cada escrita;
- quando chega um evento do Realtime (canal por usuário, com debounce de 1 s).

## Fotos

`db.photoCache` (`path`, `blob`, `lastAccess`, `pending`) guarda:

- as fotos tiradas offline, até subirem (`pending=1`);
- as fotos baixadas, num cache LRU de 200 MB. As pendentes nunca são descartadas.

O `usePhotoURL` busca a foto primeiro no cache e, se não achar, gera uma URL assinada no Storage.

## Lembretes

O fluxo vai do app até a notificação no aparelho:

- **App:** `services/notifications.ts` grava na tabela `reminders`, pela outbox.
- **Servidor:** o `pg_cron` chama a Edge Function `send-reminders` a cada minuto, e ela manda o Web Push.
- **Aparelho:** o `sw.ts` mostra a notificação.

Com o app aberto, `armLocalTimers` confere a cada 15 s e mostra o aviso sozinho. Isso funciona mesmo sem o push configurado.

O botão "voltar" do Android fecha primeiro os sheets e as sobreposições abertas. Quem cuida disso é o `components/backStack.ts`.

## Bundle

- **Rotas:** todas, menos o Início, são carregadas sob demanda (`lazy` em `src/router.tsx`).
- **Leitor de código de barras:** o `@zxing/browser` só carrega quando o leitor abre e o navegador não tem `BarcodeDetector`.
- **Chunks fixos:** `react`, `supabase` e `data` (Dexie e date-fns). Eles mudam pouco, então ficam em cache entre versões.
