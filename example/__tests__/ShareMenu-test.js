/**
 * Exercises the library's own module resolution, so it must not mock
 * `react-native-share-menu`.
 */

// Held at module scope so `jest.resetModules()` re-exposes the same objects to
// a freshly required `index.js`.
const mockNativeModules = {};
const mockTurboModuleRegistry = {get: jest.fn()};

jest.mock('react-native', () => ({
  NativeModules: mockNativeModules,
  TurboModuleRegistry: mockTurboModuleRegistry,
  NativeEventEmitter: class {
    addListener() {
      return {remove: jest.fn()};
    }
  },
}));

function createFakeModule() {
  return {
    getSharedText: jest.fn(),
    openApp: jest.fn(),
    dismissExtension: jest.fn(),
    continueInApp: jest.fn(),
    data: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  };
}

let fake;

beforeEach(() => {
  jest.resetModules();
  mockTurboModuleRegistry.get.mockReset();
  Object.keys(mockNativeModules).forEach(key => delete mockNativeModules[key]);
  fake = createFakeModule();
});

describe('with a Turbo Module registered', () => {
  beforeEach(() => {
    mockTurboModuleRegistry.get.mockImplementation(name =>
      name === 'ShareMenu' || name === 'ShareMenuReactView' ? fake : null,
    );
  });

  it('resolves the share menu through the Turbo Module registry', () => {
    const ShareMenu = require('react-native-share-menu').default;
    const callback = jest.fn();

    ShareMenu.getInitialShare(callback);

    expect(fake.getSharedText).toHaveBeenCalledWith(callback);
  });

  it('resolves the share extension view through the Turbo Module registry', () => {
    const {ShareMenuReactView} = require('react-native-share-menu');

    ShareMenuReactView.openApp();

    expect(fake.openApp).toHaveBeenCalled();
  });
});

describe('without a Turbo Module registered', () => {
  beforeEach(() => {
    mockTurboModuleRegistry.get.mockReturnValue(null);
    mockNativeModules.ShareMenu = fake;
    mockNativeModules.ShareMenuReactView = fake;
  });

  it('falls back to NativeModules for the share menu', () => {
    const ShareMenu = require('react-native-share-menu').default;
    const callback = jest.fn();

    ShareMenu.getInitialShare(callback);

    expect(fake.getSharedText).toHaveBeenCalledWith(callback);
  });

  it('falls back to NativeModules for the share extension view', () => {
    const {ShareMenuReactView} = require('react-native-share-menu');

    ShareMenuReactView.openApp();

    expect(fake.openApp).toHaveBeenCalled();
  });
});
