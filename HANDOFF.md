# HANDOFF — feat/legacy-sleep-as-android
Objetivo: Sleep as Android no legacy (iniciar/parar via notify do HA, estado via entidade).
Escopo: modern já tem (page/sleep); legacy: portar.
Arquivos: legacy/lib/sleep.js, legacy/page/sleep/index.page.js, legacy/app-side/index.js (GET_CONFIG, CALL_SERVICE), legacy/setting/index.js + .po, legacy/page/home/index.page.js, legacy/app.json, legacy/lib/i18n.js, test/parity.test.js, test/legacy-sleep.test.js.
Critérios de aceite: mesmas chaves (saaNotifyService/saaStatusEntity) e mesmo comando do moderno; entrada na home só se configurado; CALL_SERVICE com o mesmo contrato de feat/legacy-domain-pages; testes verdes.
Fora de escopo: flag de feature no legacy; snooze/dismiss e ponte de movimento/FC (nem o modern tem).
Nota de merge: CALL_SERVICE também é criado em feat/legacy-domain-pages; no rebase, manter uma única implementação.
Estado: [x] CALL_SERVICE/GET_CONFIG [x] tela [x] config [x] home/app.json/parity [x] testes [ ] apagar este arquivo
Nota para o corpo do PR: CALL_SERVICE alinhado ao de feat/legacy-domain-pages (hasOwnProperty numa lista fixa, corpo {...data, entity_id?}, resposta {result: []}, erro "Invalid service"). Aqui a lista é SERVICE_DOMAINS (= chaves de CONTROL_ATTRIBUTES + notify); no merge, trocar por Object.keys(CONTROL_ATTRIBUTES) + notify. Regex do serviço aceita dígitos/maiúsculas (/^[A-Za-z0-9_]+$/) porque mobile_app_pixel_8 tem dígito. Act() ignora toques enquanto há comando em andamento; home desenha antes do GET_CONFIG; settings legacy valida saaNotifyService.
