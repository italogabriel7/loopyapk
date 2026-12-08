# Artes do mascote Loopy — PENDENTES

O componente `src/components/brand/Mascot.tsx` procura `/mascot/{estado}.webp` (e `@2x` em telas 2x).
Enquanto um arquivo não existir, ele usa `feliz.webp` e, sem esse, o símbolo de infinito.

## Como entregar cada arte

- **Dois arquivos por estado, ambos obrigatórios:** `{estado}.webp` (512 × 512) e `{estado}@2x.webp` (1024 × 1024).
  O componente usa `srcset`: em celulares com tela 2x ele pede o `@2x`. Se esse arquivo faltar, cai
  para `feliz` ou para o infinito, mesmo com o `{estado}.webp` presente.
- **Fundo transparente** de verdade, PNG ou WebP como fonte; converta para WebP (qualidade ~88).
- **Enquadramento igual em todos:** corpo inteiro, centralizado, mesma escala, **~10% de margem**.
  O que importa é usar a mesma margem em todos os estados, para o personagem não mudar de tamanho entre telas.
- **Sem sombra no chão.** O app **não** desenha sombra (só a flutuação de ±3px); uma sombra embutida
  ficaria errada sobre os cards escuros.
- Mesmo personagem do `design/brand/mascote-original.png`: visor preto, olhos luminosos, capuz claro com
  orelhinhas, fones roxos e símbolo de infinito.
- Depois de copiar os arquivos, **adicione o estado em `AVAILABLE_MASCOTS`** (`src/components/brand/mascotAssets.ts`).

## Estados

| Arquivo | Estado | Onde aparece hoje |
|---|---|---|
| `feliz.webp` | feliz (padrão e fallback) | fallback de todos os estados; boas-vindas e cabeçalho do Início depois da troca dos provisórios (ver abaixo) |
| `conquista.webp` | comemorando | fim do treino (e recorde), Retrospectiva, meta batida no Início |
| `comendo.webp` | comendo | dica da Comida com o dia vazio |
| `treinando.webp` | treinando | Treino sem ficha / sem treino no dia |
| `planejando.webp` | planejando | Agenda vazia |
| `focado.webp` | focado | Notas vazias |
| `hidratando.webp` | bebendo água | toast de meta de água batida |
| `sonolento.webp` | com sono | cabeçalho do Início depois das 22h (a tela de erro ainda **não** usa mascote) |
| `dormindo.webp` | dormindo | **ainda não usado** em nenhuma tela |
| `motivado.webp` | animado | **ainda não usado** em nenhuma tela |
| `concluido.webp` | tudo concluído | **ainda não usado** em nenhuma tela |

Os três últimos podem ser gerados para completar a coleção, mas só aparecem depois de ligados no código.

## Recortes provisórios (boas-vindas e cabeçalho do Início)

`public/mascot/provisorio/` tem recortes gerados por `npm run icons` a partir das artes conceito.
Essas duas telas usam `MascotHero` e `MascotPortrait` (`MascotProvisional.tsx`), **não** `<Mascot />`:
colocar `feliz.webp` aqui não muda nada nelas. Quando as artes finais chegarem, troque esses
componentes por `<Mascot />` e apague a pasta.

O cabeçalho do Início mostra só o **rosto num círculo de 56px**; o corpo inteiro nesse tamanho fica
minúsculo. Para ele, gere também uma versão busto/rosto de frente (`feliz` e `sonolento`), por exemplo a
partir do prompt do ícone (cabeça, capuz e fones).
