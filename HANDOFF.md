# HANDOFF — feat/legacy-sensor-sync-modes
Objetivo: modos zepp2hass e mobile_app no legacy, além do rest atual.
Escopo: modern já tem (app-side/mobile-app.js, shared/zepp2hass.js); legacy: HTTP no celular, relógio só coleta hmSensor.
Arquivos: legacy/lib/{zepp2hass,mobile-app}.js, legacy/page/sensors_update/index.page.js, legacy/app-side/index.js (SYNC_SENSORS, registro), legacy/setting/index.js + .po, test/legacy-sync-modes.test.js.
Critérios de aceite: payload igual ao do moderno; updateSensorsBool=true sem sensorMode = rest; status/lastSync gravados; testes verdes.
Fora de escopo: Wi-Fi direto (sem HTTP na API 1.0); sensores que a 1.0 não expõe.
Estado: [x] libs [x] coleta [x] app-side [x] settings [x] testes [ ] apagar este arquivo
