export {};

declare global {
  interface Window {
    /** 由 Electron preload 注入的桌面能力。 */
    lumiDesktop?: {
      isDesktop: boolean;
      /** 订阅音箱媒体键事件，返回取消订阅函数。 */
      onSpeakerKey: (callback: () => void) => () => void;
    };
  }
}
