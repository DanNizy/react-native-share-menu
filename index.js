import { NativeModules, NativeEventEmitter, TurboModuleRegistry } from "react-native";

let ShareMenu;
try {
  ShareMenu = TurboModuleRegistry.getEnforcing('ShareMenu');
} catch (e) {
  ShareMenu = NativeModules.ShareMenu;
}

const EventEmitter = new NativeEventEmitter(ShareMenu);

const NEW_SHARE_EVENT_NAME = "NewShareEvent";

let ShareMenuReactViewNative;
try {
  ShareMenuReactViewNative = TurboModuleRegistry.getEnforcing('ShareMenuReactView');
} catch (e) {
  ShareMenuReactViewNative = NativeModules.ShareMenuReactView;
}

export const ShareMenuReactView = {
  dismissExtension(error = null) {
    ShareMenuReactViewNative.dismissExtension(error);
  },
  openApp() {
    ShareMenuReactViewNative.openApp();
  },
  continueInApp(extraData = null) {
    ShareMenuReactViewNative.continueInApp(extraData);
  },
  data() {
    return ShareMenuReactViewNative.data();
  },
};

export default {
  /**
   * @deprecated Use `getInitialShare` instead. This is here for backwards compatibility.
   */
  getSharedText(callback) {
    this.getInitialShare(callback);
  },
  getInitialShare(callback) {
    ShareMenu.getSharedText(callback);
  },
  addNewShareListener(callback) {
    const subscription = EventEmitter.addListener(
      NEW_SHARE_EVENT_NAME,
      callback
    );

    return subscription;
  },
};
