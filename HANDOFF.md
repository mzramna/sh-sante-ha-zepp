# HANDOFF: feat/codeql-workflow

## Objetivo
Adicionar um workflow CodeQL versionado para satisfazer a regra `code_scanning` do ruleset `proteger_main`. Sem análise CodeQL, todo PR para a `main` fica BLOCKED. Ligar o default setup via API foi negado, então a saída é um workflow no repo.

## Arquivos
- `.github/workflows/codeql.yml` (novo)

## Escopo
- Modern e legacy: não se aplica (só CI).

## Critérios de aceite
- Job CodeQL roda em PRs para a `main` e em push na `main`.
- A análise aparece no PR (check CodeQL e alertas de code scanning).

## Estado
- [ ] Workflow criado
- [ ] Checks do PR verdes (incluindo CodeQL)
- [ ] `HANDOFF.md` removido no commit final antes do PR
