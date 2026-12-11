# Estado do projeto

Estado em 2026-12-08. O PR #3 (moderno) é a base do PR #4 (legado e correções); o que falta está no fim.

## Pedidos do usuário (em ordem)
1. Tela de luz com **deslize lateral** entre modos: potência/brilho → temperatura de cor → cor, mostrando só os modos que a entidade suporta (`supported_color_modes` do HA). Tocar fora do botão on/off ou dos controles = ir para o próximo modo (mesmo efeito do deslize).
2. Suporte à **coroa digital**.
3. **Wi-Fi direto**: se o relógio tem Wi-Fi, requisições (comandos, sync, notificações, leitura de estados) vão do relógio direto ao HA; o celular é fallback.
4. **Painel de energia**.
5. Configurações no celular: **abas** (Acesso / Favoritos / Entidades / Áreas / Energia), **filtros** funcionando (texto, tipo Interativas/Sensores/Todas, só favoritos, paginação) e **token mascarado** (só os 4 últimos caracteres; nunca o token inteiro; o campo não pode estourar a largura).

## Problema relatado pelo usuário após instalar
> "nenhum dos ajustes que eu pedi no homeassistant foi feito" / "as entidades não estão sendo filtradas, não tenho páginas diferentes no app do celular" / "a chave de API quebra e aparece fora do campo".

### Hipótese principal (verificar primeiro)
`build.config.js` tem dois tipos de build: **modern** (raiz do repo, API 3.x/4.0) e **legacy** (pasta `legacy/`, API 1.0, `configVersion v2`, copiada inteira por `scripts/build.js` linha ~113). Todas as features 1–4 foram implementadas **só no modern**. Se o relógio do usuário instala o pacote legacy (ou o `.zab` gerado sem o target dele), ele não vê nada. Passos:
- Rodar `node scripts/build.js --api all` e conferir em `dist/` qual pacote cobre o `deviceSource` do relógio do usuário (`legacy/app.json` lista 8323329/8323328 etc.; modern usa `platforms` com `st`/`dw`).
- Conferir que o `app.json` gerado (não versionado) registra as páginas novas e que a navegação da lista de entidades leva luzes para a página nova.
- Portar 1–4 para `legacy/page/**` (hmUI API 1.0: `hmUI.createWidget`, `hmApp.registerGestureEvent`, `hmApp.registerSpinEvent` para coroa, sem `@zos/*`).

## Já feito nesta branch
- Commit `aa8b7e8`: modos de luz, configurações com 5 abas, energia, coroa, deslize lateral, Wi-Fi direto (modern).
- **Não commitado antes deste handoff → agora commitado junto**:
  - `setting/index.js`: `maskSecret()` no token (só últimos 4), campo com `overflow:hidden; white-space:nowrap; text-overflow:ellipsis`; filhos `cond && X` trocados por `...(cond ? [X] : [])` (falsy em array pode quebrar o render do Zepp settings).
  - `legacy/setting/index.js`: barra de abas (Acesso/Favoritos/Entidades, chave `settingsActiveTab`), filtro por tipo (`entityTypeFilter`), `maskToken()`; i18n novos em `legacy/setting/i18n/*.po` (Interactive, Sensors, All, NoMatch).
  - `npm test`: 705/705 passando (inclui paridade modern/legado e consistência dos .po do legado; cobertura agora mede `legacy/**`, exceto `legacy/shared/**`).

## Falta fazer
- [x] Confirmar a hipótese do legacy e portar 1–4 para `legacy/` (PR #4: luz por modos com coroa/gestos, página de energia, configurações com token mascarado e filtros).
- [x] Filhos condicionais do legacy settings trocados por spreads (`f06f36e`); `paginationControls` nunca é `null`.
- [x] Testes para `maskToken`/filtros do legacy; `npm run check` sem erros.
- [x] Pendência "classificador de energia" fechada: `categorizeEnergy` usa `energyCategory` em `utils/groups.js` (moderno) e em `legacy/lib/energy.js`, então o filtro do app-side e as abas do relógio/configurações concordam.
- [x] Pendência "paginação da aba Áreas" fechada: a aba pagina linhas (cabeçalho de área + entidade, 10 por página) com `areaPage`.
- [x] Paridade das configurações do legado: abas **Áreas** e **Energia**, botão **Atualizar entidades** (chave `listFetchRandom`, side service lê `/api/states` + `/api/template`, mantém ordem/escolhas e grava unidade/device_class/state_class/área por entidade).
- [ ] Rodar `gh pr checks` do PR #3/#4 e a validação no emulador (`/home/mzramna/Documentos/zeppos-mcp-emulator`, fora deste ambiente).
- [ ] Nada rodou em relógio real.

## PR #13: ajuste Conexão (`feat/connection-route`, base `feat/integracao-legacy`)
- Configuração `connectionMode` (celular / Wi-Fi do relógio / um com fallback no outro) roteada por `utils/direct-http.js` (`requestOrDirect`); só no modern, o legacy (API 1.0) não tem HTTP no relógio e usa sempre o celular.
- Erros de gateway (502, 503, 521, 522, 523, 525, 526, 530; constante `GATEWAY_STATUSES`) contam como falha de transporte: próxima URL/rota, não marcam `lastGoodBase`, acionam o backoff de 30 s; escritas são repetidas com segurança (o pedido não chegou ao HA). 504/524 e demais continuam "respondeu". Mesmo contrato do PR `feat/gateway-error-fallback` (app-side).
- Nada rodou em relógio real.
