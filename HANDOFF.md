# HANDOFF — feat/legacy-domain-pages
Objetivo: telas de clima, cortina, ventilador, fechadura, aspirador e alarme no legacy (API 1.0).
Escopo: modern já tem (page/<domínio>); legacy: portar.
Arquivos: legacy/lib/{controls,entity-page}.js, legacy/page/{climate,cover,fan,lock,vacuum,alarm}/index.page.js, legacy/app-side/index.js (CALL_SERVICE, atributos), legacy/page/{devices,home}/index.page.js, legacy/setting/logic.js, legacy/app.json, legacy/lib/i18n.js, test/parity.test.js, testes novos.
Critérios de aceite: cada domínio abre a partir de devices e da home e envia o serviço certo; parity sem essas telas em MODERN_ONLY; npm run test:coverage, npm run check e build --api all verdes.
Fora de escopo: teclado de código do alarme se não couber; Sleep; Áreas.
Estado: [x] base (CALL_SERVICE/entity-page) [x] climate [x] cover [x] fan [x] lock [x] vacuum [x] alarm [x] roteamento/settings [ ] apagar este arquivo

## Ficou fora / limitações (legacy)
- Alarme: sem teclado de código. Só os botões que não exigem código (armar sem código, desarmar sem código) e um aviso quando o HA pede código.
- Sem coroa nestas telas: valores mudam com -/+ (debounce de 600 ms, um envio por ajuste).
- Layout: grade de 480 px reduzida (nunca ampliada) em telas menores, centrada na horizontal; testado em 200x200 (test/legacy-domain-small.test.js). Não validado em hardware.
- Estados/modos HVAC (heat, locked, armed_* ...) traduzidos via `tState` (10 línguas); valor desconhecido aparece cru.
- test/build-script.test.js: passa sozinho (57/57, ~4 min); as falhas vistas antes eram timeouts por testes concorrentes no worktree, não regressão.
