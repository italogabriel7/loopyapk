# Artes do mascote Loopy — PENDENTES

O componente `src/components/brand/Mascot.tsx` procura `/mascot/{estado}.webp`.
Enquanto um arquivo não existir, ele usa `feliz.webp` e, sem esse, o símbolo de infinito.

## Como entregar cada arte

- 512 × 512 px, **fundo transparente**, personagem centralizado com ~6% de margem.
- Dois arquivos por estado: `{estado}.webp` (512) e `{estado}@2x.webp` (1024). PNG também serve como fonte; converta para WebP (qualidade ~88).
- Mesmo personagem do `design/brand/mascote-original.png`: visor preto, olhos luminosos, capuz claro com orelhinhas, fones roxos e símbolo de infinito.
- Depois de copiar os arquivos, **adicione o estado em `AVAILABLE_MASCOTS`** (`src/components/brand/mascotAssets.ts`).

## Estados necessários

| Arquivo | Estado | Onde aparece |
|---|---|---|
| `feliz.webp` | feliz (padrão e fallback) | boas-vindas, cabeçalho do Início, celebração de sequência |
| `sonolento.webp` | com sono | cabeçalho do Início depois das 22h, erro de rede |
| `comendo.webp` | comendo | dica da Comida com o dia vazio |
| `treinando.webp` | treinando | Treino sem ficha |
| `planejando.webp` | planejando | Agenda vazia |
| `focado.webp` | focado | Notas vazias |
| `hidratando.webp` | bebendo água | toast de meta de água batida, lembrete de beber água |
| `conquista.webp` | comemorando | fim do treino, recorde, marco de sequência |
| `dormindo.webp` | dormindo | reservado (sono) |
| `motivado.webp` | animado | reservado |
| `concluido.webp` | tudo concluído | reservado |

## Recortes provisórios

`public/mascot/provisorio/` tem recortes gerados por `npm run icons` a partir das artes conceito.
Eles só aparecem nas boas-vindas e no cabeçalho do Início. Quando as artes finais chegarem,
troque `MascotPortrait`/`MascotHero` por `<Mascot />` e apague a pasta.
