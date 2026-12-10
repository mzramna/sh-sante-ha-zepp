const logger = DeviceRuntimeCore.HmLogger.getLogger("ha-zepp-main");

const preferedLang = [
    hmFS.SysProGetChars("mmk_tb_lang"),
    DeviceRuntimeCore.HmUtils.getLanguage(),
    "en-US"
];
const strings = {
  "sleep_as_android": {
      "en-US": "Sleep as Android",
      "es-ES": "Sleep as Android",
      "ca-ES": "Sleep as Android",
      "it-IT": "Sleep as Android",
      "fr-FR": "Sleep as Android",
      "pt-PT": "Sleep as Android",
      "pt-BR": "Sleep as Android",
      "zh-CN": "Sleep as Android",
      "ru-RU": "Sleep as Android",
      "ja-JP": "Sleep as Android"
  },
  "saa_not_configured": {
      "en-US": "Set the Sleep as Android notify service in the phone app settings.",
      "es-ES": "Define el servicio de notificación de Sleep as Android en los ajustes de la app del teléfono.",
      "ca-ES": "Configura el servei de notificació de Sleep as Android a la configuració de l'app del mòbil.",
      "it-IT": "Imposta il servizio di notifica di Sleep as Android nelle impostazioni dell'app sul telefono.",
      "fr-FR": "Définissez le service de notification de Sleep as Android dans les réglages de l'app du téléphone.",
      "pt-PT": "Defina o serviço de notificação do Sleep as Android nas definições da app no telemóvel.",
      "pt-BR": "Defina o serviço de notificação do Sleep as Android nas configurações do app no celular.",
      "zh-CN": "请在手机应用设置中配置 Sleep as Android 的通知服务。",
      "ru-RU": "Укажите сервис уведомлений Sleep as Android в настройках приложения на телефоне.",
      "ja-JP": "スマートフォンのアプリ設定で Sleep as Android の通知サービスを設定してください。"
  },
  "start_tracking": {
      "en-US": "Start tracking",
      "es-ES": "Iniciar sueño",
      "ca-ES": "Iniciar son",
      "it-IT": "Avvia monitoraggio",
      "fr-FR": "Démarrer le suivi",
      "pt-PT": "Iniciar sono",
      "pt-BR": "Iniciar sono",
      "zh-CN": "开始记录",
      "ru-RU": "Начать отслеживание",
      "ja-JP": "記録を開始"
  },
  "stop_tracking": {
      "en-US": "Stop tracking",
      "es-ES": "Parar sueño",
      "ca-ES": "Aturar son",
      "it-IT": "Interrompi monitoraggio",
      "fr-FR": "Arrêter le suivi",
      "pt-PT": "Parar sono",
      "pt-BR": "Parar sono",
      "zh-CN": "停止记录",
      "ru-RU": "Остановить отслеживание",
      "ja-JP": "記録を停止"
  },
  "sleep_busy": {
      "en-US": "Command in progress, tap Stop again shortly",
      "es-ES": "Comando en curso, toca Detener de nuevo en un momento",
      "ca-ES": "Ordre en curs, torna a tocar Aturar d'aquí a un moment",
      "it-IT": "Comando in corso, tocca di nuovo Stop tra poco",
      "fr-FR": "Commande en cours, appuyez à nouveau sur Arrêter dans un instant",
      "pt-PT": "Comando em curso, toque em Parar de novo daqui a pouco",
      "pt-BR": "Comando em andamento, toque em Parar de novo em instantes",
      "zh-CN": "命令执行中，请稍后再次点击停止",
      "ru-RU": "Команда выполняется, нажмите «Стоп» чуть позже",
      "ja-JP": "コマンド実行中です。しばらくしてから再度停止をタップしてください"
  },
  "Done": {
      "en-US": "Done",
      "es-ES": "Hecho",
      "ca-ES": "Fet",
      "it-IT": "Fatto",
      "fr-FR": "Terminé",
      "pt-PT": "Concluído",
      "pt-BR": "Pronto",
      "zh-CN": "完成",
      "ru-RU": "Готово",
      "ja-JP": "完了"
  },
  "favorites": {
      "en-US": "Favorites",
      "es-ES": "Favoritos",
      "ca-ES": "Favorits",
      "it-IT": "Preferiti",
      "fr-FR": "Favoris",
      "pt-PT": "Favoritos",
      "pt-BR": "Favoritos",
      "zh-CN": "收藏",
      "ru-RU": "Избранное",
      "ja-JP": "お気に入り"
  },
  "Prev": {
      "en-US": "Prev",
      "es-ES": "Ant",
      "ca-ES": "Ant",
      "it-IT": "Prec",
      "fr-FR": "Préc",
      "pt-PT": "Ant",
      "pt-BR": "Ant",
      "zh-CN": "上一页",
      "ru-RU": "Назад",
      "ja-JP": "前へ"
  },
  "Next": {
      "en-US": "Next",
      "es-ES": "Sig",
      "ca-ES": "Seg",
      "it-IT": "Succ",
      "fr-FR": "Suiv",
      "pt-PT": "Próx",
      "pt-BR": "Próx",
      "zh-CN": "下一页",
      "ru-RU": "Далее",
      "ja-JP": "次へ"
  },
  "Page": {
      "en-US": "Page",
      "es-ES": "Pág",
      "ca-ES": "Pàg",
      "it-IT": "Pag",
      "fr-FR": "Page",
      "pt-PT": "Pág",
      "pt-BR": "Pág",
      "zh-CN": "页",
      "ru-RU": "Стр",
      "ja-JP": "ページ"
  },
  "devices": {
      "en-US": "Devices",
      "es-ES": "Dispositivos",
      "ca-ES": "Dispositius",
      "it-IT": "Dispositivi",
      "fr-FR": "Appareils",
      "pt-PT": "Dispositivos",
      "pt-BR": "Dispositivos",
      "zh-CN": "设备",
      "ru-RU": "Устройства",
      "ja-JP": "デバイス"
  },
  "scripts": {
      "en-US": "Scripts",
      "es-ES": "Scripts",
      "ca-ES": "Scripts",
      "it-IT": "Script",
      "fr-FR": "Scripts",
      "pt-PT": "Scripts",
      "pt-BR": "Scripts",
      "zh-CN": "脚本",
      "ru-RU": "Сценарии",
      "ja-JP": "スクリプト"
  },  
  "sensors": {
      "en-US": "Sensors",
      "es-ES": "Sensores",
      "ca-ES": "Sensors",
      "it-IT": "Sensori",
      "fr-FR": "Capteurs",
      "pt-PT": "Sensores",
      "pt-BR": "Sensores",
      "zh-CN": "传感器",
      "ru-RU": "Датчики",
      "ja-JP": "センサー"
  },
  "details": {
      "en-US": "Details",
      "es-ES": "Detalles",
      "ca-ES": "Detalls",
      "it-IT": "Dettagli",
      "fr-FR": "Détails",
      "pt-PT": "Detalhes",
      "pt-BR": "Detalhes",
      "zh-CN": "详情",
      "ru-RU": "Детали",
      "ja-JP": "詳細"
  },
  "No connection to\n the application": {
      "en-US": "No connection to\n the application",
      "es-ES": "No hay conexión con\n la aplicación",
      "ca-ES": "Sense connexió amb\n l'aplicació",
      "it-IT": "Nessuna connessione all'\n applicazione",
      "fr-FR": "Pas de connexion à\n l'application",
      "pt-PT": "Sem conexão com\n a aplicação",
      "pt-BR": "Sem conexão com\n o aplicativo",
      "zh-CN": "未连接到\n 应用程序",
      "ru-RU": "Нет подключения к\n приложению",
      "ja-JP": "アプリケーションに\n接続していません"
  },
  "Loading...": {
      "en-US": "Loading...",
      "es-ES": "Cargando...",
      "ca-ES": "Carregant...",
      "it-IT": "Caricamento in corso...",
      "fr-FR": "Chargement...",
      "pt-PT": "Carregando...",
      "pt-BR": "Carregando...",
      "zh-CN": "加载中...",
      "ru-RU": "Загрузка...",
      "ja-JP": "読み込み中..."
  },
  "unavailable": {
      "en-US": "Unavailable",
      "es-ES": "No disponible",
      "ca-ES": "No disponible",
      "it-IT": "Non disponibile",
      "fr-FR": "Indisponible",
      "pt-PT": "Indisponível",
      "pt-BR": "Indisponível",
      "zh-CN": "不可用",
      "ru-RU": "Недоступно",
      "ja-JP": "利用できません"
  },
  "on": {
      "en-US": "On",
      "es-ES": "Encendido",
      "ca-ES": "Encès",
      "it-IT": "Acceso",
      "fr-FR": "Activé",
      "pt-PT": "Ligado",
      "pt-BR": "Ligado",
      "zh-CN": "打开",
      "ru-RU": "Вкл",
      "ja-JP": "オン"
  },
  "Cancel": {
      "en-US": "Cancel",
      "es-ES": "Cancelar",
      "ca-ES": "Cancel·lar",
      "it-IT": "Annulla",
      "fr-FR": "Annuler",
      "pt-PT": "Cancelar",
      "pt-BR": "Cancelar",
      "zh-CN": "取消",
      "ru-RU": "Отмена",
      "ja-JP": "キャンセル"
  },
  "Run": {
      "en-US": "Run",
      "es-ES": "Lanzar",
      "ca-ES": "Executar",
      "it-IT": "Esegui",
      "fr-FR": "Exécuter",
      "pt-PT": "Executar",
      "pt-BR": "Executar",
      "zh-CN": "运行",
      "ru-RU": "Запустить",
      "ja-JP": "実行"
  },
  "An error occurred": {
      "en-US": "An error occurred",
      "es-ES": "Ocurrió un error",
      "ca-ES": "S'ha produït un error",
      "it-IT": "Si è verificato un errore",
      "fr-FR": "Une erreur s'est produite",
      "pt-PT": "Ocorreu um erro",
      "pt-BR": "Ocorreu um erro",
      "zh-CN": "发生错误",
      "ru-RU": "Произошла ошибка",
      "ja-JP": "エラーが発生しました"
  },
  "Brightness": {
      "en-US": "Brightness:",
      "es-ES": "Brillo:",
      "ca-ES": "Lluminositat:",
      "it-IT": "Luminosità:",
      "fr-FR": "Luminosité :",
      "pt-PT": "Luminosidade:",
      "pt-BR": "Brilho:",
      "zh-CN": "亮度：",
      "ru-RU": "Яркость:",
      "ja-JP": "明るさ："
  },
  "Color": {
      "en-US": "Color:",
      "es-ES": "Color:",
      "ca-ES": "Color:",
      "it-IT": "Colore:",
      "fr-FR": "Couleur :",
      "pt-PT": "Cor:",
      "pt-BR": "Cor:",
      "zh-CN": "颜色：",
      "ru-RU": "Цвет:",
      "ja-JP": "色："
  },
  "Effect": {
      "en-US": "Effect:",
      "es-ES": "Efecto:",
      "ca-ES": "Efecte:",
      "it-IT": "Effetto:",
      "fr-FR": "Effet :",
      "pt-PT": "Efeito:",
      "pt-BR": "Efeito:",
      "zh-CN": "效果：",
      "ru-RU": "Эффект:",
      "ja-JP": "効果："
  },
  "Nothing here because the light is off": {
      "en-US": "Nothing here because the light is off",
      "es-ES": "Nada por aquí, porque la luz está apagada",
      "ca-ES": "Res per aquí, perquè la llum està apagada",
      "it-IT": "Niente qui perché la luce è spenta",
      "fr-FR": "Rien ici car la lumière est éteinte",
      "pt-PT": "Nada aqui porque a luz está apagada",
      "pt-BR": "Nada aqui porque a luz está apagada",
      "zh-CN": "因为灯已关闭，所以这里没有任何东西",
      "ru-RU": "Здесь ничего нет, потому что свет выключен",
      "ja-JP": "ライトがオフになっているため、ここには何もありません"
  },
  "Error during sensor update": {
      "en-US": "Error during sensor update",
      "es-ES": "Error durante la actualización de sensores",
      "ca-ES": "Error durant l'actualització dels sensors",
      "it-IT": "Errore durante l'aggiornamento del sensore",
      "fr-FR": "Erreur lors de la mise à jour du capteur",
      "pt-PT": "Erro durante a atualização do sensor",
      "pt-BR": "Erro durante a atualização do sensor",
      "zh-CN": "传感器更新时出错",
      "ru-RU": "Ошибка при обновлении датчика",
      "ja-JP": "センサーの更新中にエラーが発生しました"
  },
  "Updating sensors\nto Home Assistant": {
      "en-US": "Updating sensors\nto Home Assistant",
      "es-ES": "Actualizando sensores\nen Home Assistant",
      "ca-ES": "Actualitzant els sensors\na Home Assistant",
      "it-IT": "Aggiornamento dei sensori\na Home Assistant",
      "fr-FR": "Mise à jour des capteurs\nsur Home Assistant",
      "pt-PT": "Atualizando sensores\npara o Home Assistant",
      "pt-BR": "Atualizando sensores\npara o Home Assistant",
      "zh-CN": "更新传感器\n到 Home Assistant",
      "ru-RU": "Обновление датчиков\nв Home Assistant",
      "ja-JP": "Home Assistant へのセンサーの更新中"
  },
  "open": {
      "en-US": "Open",
      "pt-BR": "Abrir",
      "es-ES": "Abrir",
      "ca-ES": "Obrir",
      "it-IT": "Apri",
      "fr-FR": "Ouvrir",
      "pt-PT": "Abrir",
      "zh-CN": "打开",
      "ru-RU": "Открыть",
      "ja-JP": "開く"
  },
  "stop": {
      "en-US": "Stop",
      "pt-BR": "Parar",
      "es-ES": "Parar",
      "ca-ES": "Atura",
      "it-IT": "Stop",
      "fr-FR": "Arrêter",
      "pt-PT": "Parar",
      "zh-CN": "停止",
      "ru-RU": "Стоп",
      "ja-JP": "停止"
  },
  "close": {
      "en-US": "Close",
      "pt-BR": "Fechar",
      "es-ES": "Cerrar",
      "ca-ES": "Tanca",
      "it-IT": "Chiudi",
      "fr-FR": "Fermer",
      "pt-PT": "Fechar",
      "zh-CN": "关闭",
      "ru-RU": "Закрыть",
      "ja-JP": "閉じる"
  },
  "Turn on": {
      "en-US": "Turn on",
      "pt-BR": "Ligar",
      "es-ES": "Encender",
      "ca-ES": "Encén",
      "it-IT": "Accendi",
      "fr-FR": "Allumer",
      "pt-PT": "Ligar",
      "zh-CN": "打开",
      "ru-RU": "Включить",
      "ja-JP": "オンにする"
  },
  "Turn off": {
      "en-US": "Turn off",
      "pt-BR": "Desligar",
      "es-ES": "Apagar",
      "ca-ES": "Apaga",
      "it-IT": "Spegni",
      "fr-FR": "Éteindre",
      "pt-PT": "Desligar",
      "zh-CN": "关闭",
      "ru-RU": "Выключить",
      "ja-JP": "オフにする"
  },
  "oscillate": {
      "en-US": "Oscillate",
      "pt-BR": "Oscilar",
      "es-ES": "Oscilar",
      "ca-ES": "Oscil·la",
      "it-IT": "Oscilla",
      "fr-FR": "Osciller",
      "pt-PT": "Oscilar",
      "zh-CN": "摆动",
      "ru-RU": "Качание",
      "ja-JP": "首振り"
  },
  "current": {
      "en-US": "Current",
      "pt-BR": "Atual",
      "es-ES": "Actual",
      "ca-ES": "Actual",
      "it-IT": "Attuale",
      "fr-FR": "Actuel",
      "pt-PT": "Atual",
      "zh-CN": "当前",
      "ru-RU": "Сейчас",
      "ja-JP": "現在"
  },
  "battery": {
      "en-US": "Battery",
      "pt-BR": "Bateria",
      "es-ES": "Batería",
      "ca-ES": "Bateria",
      "it-IT": "Batteria",
      "fr-FR": "Batterie",
      "pt-PT": "Bateria",
      "zh-CN": "电池",
      "ru-RU": "Батарея",
      "ja-JP": "バッテリー"
  },
  "start": {
      "en-US": "Start",
      "pt-BR": "Iniciar",
      "es-ES": "Iniciar",
      "ca-ES": "Inicia",
      "it-IT": "Avvia",
      "fr-FR": "Démarrer",
      "pt-PT": "Iniciar",
      "zh-CN": "开始",
      "ru-RU": "Пуск",
      "ja-JP": "開始"
  },
  "pause": {
      "en-US": "Pause",
      "pt-BR": "Pausar",
      "es-ES": "Pausar",
      "ca-ES": "Pausa",
      "it-IT": "Pausa",
      "fr-FR": "Pause",
      "pt-PT": "Pausar",
      "zh-CN": "暂停",
      "ru-RU": "Пауза",
      "ja-JP": "一時停止"
  },
  "dock": {
      "en-US": "Dock",
      "pt-BR": "Base",
      "es-ES": "Base",
      "ca-ES": "Base",
      "it-IT": "Base",
      "fr-FR": "Base",
      "pt-PT": "Base",
      "zh-CN": "回充",
      "ru-RU": "На базу",
      "ja-JP": "充電台へ"
  },
  "locate": {
      "en-US": "Locate",
      "pt-BR": "Localizar",
      "es-ES": "Localizar",
      "ca-ES": "Localitza",
      "it-IT": "Trova",
      "fr-FR": "Localiser",
      "pt-PT": "Localizar",
      "zh-CN": "定位",
      "ru-RU": "Найти",
      "ja-JP": "探す"
  },
  "arm_home": {
      "en-US": "Arm home",
      "pt-BR": "Armar em casa",
      "es-ES": "Armar en casa",
      "ca-ES": "Activa a casa",
      "it-IT": "Attiva in casa",
      "fr-FR": "Armer présent",
      "pt-PT": "Armar em casa",
      "zh-CN": "在家布防",
      "ru-RU": "Охрана дома",
      "ja-JP": "在宅警戒"
  },
  "arm_away": {
      "en-US": "Arm away",
      "pt-BR": "Armar ausente",
      "es-ES": "Armar ausente",
      "ca-ES": "Activa fora",
      "it-IT": "Attiva fuori",
      "fr-FR": "Armer absent",
      "pt-PT": "Armar ausente",
      "zh-CN": "离家布防",
      "ru-RU": "Охрана уход",
      "ja-JP": "外出警戒"
  },
  "disarm": {
      "en-US": "Disarm",
      "pt-BR": "Desarmar",
      "es-ES": "Desarmar",
      "ca-ES": "Desactiva",
      "it-IT": "Disattiva",
      "fr-FR": "Désarmer",
      "pt-PT": "Desarmar",
      "zh-CN": "撤防",
      "ru-RU": "Снять",
      "ja-JP": "解除"
  },
  "alarm_code_required": {
      "en-US": "Code required (not supported)",
      "pt-BR": "Código exigido (sem suporte)",
      "es-ES": "Código requerido (no soportado)",
      "ca-ES": "Codi requerit (no suportat)",
      "it-IT": "Codice richiesto (non supportato)",
      "fr-FR": "Code requis (non pris en charge)",
      "pt-PT": "Código exigido (não suportado)",
      "zh-CN": "需要密码（不支持）",
      "ru-RU": "Нужен код (не поддерживается)",
      "ja-JP": "コードが必要です（非対応）"
  },
  "unlock_action": {
      "en-US": "Unlock",
      "pt-BR": "Destrancar",
      "es-ES": "Desbloquear",
      "ca-ES": "Desbloqueja",
      "it-IT": "Sblocca",
      "fr-FR": "Déverrouiller",
      "pt-PT": "Destrancar",
      "zh-CN": "解锁",
      "ru-RU": "Открыть замок",
      "ja-JP": "解錠"
  },
  "lock_action": {
      "en-US": "Lock",
      "pt-BR": "Trancar",
      "es-ES": "Bloquear",
      "ca-ES": "Bloqueja",
      "it-IT": "Blocca",
      "fr-FR": "Verrouiller",
      "pt-PT": "Trancar",
      "zh-CN": "上锁",
      "ru-RU": "Закрыть замок",
      "ja-JP": "施錠"
  },
  "tap_again_to_confirm": {
      "en-US": "Tap again to confirm",
      "pt-BR": "Toque de novo para confirmar",
      "es-ES": "Toca de nuevo para confirmar",
      "ca-ES": "Torna a tocar per confirmar",
      "it-IT": "Tocca di nuovo per confermare",
      "fr-FR": "Touchez à nouveau pour confirmer",
      "pt-PT": "Toque novamente para confirmar",
      "zh-CN": "再次点击确认",
      "ru-RU": "Нажмите ещё раз",
      "ja-JP": "もう一度タップして確認"
  },
  "state_unavailable": {
      "en-US": "Unavailable",
      "es-ES": "No disponible",
      "ca-ES": "No disponible",
      "it-IT": "Non disponibile",
      "fr-FR": "Indisponible",
      "pt-PT": "Indisponível",
      "pt-BR": "Indisponível",
      "zh-CN": "不可用",
      "ru-RU": "Недоступно",
      "ja-JP": "利用できません"
  },
  "state_off": {
      "en-US": "Off",
      "es-ES": "Apagado",
      "ca-ES": "Apagat",
      "it-IT": "Spento",
      "fr-FR": "Éteint",
      "pt-PT": "Desligado",
      "pt-BR": "Desligado",
      "zh-CN": "关",
      "ru-RU": "Выкл",
      "ja-JP": "オフ"
  },
  "state_on": {
      "en-US": "On",
      "es-ES": "Encendido",
      "ca-ES": "Encès",
      "it-IT": "Acceso",
      "fr-FR": "Allumé",
      "pt-PT": "Ligado",
      "pt-BR": "Ligado",
      "zh-CN": "开",
      "ru-RU": "Вкл",
      "ja-JP": "オン"
  },
  "state_heat": {
      "en-US": "Heat",
      "es-ES": "Calor",
      "ca-ES": "Calor",
      "it-IT": "Caldo",
      "fr-FR": "Chauffage",
      "pt-PT": "Aquecer",
      "pt-BR": "Aquecer",
      "zh-CN": "制热",
      "ru-RU": "Нагрев",
      "ja-JP": "暖房"
  },
  "state_cool": {
      "en-US": "Cool",
      "es-ES": "Frío",
      "ca-ES": "Fred",
      "it-IT": "Freddo",
      "fr-FR": "Froid",
      "pt-PT": "Arrefecer",
      "pt-BR": "Resfriar",
      "zh-CN": "制冷",
      "ru-RU": "Охлаждение",
      "ja-JP": "冷房"
  },
  "state_heat_cool": {
      "en-US": "Heat/Cool",
      "es-ES": "Calor/Frío",
      "ca-ES": "Calor/Fred",
      "it-IT": "Caldo/Freddo",
      "fr-FR": "Chaud/Froid",
      "pt-PT": "Aquecer/Arrefecer",
      "pt-BR": "Aquecer/Resfriar",
      "zh-CN": "冷暖",
      "ru-RU": "Нагрев/Охл.",
      "ja-JP": "冷暖房"
  },
  "state_auto": {
      "en-US": "Auto",
      "es-ES": "Auto",
      "ca-ES": "Auto",
      "it-IT": "Auto",
      "fr-FR": "Auto",
      "pt-PT": "Auto",
      "pt-BR": "Auto",
      "zh-CN": "自动",
      "ru-RU": "Авто",
      "ja-JP": "自動"
  },
  "state_dry": {
      "en-US": "Dry",
      "es-ES": "Seco",
      "ca-ES": "Sec",
      "it-IT": "Secco",
      "fr-FR": "Sec",
      "pt-PT": "Seco",
      "pt-BR": "Seco",
      "zh-CN": "除湿",
      "ru-RU": "Осушение",
      "ja-JP": "除湿"
  },
  "state_fan_only": {
      "en-US": "Fan",
      "es-ES": "Ventilador",
      "ca-ES": "Ventilador",
      "it-IT": "Ventola",
      "fr-FR": "Ventilation",
      "pt-PT": "Ventoinha",
      "pt-BR": "Ventilador",
      "zh-CN": "送风",
      "ru-RU": "Вентилятор",
      "ja-JP": "送風"
  },
  "state_open": {
      "en-US": "Open",
      "es-ES": "Abierto",
      "ca-ES": "Obert",
      "it-IT": "Aperto",
      "fr-FR": "Ouvert",
      "pt-PT": "Aberto",
      "pt-BR": "Aberto",
      "zh-CN": "已打开",
      "ru-RU": "Открыто",
      "ja-JP": "開"
  },
  "state_opening": {
      "en-US": "Opening",
      "es-ES": "Abriendo",
      "ca-ES": "Obrint",
      "it-IT": "Apertura",
      "fr-FR": "Ouverture",
      "pt-PT": "A abrir",
      "pt-BR": "Abrindo",
      "zh-CN": "打开中",
      "ru-RU": "Открывается",
      "ja-JP": "開いています"
  },
  "state_closed": {
      "en-US": "Closed",
      "es-ES": "Cerrado",
      "ca-ES": "Tancat",
      "it-IT": "Chiuso",
      "fr-FR": "Fermé",
      "pt-PT": "Fechado",
      "pt-BR": "Fechado",
      "zh-CN": "已关闭",
      "ru-RU": "Закрыто",
      "ja-JP": "閉"
  },
  "state_closing": {
      "en-US": "Closing",
      "es-ES": "Cerrando",
      "ca-ES": "Tancant",
      "it-IT": "Chiusura",
      "fr-FR": "Fermeture",
      "pt-PT": "A fechar",
      "pt-BR": "Fechando",
      "zh-CN": "关闭中",
      "ru-RU": "Закрывается",
      "ja-JP": "閉じています"
  },
  "state_locked": {
      "en-US": "Locked",
      "es-ES": "Bloqueada",
      "ca-ES": "Bloquejada",
      "it-IT": "Bloccata",
      "fr-FR": "Verrouillée",
      "pt-PT": "Trancada",
      "pt-BR": "Trancada",
      "zh-CN": "已锁定",
      "ru-RU": "Заперто",
      "ja-JP": "施錠"
  },
  "state_unlocked": {
      "en-US": "Unlocked",
      "es-ES": "Desbloqueada",
      "ca-ES": "Desbloquejada",
      "it-IT": "Sbloccata",
      "fr-FR": "Déverrouillée",
      "pt-PT": "Destrancada",
      "pt-BR": "Destrancada",
      "zh-CN": "已解锁",
      "ru-RU": "Отперто",
      "ja-JP": "解錠"
  },
  "state_locking": {
      "en-US": "Locking",
      "es-ES": "Bloqueando",
      "ca-ES": "Bloquejant",
      "it-IT": "Bloccaggio",
      "fr-FR": "Verrouillage",
      "pt-PT": "A trancar",
      "pt-BR": "Trancando",
      "zh-CN": "锁定中",
      "ru-RU": "Запирается",
      "ja-JP": "施錠中"
  },
  "state_unlocking": {
      "en-US": "Unlocking",
      "es-ES": "Desbloqueando",
      "ca-ES": "Desbloquejant",
      "it-IT": "Sbloccaggio",
      "fr-FR": "Déverrouillage",
      "pt-PT": "A destrancar",
      "pt-BR": "Destrancando",
      "zh-CN": "解锁中",
      "ru-RU": "Отпирается",
      "ja-JP": "解錠中"
  },
  "state_jammed": {
      "en-US": "Jammed",
      "es-ES": "Atascada",
      "ca-ES": "Encallada",
      "it-IT": "Inceppata",
      "fr-FR": "Bloquée",
      "pt-PT": "Encravada",
      "pt-BR": "Emperrada",
      "zh-CN": "卡住",
      "ru-RU": "Заклинило",
      "ja-JP": "ロック不良"
  },
  "state_disarmed": {
      "en-US": "Disarmed",
      "es-ES": "Desarmada",
      "ca-ES": "Desarmada",
      "it-IT": "Disarmato",
      "fr-FR": "Désarmée",
      "pt-PT": "Desarmado",
      "pt-BR": "Desarmado",
      "zh-CN": "已撤防",
      "ru-RU": "Снято с охраны",
      "ja-JP": "解除"
  },
  "state_armed_home": {
      "en-US": "Armed home",
      "es-ES": "Armada en casa",
      "ca-ES": "Armada a casa",
      "it-IT": "Armato casa",
      "fr-FR": "Armée maison",
      "pt-PT": "Armado em casa",
      "pt-BR": "Armado em casa",
      "zh-CN": "在家布防",
      "ru-RU": "Охрана дома",
      "ja-JP": "在宅警戒"
  },
  "state_armed_away": {
      "en-US": "Armed away",
      "es-ES": "Armada fuera",
      "ca-ES": "Armada fora",
      "it-IT": "Armato fuori",
      "fr-FR": "Armée absent",
      "pt-PT": "Armado ausente",
      "pt-BR": "Armado ausente",
      "zh-CN": "离家布防",
      "ru-RU": "Охрана вне дома",
      "ja-JP": "外出警戒"
  },
  "state_armed_night": {
      "en-US": "Armed night",
      "es-ES": "Armada noche",
      "ca-ES": "Armada nit",
      "it-IT": "Armato notte",
      "fr-FR": "Armée nuit",
      "pt-PT": "Armado noite",
      "pt-BR": "Armado noite",
      "zh-CN": "夜间布防",
      "ru-RU": "Ночная охрана",
      "ja-JP": "夜間警戒"
  },
  "state_armed_vacation": {
      "en-US": "Armed vacation",
      "es-ES": "Armada vacaciones",
      "ca-ES": "Armada vacances",
      "it-IT": "Armato vacanza",
      "fr-FR": "Armée vacances",
      "pt-PT": "Armado férias",
      "pt-BR": "Armado férias",
      "zh-CN": "度假布防",
      "ru-RU": "Охрана отпуск",
      "ja-JP": "休暇警戒"
  },
  "state_armed_custom_bypass": {
      "en-US": "Armed custom",
      "es-ES": "Armada personal.",
      "ca-ES": "Armada personal.",
      "it-IT": "Armato person.",
      "fr-FR": "Armée perso.",
      "pt-PT": "Armado person.",
      "pt-BR": "Armado person.",
      "zh-CN": "自定义布防",
      "ru-RU": "Охрана польз.",
      "ja-JP": "カスタム警戒"
  },
  "state_arming": {
      "en-US": "Arming",
      "es-ES": "Armando",
      "ca-ES": "Armant",
      "it-IT": "Inserimento",
      "fr-FR": "Armement",
      "pt-PT": "A armar",
      "pt-BR": "Armando",
      "zh-CN": "布防中",
      "ru-RU": "Постановка",
      "ja-JP": "警戒中"
  },
  "state_disarming": {
      "en-US": "Disarming",
      "es-ES": "Desarmando",
      "ca-ES": "Desarmant",
      "it-IT": "Disinserimento",
      "fr-FR": "Désarmement",
      "pt-PT": "A desarmar",
      "pt-BR": "Desarmando",
      "zh-CN": "撤防中",
      "ru-RU": "Снятие",
      "ja-JP": "解除中"
  },
  "state_pending": {
      "en-US": "Pending",
      "es-ES": "Pendiente",
      "ca-ES": "Pendent",
      "it-IT": "In attesa",
      "fr-FR": "En attente",
      "pt-PT": "Pendente",
      "pt-BR": "Pendente",
      "zh-CN": "等待中",
      "ru-RU": "Ожидание",
      "ja-JP": "保留中"
  },
  "state_triggered": {
      "en-US": "Triggered",
      "es-ES": "Activada",
      "ca-ES": "Activada",
      "it-IT": "Scattato",
      "fr-FR": "Déclenchée",
      "pt-PT": "Disparado",
      "pt-BR": "Disparado",
      "zh-CN": "已触发",
      "ru-RU": "Тревога",
      "ja-JP": "作動"
  },
  "state_docked": {
      "en-US": "Docked",
      "es-ES": "En base",
      "ca-ES": "A la base",
      "it-IT": "In base",
      "fr-FR": "À la base",
      "pt-PT": "Na base",
      "pt-BR": "Na base",
      "zh-CN": "已回充",
      "ru-RU": "На базе",
      "ja-JP": "充電中"
  },
  "state_cleaning": {
      "en-US": "Cleaning",
      "es-ES": "Limpiando",
      "ca-ES": "Netejant",
      "it-IT": "Pulizia",
      "fr-FR": "Nettoyage",
      "pt-PT": "A limpar",
      "pt-BR": "Limpando",
      "zh-CN": "清扫中",
      "ru-RU": "Уборка",
      "ja-JP": "清掃中"
  },
  "state_returning": {
      "en-US": "Returning",
      "es-ES": "Volviendo",
      "ca-ES": "Tornant",
      "it-IT": "Ritorno",
      "fr-FR": "Retour",
      "pt-PT": "A regressar",
      "pt-BR": "Voltando",
      "zh-CN": "返回中",
      "ru-RU": "Возврат",
      "ja-JP": "帰還中"
  },
  "state_paused": {
      "en-US": "Paused",
      "es-ES": "En pausa",
      "ca-ES": "En pausa",
      "it-IT": "In pausa",
      "fr-FR": "En pause",
      "pt-PT": "Em pausa",
      "pt-BR": "Pausado",
      "zh-CN": "已暂停",
      "ru-RU": "Пауза",
      "ja-JP": "一時停止"
  },
  "state_idle": {
      "en-US": "Idle",
      "es-ES": "Inactivo",
      "ca-ES": "Inactiu",
      "it-IT": "Inattivo",
      "fr-FR": "Inactif",
      "pt-PT": "Inativo",
      "pt-BR": "Inativo",
      "zh-CN": "空闲",
      "ru-RU": "Ожидание",
      "ja-JP": "待機"
  },
  "state_stopped": {
      "en-US": "Stopped",
      "es-ES": "Detenido",
      "ca-ES": "Aturat",
      "it-IT": "Fermo",
      "fr-FR": "Arrêté",
      "pt-PT": "Parado",
      "pt-BR": "Parado",
      "zh-CN": "已停止",
      "ru-RU": "Остановлено",
      "ja-JP": "停止"
  },
  "state_error": {
      "en-US": "Error",
      "es-ES": "Error",
      "ca-ES": "Error",
      "it-IT": "Errore",
      "fr-FR": "Erreur",
      "pt-PT": "Erro",
      "pt-BR": "Erro",
      "zh-CN": "错误",
      "ru-RU": "Ошибка",
      "ja-JP": "エラー"
  },
  "Updated\nto Home Assistant": {
      "en-US": "Updated\nto Home Assistant",
      "es-ES": "Actualizado\nen Home Assistant",
      "ca-ES": "Actualitzat\na Home Assistant",
      "it-IT": "Aggiornato\na Home Assistant",
      "fr-FR": "Mis à jour\nsur Home Assistant",
      "pt-PT": "Atualizado\nno Home Assistant",
      "pt-BR": "Atualizado\nno Home Assistant",
      "zh-CN": "已更新\n到 Home Assistant",
      "ru-RU": "Обновлено\nв Home Assistant",
      "ja-JP": "Home Assistant に更新しました"
  },
  "areas": {
      "en-US": "Areas",
      "es-ES": "Áreas",
      "ca-ES": "Àrees",
      "it-IT": "Aree",
      "fr-FR": "Zones",
      "pt-PT": "Áreas",
      "pt-BR": "Áreas",
      "zh-CN": "区域",
      "ru-RU": "Зоны",
      "ja-JP": "エリア"
  },
  "No areas": {
      "en-US": "No areas",
      "es-ES": "No hay áreas",
      "ca-ES": "No hi ha àrees",
      "it-IT": "Nessuna area",
      "fr-FR": "Aucune zone",
      "pt-PT": "Nenhuma área",
      "pt-BR": "Nenhuma área",
      "zh-CN": "没有区域",
      "ru-RU": "Нет зон",
      "ja-JP": "エリアがありません"
  },
  "No Area": {
      "en-US": "No Area",
      "es-ES": "Sin área",
      "ca-ES": "Sense àrea",
      "it-IT": "Nessuna area",
      "fr-FR": "Sans zone",
      "pt-PT": "Sem área",
      "pt-BR": "Sem área",
      "zh-CN": "无区域",
      "ru-RU": "Без зоны",
      "ja-JP": "エリアなし"
  }
};

export function listTranslations() {
  return strings.name;
}

export function extendLocale(data) {
  logger.debug(data);
  for(let key in data) {
    strings[key] = data[key];
  }
}

export function t(key) {
  if(!strings[key]) return key;

  for(let ln of preferedLang) {
    if(strings[key][ln] === undefined) {
      if (ln === "pt-BR" && strings[key]["pt-PT"] !== undefined) return strings[key]["pt-PT"];
      continue;
    }
    return strings[key][ln];
  }

  return key;
}

/**
 * Label for an entity state / HVAC mode; the raw value when there is no translation.
 * @param {string} value entity state or HVAC mode
 * @returns {string} translated label, or the raw value
 */
export function tState(value) {
  const label = t("state_" + value);
  return label === "state_" + value ? value : label;
}
