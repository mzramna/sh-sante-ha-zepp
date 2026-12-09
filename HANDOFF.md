# HANDOFF — feat/agent-workflow-docs
Objetivo: versionar o processo de agentes e liberar o HANDOFF.md da raiz para uso por branch.
Escopo: só docs/build (modern×legacy: n/a).
Arquivos: CLAUDE.md, AGENTS.md (symlink), docs/agentic/status.md (ex-HANDOFF.md), docs/agentic/planning-and-handoff.md, scripts/build.js (SKIP), test/build-script.test.js.
Critérios de aceite: CLAUDE.md com "Fluxo de trabalho com agentes" + regras atuais da ccr; HANDOFF do projeto em docs/agentic/status.md; .md de agentes fora do pacote; npm test/check verdes.
Fora de escopo: código do app.
Estado: [x] CLAUDE.md [x] status.md [x] SKIP+teste [ ] apagar este arquivo
