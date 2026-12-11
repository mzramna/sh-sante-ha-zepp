# CLAUDE.md — sh-sante-ha-zepp (Home Assistant para Zepp OS)

Leia também `docs/agentic/status.md` (estado do projeto), o `HANDOFF.md` da branch (se houver) e `README.md`.

## Regras gerais
- Responder ao usuário em **português (PT-BR)**.
- **Nunca** commitar/pushar em `main`: sempre branch `feat/...` + PR; a pipeline (`verify`, `precompile (API 1.0/3.6/4.0)`) precisa passar. Ver "Fluxo de trabalho com agentes" abaixo.
- Toda feature pedida vale para **todos os builds**: modern **e** `legacy/`. Se não der para portar, dizer explicitamente.
- Não mostrar segredos (token do HA) inteiros em nenhuma tela: use `maskSecret`/`maskToken` (só últimos 4).

## Fluxo de trabalho com agentes
- Antes de começar: `git pull` na `main`.
- **Uma feature por branch** (`feat/<nome>`), sempre desenvolvida num **git worktree** próprio (`git worktree add ../sh-sante-ha-zepp-wt/<nome> -b feat/<nome> <base>`); nunca misture features numa branch.
- Toda branch tem um **`HANDOFF.md` próprio** na raiz descrevendo o que deve ser feito nela (objetivo, arquivos, escopo modern/legacy, critérios de aceite, estado atual). Atualize-o conforme o trabalho avança.
- Ao abrir o PR para a `main`, o `HANDOFF.md` da branch é **excluído** (commit final da branch remove o arquivo), para que não chegue à `main` no merge.
- **Code review obrigatório antes de aprovar/abrir o PR**: sempre feito por subagente **Opus**, que lê o diff completo da branch e o código conectado. Problemas encontrados voltam para o implementador e o review é refeito até não sobrar achado relevante.
- **Todas as etapas são feitas por subagentes**, cada um consultando um advisor Opus quando houver dúvida de decisão:
  - **Planejamento** (dividir features, desenhar a solução, revisar antes do PR): **Opus**.
  - **Leitura de dados, pesquisa e implementação leve** (docs, ajustes pequenos, i18n, testes simples): **Haiku**.
  - **Implementação complexa** (lógica nova, telas, porte para `legacy/`, protocolo): **Sonnet**.
- **Um workflow por branch**: cada branch é tocada por um workflow de múltiplos subagentes próprio (implementar → code review Opus em loop com correções → remover `HANDOFF.md` → push → PR). Branches/worktrees são **independentes até o merge**: nenhuma é criada a partir de outra branch de feature nem espera por ela; quando duas precisam da mesma peça (ex.: um método do app-side), ambas implementam com o **mesmo contrato** e o conflito é resolvido no rebase/merge.

## Estrutura
| Caminho | Papel |
|---|---|
| `page/**` | Telas do relógio (modern, `@zos/*`, API 3.x/4.0) |
| `app-side/**` | Side service no celular (fala com o HA, repassa ao relógio) |
| `app-service/**` | Serviços em background no relógio |
| `setting/index.js`, `setting/logic.js` | Página de configurações no app Zepp do celular (modern); lógica pura em `logic.js` (testável) |
| `utils/direct-http.js` | Requisição direta relógio→HA via Wi-Fi (fallback: celular) |
| `shared/` | Protocolo e validação comuns |
| `legacy/` | App completo e independente para **API 1.0** (`configVersion v2`, hmUI/hmApp globais). Copiado inteiro no build 1.0 |
| `build.config.js` | Perfis por API (`1.0` legacy, `3.6`, `4.0` modern); flags de feature |
| `scripts/build.js` | Gera `app.json` (não versionado) a partir de `app.template.json` e roda `zeus build` por perfil; saída em `dist/` |
| `test/` | `node --test`; helpers em `test/helpers/watch.js` (importa cada módulo uma vez e re-registra) |

## Comandos
```bash
npm test                         # testes + cobertura
npm run check                    # tsc via JSDoc (anote @param em funções novas)
node scripts/build.js --api 3.6  # um perfil
node scripts/build.js --api all  # todos (legacy + modern)
```

## Convenções de implementação
- **Configurações (Zepp settings API)**: `AppSettingsPage({ build(props) })`, componentes `View/Section/Text/TextInput/Toggle/Button/Select`. A página reconstrói a cada `settingsStorage.setItem`; use isso para abas/filtros/paginação (guardar estado em chaves como `settingsActiveTab`, `filter`, `entityTypeFilter`, `filterFav`, `entityPage`). **Nunca** coloque `cond && X` em arrays de filhos — use `...(cond ? [X] : [])`.
- `TextInput` de segredo: `value` mascarado; no `onChange` ignore valor vazio ou igual à máscara.
- **Luzes**: modos derivados de `supported_color_modes` (`onoff`/`brightness`/`color_temp`/`hs|rgb|xy`); navegação por deslize lateral, toque fora dos controles e coroa.
- **Coroa**: modern `onDigitalCrown/offDigitalCrown` (`@zos/interaction`); legacy `hmApp.registerSpinEvent`. A Zepp só aceita **um** listener de coroa e **um** de gesto por vez: chame `off*`/`unregister*` antes de registrar e libere em `onDestroy`. Grau positivo = anti-horário; use `utils/crown.js` (`crownDirection`: horário = aumenta/avança). Os mocks de teste modelam o listener único.
- **Gestos**: não intercepte o deslize para a direita quando não há para onde voltar internamente — deixe o sistema fazer "voltar".
- **Rota das requisições**: toda tela modern chama `requestOrDirect` (`utils/direct-http.js`); a escolha é `connectionMode` nas configurações (`phone` padrão, `watch`, `phone_first`, `watch_first`). `FEATURES.directWifi` só decide se a opção existe. As docs não têm HTTP no relógio: em `watch` sem Wi-Fi mostre erro i18n claro. URL/token só vão ao relógio nos modos com Wi-Fi. Impossível no legado.
- Testes: toda função nova com teste; manter cobertura de linhas/funções ~100%. **Testes não podem escrever na raiz do repositório** (`config/build.js` e `app.json` são gerados por `prepareRoot`): use `--root`/`root` com um diretório temporário. O legado tem base própria em `test/helpers/legacy.js` (`installHm`, `openLegacy`).
- Texto de interface no relógio: **sem emoji** (a fonte não tem os glifos); use texto traduzido.

## Emulador
O emulador estendido (`/home/mzramna/Documentos/zeppos-mcp-emulator`, repo `mzramna/ZeppPlayer`) roda as suítes E2E deste app (`npm test` lá) e expõe ferramentas MCP (`emulator_load_app`, `emulator_get_screen`, `emulator_click`, ...).
