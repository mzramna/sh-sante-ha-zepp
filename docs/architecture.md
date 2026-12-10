# Arquitetura e Funcionamento — Home Assistant para Zepp OS (`sh-sante-ha-zepp`)

Este documento descreve detalhadamente o funcionamento técnico, o ciclo de vida e a arquitetura do aplicativo Home Assistant para relógios Zepp OS (Amazfit).

---

## 1. Visão Geral da Arquitetura

O ecossistema do aplicativo é dividido em três camadas interconectadas:

1. **Watch App (`page/**` e `legacy/page/**`)**:
   - Interface visual renderizada diretamente no display do smartwatch.
   - Comunica-se com o Home Assistant de forma híbrida: **Wi-Fi direto** (quando o relógio tem conectividade local e URL/Token configurados) ou via **BLE para o App-Side** do smartphone (fallback transparente).

2. **App-Side (`app-side/**` e `legacy/app-side/**`)**:
   - Serviço em JavaScript executado no smartphone (dentro do aplicativo Zepp / Zepp Life).
   - Gerencia autenticação com Home Assistant via REST API e WebSocket, encaminhamento de requisições de controle e sincronização de dados de saúde.

3. **Settings Page (`setting/**` e `legacy/setting/**`)**:
   - Painel de configuração no smartphone para definir URLs (Local/Externa), tokens de acesso de longa duração, favoritos e visibilidade de entidades por abas e categorias.

---

## 2. Árvores de Compilação Multi-API

O projeto é mantido sob uma estratégia multi-versão orquestrada por `build.config.js` e `scripts/build.js`:

* **Modern Tree (`API 3.6+` e `API 4.0`)**:
  - Código na raiz (`page/`, `app-side/`, `setting/`, `utils/`).
  - Baseado no framework `@zeppos/zml` e módulos nativos `@zos/*` (`@zos/ui`, `@zos/interaction`, `@zos/router`, etc.).
  - Gera os binários `dist/ha-zepp-api3.6.zab` e `dist/ha-zepp-api4.0.zab`.
  - Suporta coroa digital (`onDigitalCrown`), gestos de deslize (`onGesture`) e dashboard de energia. Wi-Fi direto é experimental e desligado (ver seção 4).

* **Legacy Tree (`API 1.0` / Zepp OS 1.x)**:
  - Código isolado na pasta `legacy/` (`configVersion: "v2"`).
  - Utiliza globais de baixo nível (`hmUI`, `hmApp`, `hmBle`, `messageBuilder`).
  - Gera `dist/ha-zepp-api1.0.zab` cobrindo dispositivos clássicos (Band 7, GTR 3, T-Rex 2).
  - Paridade com o moderno: luz por modos (deslize, toque fora e coroa via `hmApp.registerSpinEvent`), página de energia e configurações com 5 abas (Acesso, Favoritos, Entidades, Áreas e Energia), token mascarado, filtros e paginação. O botão **Atualizar entidades** (aba Acesso) grava a chave `listFetchRandom`; o side service lê `/api/states` e `/api/template` (áreas), preserva a ordem e as escolhas do usuário e grava `unit`/`device_class`/`state_class`/`area_id` em cada entidade, que é o que as abas Energia e Áreas usam para agrupar. **Diferenças declaradas:** sem Wi-Fi direto (a API 1.0 não tem HTTP no relógio), sem câmera, Sleep as Android, mobile_app, zepp2hass e sync em segundo plano.

---

## 3. Fluxo de Controle de Iluminação (Luzes)

A tela de detalhes da luz (`page/light/index.js`) implementa um carrossel dinâmico por deslize lateral e toque externo baseado nas capacidades da entidade reportadas pelo Home Assistant (`supported_color_modes`):

- **Modo Potência/Brilho (`brightness`)**: Anel deslizante de 0% a 100%.
- **Modo Tonalidade (`color_temp`)**: Ajuste de temperatura de cor (Kelvin) com conversão automática de mireds.
- **Modo Coloração (`color`)**: Ajuste contínuo de matiz HSV de 0° a 360° com atualização visual dinâmica da cor no anel.
- **Coroa digital**: ajusta o valor do modo atual (um passo por evento, envio com debounce). **Horário aumenta, anti-horário diminui.** A API entrega `degree` positivo no sentido anti-horário, então `utils/crown.js` inverte o sinal em um único lugar. A Zepp só permite **um** listener de coroa e **um** de gesto por vez (um segundo registro falha): por isso `valueRing` chama `offDigitalCrown()` antes de registrar e `entityPage` libera a coroa no `onDestroy`.
- **Navegação Inteligente**:
  - Deslize lateral (`GESTURE_LEFT` / `GESTURE_RIGHT`) alterna entre os modos disponíveis.
  - Toque fora do botão liga/desliga ou dos controles do anel avança ciclicamente para a próxima tela de modo.
  - O toque central ou no botão liga/desliga alterna o estado (toggle).

---

## 4. Rota das requisições (celular × Wi-Fi do relógio)

> **Status:** a rota é escolha do usuário em Configurações > Conexão (`connectionMode`): `phone` (padrão), `watch`, `phone_first`, `watch_first`. A flag `directWifi` (`build.config.js`) só decide se a opção existe no perfil (kill switch; desligada, tudo vai pelo celular). A documentação da Zepp **não tem API de HTTP/Wi-Fi no relógio** (`fetch` só no *side service*), então o Wi-Fi do relógio não está confirmado em hardware: em `watch` o relógio mostra erro claro (`conn_watch_no_wifi`), nos demais há fallback. Nos modos com Wi-Fi, `GET_CONFIG` copia URLs e token para o `localStorage` do relógio (texto); em `phone` o cache é substituído e o token some, mas só após um `GET_CONFIG` com o celular conectado.
>
> **Legado (API 1.0):** não é possível portar: a API 1.0 não tem HTTP no relógio.

Localizado em `utils/direct-http.js`:
- Todas as telas chamam `requestOrDirect(this, req, opts)`; a ordem das rotas vem de `routeOrder(modo, {phone, wifi})` (puro). Celular disponível = `connectStatus()` (`@zos/ble`); Wi-Fi disponível = `fetch` global + credenciais em cache (não há API de detecção de Wi-Fi). Falha de transporte direta liga um backoff de 30 s; erro com status HTTP não repete na outra rota. Câmera e sync `mobile_app` exigem o celular (`conn_needs_phone`).
- Ao despachar um comando ou sincronização, o relógio verifica se possui credenciais válidas e conectividade HTTP direta com a URL configurada do Home Assistant.
- Se disponível, executa a requisição `fetch` diretamente pelo relógio, reduzindo drasticamente a latência e contornando engasgos de processamento ou Bluetooth no celular.
- Caso ocorra falha de rede ou timeout, o sistema imediatamente repassa a requisição via BLE para o `app-side` do smartphone realizar a chamada e devolver o resultado.
