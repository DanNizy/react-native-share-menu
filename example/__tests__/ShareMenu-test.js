// `jest.resetModules()` re-runs the `react-native` factory, so the objects the
// tests mutate live outside it and are handed back on every require.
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

function createFakeNativeModule() {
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
  fake = createFakeNativeModule();
});

describe('when the Turbo Module is registered', () => {
  beforeEach(() => {
    mockTurboModuleRegistry.get.mockImplementation(name =>
      name === 'ShareMenu' || name === 'ShareMenuReactView' ? fake : null,
    );
  });

  it('resolves ShareMenu through TurboModuleRegistry', () => {
    const ShareMenu = require('react-native-share-menu').default;
    const callback = jest.fn();

    ShareMenu.getInitialShare(callback);

    expect(fake.getSharedText).toHaveBeenCalledWith(callback);
  });

  it('resolves ShareMenuReactView through TurboModuleRegistry', () => {
    const {ShareMenuReactView} = require('react-native-share-menu');

    ShareMenuReactView.openApp();

    expect(fake.openApp).toHaveBeenCalled();
  });
});

describe('when the Turbo Module is absent', () => {
  beforeEach(() => {
    mockTurboModuleRegistry.get.mockReturnValue(null);
    mockNativeModules.ShareMenu = fake;
    mockNativeModules.ShareMenuReactView = fake;
  });

  it('falls back to NativeModules.ShareMenu', () => {
    const ShareMenu = require('react-native-share-menu').default;
    const callback = jest.fn();

    ShareMenu.getInitialShare(callback);

    expect(fake.getSharedText).toHaveBeenCalledWith(callback);
  });

  it('falls back to NativeModules.ShareMenuReactView', () => {
    const {ShareMenuReactView} = require('react-native-share-menu');

    ShareMenuReactView.openApp();

    expect(fake.openApp).toHaveBeenCalled();
  });
});
