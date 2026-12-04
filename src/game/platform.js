// Слой-адаптер платформы. СЕЙЧАС все методы — пустые заглушки:
// реклама и SDK Яндекс Игр на этом этапе не подключены.
//
// Для интеграции YaGames достаточно реализовать эти методы (игровая логика не меняется):
//   init()            → await YaGames.init(); сохранить ysdk
//   gameplayStart()   → ysdk.features.GameplayAPI.start()
//   gameplayStop()    → ysdk.features.GameplayAPI.stop()
//   showInterstitial  → ysdk.adv.showFullscreenAdv(...)  (вызывается между уровнями)
//   showRewarded      → ysdk.adv.showRewardedVideo(...)
//   getLanguage()     → ysdk.environment.i18n.lang
// Во время показа рекламы игра должна вызывать pause()/resume() (см. Game.pauseForPlatform()).

export const platform = {
  name: 'local',
  async init() {
    return true;
  },
  gameplayStart() {},
  gameplayStop() {},
  /** Вызывается после победы над боссом, до экрана улучшений. Возвращает true, если реклама была показана. */
  async showInterstitial() {
    return false;
  },
  async showRewarded() {
    return false;
  },
  getLanguage() {
    return 'ru';
  },
};
