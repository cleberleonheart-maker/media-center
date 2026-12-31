# Nexa · Ideias para depois

> Lista de melhorias futuras (não implementadas ainda).
>
> **Auditoria de 31/12/2026 (código real, v31):** o app tem 222 funções em `app.js`
> (255 KB, mais as variantes `app.es2015.iife.js`/`app.esnext.js`), navegação por views
> (Home / Filmes / Séries / Música / Lista / Fila / Drive / Local / Histórico /
> Originais / Novidades / Estatísticas), perfis, estatísticas de tempo assistido
> (`trackWatchTime`/`flushWatchTime`/`topWatchedItems`), filtros avançados, integração
> com Google Drive (inclusive `srtToVtt` no cliente) e o servidor local Python com OMDb
> (enriquecimento com candidatos), OpenSubtitles (busca/download/upload),
> transcodificação, cache de arte, scan incremental por assinatura de diretório e
> parsing de ID3 próprio (com capa embutida).
>
> Continua valendo a regra: **o checkbox deste arquivo não é fonte da verdade — sempre
> confira o código antes de implementar** (já aconteceu no Pulsa de itens marcados como
> "a fazer" estarem prontos no código).

## Já existe (não reinventar)

- [x] Perfis de usuário, fila de reprodução, estatísticas de tempo assistido, histórico
- [x] Busca com histórico (`getSearchHistory`/`renderSearchHistory`) e filtros avançados
- [x] Google Drive: pastas, vídeos, legendas (`findDriveSubtitles`) e conversão SRT→VTT no cliente
- [x] OMDb: enriquecimento com seleção manual de candidatos (`/omdb/candidates`, `/omdb/choose`)
- [x] OpenSubtitles: busca, download, upload e configurações (`/subtitle/*`)
- [x] Transcodificação (`/transcode`), cache/proxy de arte (`/art`, `/art-cache`)
- [x] Scan incremental por assinatura de diretório (`load_dir_signatures`/`save_dir_signatures`)
- [x] Tema automático por horário, hero "Continue assistindo", animação de entrada nos cards
- [x] PWA instalável (`manifest.json`, service worker, botão de instalação)

## Recomendadas primeiro

- [ ] **1. "Onde eu assisto isso?"** — um título do catálogo (OMDb: Filmes/Séries/
  Originais/Novidades) cruza com as SUAS fontes e responde: está no **Local**
  (`/api/local/library`, já escaneado), está no **Drive** (lista de arquivos já existe),
  está nos dois, ou não está em lugar nenhum — com atalho para tocar onde existe. A dor
  é real de quem guarda o mesmo filme em três lugares. *Parte pura testável:* o
  casamento (normalização de título, ano, temporada/episódio) — `smoke.js`/
  `test_server.py`; as consultas (OMDb, biblioteca, Drive) já existem.

- [x] **2. Backup e restauração** (implementado em 31/12/2026) — "Preferências" ganhou a
  seção **"Seus dados"**: **Exportar backup** (baixa `nexa-backup-AAAA-MM-DD.json`) e
  **Restaurar backup…** (seletor de arquivo). O arquivo leva **só dados de usuário**:
  perfis (list, liked, progress, queue), estatísticas **por perfil**, histórico de busca
  e preferências (filtros, qualidade, autoplay, boost, velocidade, tema). Conexões de
  Drive/Local **ficam fora de propósito** — pasta, cache, sync e endereço do servidor são
  da máquina, e religar leva meia dúzia de toques. *Núcleo puro coberto no smoke.js*
  (`buildNexaBackup`/`parseNexaBackup`/`mergeNexaBackup`/`applyNexaBackup` — 7 checks
  novos, incluindo o cenário Chromebook de perda total → restauração): o parse
  **normaliza com as mesmas funções do load do app** (`normalizeProfile`/
  `normalizeStats`/`normalizeAdvancedFilters`), então backup corrompido ou escrito à mão
  vira dado padrão, nunca crash; a restauração é **união** — list/liked juntam por id,
  progress mantém o mais avançado, estatísticas usam o máximo por chave (reimportar o
  mesmo arquivo **não dobra contagem**), histórico/busca deduplicam; **fila e perfil
  ativo ficam onde estão** — restaurar não troca de perfil nem mexe no que está tocando;
  merge de perfil existente preserva a identidade local (nome, cor, PIN, kids). O apply
  re-renderiza tema, painéis de preferências, perfis, fila e a view atual. *Limites
  honestos:* o arquivo é texto legível e inclui o PIN do infantil (a interface avisa
  para guardar como sensível); a chave da API do Drive **não** vai no arquivo (é
  conexão); preferências do arquivo são aplicadas na restauração (o relatório diz isso).

- [ ] **3. Legendas automáticas** — toca um vídeo sem legenda → o servidor busca no
  OpenSubtitles (`/subtitle/search` já existe), escolhe o melhor match (idioma do
  perfil, `hearing_impaired`, tamanho/fps) e baixa (`/subtitle/download` já existe),
  carregando como VTT no player — que já sabe consumir SRT (`srtToVtt` no caminho do
  Drive). Botão "Buscar legendas" sempre disponível no player, não só no automático.
  *Parte pura testável:* a escolha do match (ordem de prioridade por idioma).

## Más fortes (escopo médio)

- [ ] **4. Nexa Replay** — Wrapped de fim de ano com dados que **já existem**
  (`trackWatchTime`/`topWatchedItems`/`loadStats`): top 10 do ano, horas totais, gênero
  e década campeãs, primeira título assistida, "maratona de X num dia". Cartão em
  canvas para compartilhar (o padrão do `ShareCard` do Pulsa). *Parte pura testável:*
  os rankings e resumos.

- [ ] **5. Próximo episódio automático (séries)** — terminou o episódio: "Próximo em
  5…" com contador, pular e cancelar, mostrando título e SxxEyy. **Investigar antes:**
  `playNextQueued`/`queueFromView` podem já fazer metade — o checkbox não é fonte da
  verdade. *Parte pura testável:* a máquina de estados do contador.

- [ ] **6. Duplicatas da biblioteca local** — o `local_library.py` já computa e guarda
  assinatura por diretório (`_file_signature`): uma visão "Duplicatas" agrupa arquivos
  idênticos (mesmo tamanho + assinatura compatível) espalhados pelas pastas, mostra qual
  é a canônica (mais antiga? caminho mais curto?) e oferece remoção em lote — para isso
  o servidor precisa de um endpoint de remoção de mídia (hoje não existe). *Parte pura
  testável:* o agrupamento e a escolha da canônica.

- [ ] **7. Busca unificada** — um campo só buscando em Filmes + Séries + Listas +
  Histórico + Local + Drive, com chips por tipo (o padrão do `SearchActivity` do Pulsa,
  que funciona muito bem). O histórico de busca já existe; falta a varredura conjunta e
  a ordenação por tipo. *Parte pura testável:* o ranking por tipo.

- [ ] **8. "Episódio novo" nas séries assistidas** — na abertura, checar no OMDb as
  séries que têm histórico de exibição e marcar "novo episódio!" na Home/Séries.
  **Limite honesto:** a chave gratuita do OMDb dá 1000 requisições/dia — cache por
  série (como o `art-cache`), checar só séries com atividade recente e um teto de
  consultas por dia. *Parte pura testável:* o que checar, o cache e o rate.

## Engenharia

- [ ] **9. Fatias no `app.js`** — 222 funções e 255 KB num arquivo só.
  **Mistério das variantes resolvido (31/12/2026):** `app.js` é **a fonte de verdade** —
  o `index.html` só carrega ele e todo commit de feature o altera. `app.es2015.iife.js`
  está no `.gitignore` (artefato de build do esbuild de alguma sessão, velho: 5
  ocorrências das funções-chave contra 11 do `app.js`); `app.esnext.js` é **fóssil da
  v28** (commitado uma única vez em `c65c58c`, nunca mais tocado, não carregado por
  ninguém). Não há passo de build no repo — as variantes são ruído, não pipeline. O que
  sobra: (1) decidir o destino das duas variantes mortas (arquivar ou remover — é
  limpeza, não risco); (2) fatiar o `app.js` por domínio (catálogo, fila, estatísticas,
  perfis, Drive, local, player, backup) sem mudar comportamento, com `npm run check` +
  `smoke.js` como guardas. Fazer **antes** da próxima feature grande (a 1?), não depois.
