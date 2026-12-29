# HANDOFF: feat/ajustes-balance

Objetivo: ajustes pedidos para o teste no Amazfit Balance (API 4.0). Este arquivo sai no último commit antes do PR.

## Feito
- Chamada de serviço perdida no transporte não é repetida; sync em 2º plano cortado aparece como interrompido; título da luz.
- Coroa: 1% por clique em brilho, cobertura e volume.
- Seletor de cor: favoritas (lista única do app) e disco opcional.
- Configurações no celular com as regras de sparkyfitness-zeppos.
- Página de configurações na largura da tela, com quebra de palavras (modern e legacy).

## Escopo legacy (API 1.0)
Portado: repetição de chamada, coroa do brilho, largura das configurações. Não portado: seletor de cor e nova tela de configurações.

## Falta
- Ver no celular e no relógio (nada foi confirmado em hardware aqui).
- `npm run check` não rodou (precisa de dependências).
- Ainda abertos: estado da lista ao voltar, sync em 2º plano (limite de 600 ms), versão segue 2.0.0, README diz que o .zab instala direto.
- Antes do PR: code review por subagente Opus (CLAUDE.md).
