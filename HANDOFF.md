# HANDOFF — feat/connection-route

Objetivo: configuração com 4 modos de rota de conexão ao Home Assistant (celular, relógio Wi-Fi, celular com reserva Wi-Fi, Wi-Fi com reserva celular).
Escopo: modern (3.6/4.0). Legacy (API 1.0): IMPOSSÍVEL (sem HTTP no relógio); a opção não aparece e nada do legacy muda (teste de paridade garante). Declarado no README (tabela de features) e no PR.
Estado: implementado (shared/protocol, validate, ha-templates, app-side/ha getConfig, utils/direct-http routeOrder/requestOrDirect, telas areas/sleep/camera, setting, i18n, docs, testes). Falta: code review Opus, remover este arquivo, push, PR.

## Plano aprovado (resumo)
- `directWifi` ligada por padrão: só decide se a opção existe (kill switch). Padrão de segurança: modo `phone`; URL/token só vão ao relógio nos modos com Wi-Fi e são apagados ao voltar para `phone` (`saveDirectConfig` substitui).
- `routeOrder(mode, {phone, wifi})` puro; `requestOrDirect` único; backoff de 30 s após falha de transporte direta; erro com status HTTP não faz fallback.
- Detecção: celular = `connectStatus()`; Wi-Fi = `fetch` global + credenciais (sem API de Wi-Fi nos perfis 3.6/4.0).
- Fora de escopo: snapshot de câmera e sync `mobile_app` diretos (precisam do celular -> `conn_needs_phone`).
- Riscos: Wi-Fi no relógio pode nunca funcionar em hardware; toggle duplo se o HA executou e a resposta se perdeu (sem status); mudança só chega no próximo `GET_CONFIG`; token em texto no localStorage nos modos Wi-Fi; `connectStatus()` true não garante side service vivo.
