# feat/gateway-error-fallback

Objetivo: erros de gateway (502/503/521/522/523/525/526/530) passam a contar como falha de conexão no side service, caindo para a outra URL do HA (local/externa), nos builds modern e legacy.

Escopo: app-side/http.js (modern), legacy/app-side/http.js (novo, extraído de legacy/app-side/index.js), testes. Fora: utils/direct-http.js (não existe na main; tratado no #13).

Aceite: testes cobrindo os casos da tarefa; npm run test:coverage e npm run check verdes.

Estado: implementado; testes e check verdes; aguardando review.
