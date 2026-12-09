# HANDOFF — feat/legacy-domain-pages
Objetivo: telas de clima, cortina, ventilador, fechadura, aspirador e alarme no legacy (API 1.0).
Escopo: modern já tem (page/<domínio>); legacy: portar.
Arquivos: legacy/lib/{controls,entity-page}.js, legacy/page/{climate,cover,fan,lock,vacuum,alarm}/index.page.js, legacy/app-side/index.js (CALL_SERVICE, atributos), legacy/page/{devices,home}/index.page.js, legacy/setting/logic.js, legacy/app.json, legacy/lib/i18n.js, test/parity.test.js, testes novos.
Critérios de aceite: cada domínio abre a partir de devices e da home e envia o serviço certo; parity sem essas telas em MODERN_ONLY; npm run test:coverage, npm run check e build --api all verdes.
Fora de escopo: teclado de código do alarme se não couber; Sleep; Áreas.
Estado: [x] base (CALL_SERVICE/entity-page) [x] climate [x] cover [x] fan [x] lock [x] vacuum [x] alarm [x] roteamento/settings [ ] apagar este arquivo
