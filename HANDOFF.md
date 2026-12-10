# HANDOFF — feat/integracao-legacy

Objetivo: juntar os PRs #5, #7, #6, #9, #8 e #10 (nesta ordem, com merge commits) sobre a branch do PR #4, resolvendo os conflitos entre eles, para que um único PR leve tudo.

Escopo: só integração; nenhuma feature nova. Modern e legacy.
Conflitos previstos: legacy/lib/i18n.js; CALL_SERVICE em legacy/app-side/index.js (fica o do #7 + notify); .po do legacy; legacy/app.json; botões da home do legacy; test/parity.test.js; testes de app-side e settings do legacy.
Critérios de aceite: todos os testes, check e build dos 3 perfis passando; nenhum comportamento dos PRs originais perdido; HANDOFF do projeto em docs/agentic/status.md intacto.
Estado: integração concluída; testes (788), check e build dos 3 perfis passando. Falta: remover este HANDOFF.md, push e PR.

## Conflitos resolvidos
- #5, #7: sem conflito (HANDOFF do projeto agora em docs/agentic/status.md).
- #6 x #7: legacy/lib/i18n.js - mantidas todas as chaves de ambos (só a chave "Updated\nto Home Assistant" do #6 somada às do #7). .po do #6 mesclados sem conflito.
- #9 x #7/#6: legacy/app-side/index.js - uma só CALL_SERVICE (a do #7: typeof string, entity_id omitido se vazio); domínios = chaves de CONTROL_ATTRIBUTES + notify (SERVICE_DOMAINS, array, rejeita chaves herdadas); regex do service /^[a-z0-9_]+$/ (aceita mobile_app_pixel_7). GET_CONFIG do #9 mantido.
- #9: 10 .po do legacy - mantidas entradas dos dois lados, sem msgid duplicado. test/legacy-settings.test.js e test/legacy-app-side.test.js: testes de ambos mantidos (testes de CALL_SERVICE do #9 passam no contrato único).
- #8 x #7/#9: legacy/app.json - sleep e areas em todos os 11 targets; home - Energia e Áreas via createOpenButton + Sleep condicional a sleepEnabled (createSleepButton; guard state.destroyed já existente); test/parity.test.js - MODERN_ONLY sem nenhuma página portada; legacy/lib/i18n.js - chaves de ambos.
- Pós-#8: chave i18n "tap_again_to_confirm" ficou duplicada (base e #7); removida a primeira, vale o texto do #7 (que já prevalecia).
- #10: sem conflito.
