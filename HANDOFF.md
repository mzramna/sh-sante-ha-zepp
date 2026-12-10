# HANDOFF — feat/integracao-legacy

Objetivo: juntar os PRs #5, #7, #6, #9, #8 e #10 (nesta ordem, com merge commits) sobre a branch do PR #4, resolvendo os conflitos entre eles, para que um único PR leve tudo.

Escopo: só integração; nenhuma feature nova. Modern e legacy.
Conflitos previstos: legacy/lib/i18n.js; CALL_SERVICE em legacy/app-side/index.js (fica o do #7 + notify); .po do legacy; legacy/app.json; botões da home do legacy; test/parity.test.js; testes de app-side e settings do legacy.
Critérios de aceite: todos os testes, check e build dos 3 perfis passando; nenhum comportamento dos PRs originais perdido; HANDOFF do projeto em docs/agentic/status.md intacto.
Estado: em andamento.

## Conflitos resolvidos
