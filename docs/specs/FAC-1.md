# Spec: TypeScript specs, codegen config, and the iOS backwards-compatible Turbo Module

Child 1 of the approved spec for [issue #9](https://github.com/DanNizy/react-native-share-menu/issues/9)
(`docs/specs/9.md`). It ends in one pull request, in `DanNizy/react-native-share-menu`.

Everything the parent spec settled stays settled: one codegen library, `TurboModuleRegistry.get` with a
`NativeModules` fallback, specs as codegen input only, the legacy registration kept byte-for-byte outside the
`#ifdef`, Swift files untouched, `s.platforms` untouched, and a single New-Architecture-on iOS build and
screenshot (no legacy-architecture build). What this spec adds is the detail the parent delegated to the
implementer, verified against React Native 0.88.1's own sources this session rather than guessed.

## Problem

`react-native-share-menu` is an old-bridge library. On the current base, `index.js` resolves both native
modules with `const {ShareMenu} = NativeModules` and reaches into `NativeModules.ShareMenuReactView` on every
`ShareMenuReactView` call; `ios/Modules/ShareMenu.m` and `ios/Modules/ShareMenuReactView.m` register the Swift
classes with `RCT_EXTERN_MODULE`/`RCT_EXTERN_METHOD` and nothing else; `RNShareMenu.podspec` declares
`s.dependency "React"`; there is no `src/` directory and no `codegenConfig` key in `package.json` (which has
no `main`, no `scripts` and no `devDependencies`). Apps on the New Architecture therefore reach the library
only through the legacy interop layer.

This child delivers the JavaScript/TypeScript and iOS half of the migration: codegen input, Turbo Module
resolution with a fallback, iOS Turbo Module conformance, the podspec switch that wires codegen in, and the
first test in this repository that executes `index.js` itself. Android follows in child 2 of the parent spec.

## Approach

### Verified ground (React Native 0.88.1, the version `example/package.json` and `example/ios/Podfile.lock` pin)

Read this session from React Native 0.88.1 and `@react-native/codegen` 0.88.1, because four load-bearing
claims in the parent spec depend on them:

- **`install_modules_dependencies` exists and is what turns the `#ifdef` on.** `react_native_pods.rb` defines
  `install_modules_dependencies(spec, new_arch_enabled:)` and forwards to
  `NewArchitectureHelper.install_modules_dependencies(spec, true, ...)` — the deprecated parameter is ignored
  and `true` is always passed. That helper sets `spec.compiler_flags` to include `-DRCT_NEW_ARCH_ENABLED=1`,
  adds `OTHER_SWIFT_FLAGS = -DRCT_NEW_ARCH_ENABLED`, sets `CLANG_CXX_LANGUAGE_STANDARD` and the Yoga header
  search path, and adds the dependencies the generated code needs, including `React-Core`, `ReactCodegen`,
  `ReactCommon/turbomodule/core`, `RCTRequired`, `RCTTypeSafety` and `React-NativeModulesApple`. So after
  step 6 the `#ifdef` fires for this pod, and the `respond_to?` guard is only there for consumers on a React
  Native too old to define the helper.
- **The generated header is named after the codegen *library*, not the module.** `@react-native/codegen`'s
  `GenerateModuleObjCpp` writes one umbrella header per library, `<libraryName>.h`, so the library
  `RNShareMenuSpec` produces `RNShareMenuSpec.h`. Inside it, each spec file produces a protocol
  `<hasteModuleName>Spec` and a class `facebook::react::<hasteModuleName>SpecJSI`, where the haste module name
  is the spec file's basename. `src/NativeShareMenu.ts` therefore yields `NativeShareMenuSpecJSI` and
  `src/NativeShareMenuReactView.ts` yields `NativeShareMenuReactViewSpecJSI`, both declared in
  `RNShareMenuSpec.h`. Published libraries import exactly this way (`react-native-webview` imports
  `"RNCWebViewSpec/RNCWebViewSpec.h"`, `@braze/react-native-sdk` imports
  `<BrazeReactModuleSpec/BrazeReactModuleSpec.h>`), so the import in both `.mm` files is
  `#import <RNShareMenuSpec/RNShareMenuSpec.h>`.
- **The codegen types the parent spec chose are accepted.** `UnsafeObject` is in the codegen parsers' shared
  `emitCommonTypes` map (it emits a generic object annotation, as does `Object`), and the TypeScript parser's
  `parseTopLevelType` strips `null`/`undefined` out of a union and marks the remainder nullable, so
  `error: string | null` and `extraData: UnsafeObject | null` parse as nullable parameters. `UnsafeObject` is
  exported from `react-native/Libraries/Types/CodegenTypes` (and from the generated TypeScript declarations
  React Native ships), which is the import path the specs use.
- **A category is enough to add `getTurboModule:` to the Swift classes, with no change to the Swift files and
  no `-Swift.h` import.** `RCT_EXTERN_MODULE(objc_name, objc_supername)` expands, in `React/RCTBridgeModule.h`,
  to `objc_name : objc_supername @end @interface objc_name (RCTExternModule) <RCTBridgeModule> @end
  @implementation objc_name (RCTExternModule) …`. So the existing line
  `@interface RCT_EXTERN_MODULE(ShareMenu, RCTEventEmitter)` already declares `@interface ShareMenu :
  RCTEventEmitter` in that translation unit, and a second category declared after the file's closing `@end`
  can adopt `RCTTurboModule` and implement `getTurboModule:`. `RCTTurboModule` is declared in
  `<ReactCommon/RCTTurboModule.h>` (which `RNShareMenuSpec.h` already imports) and inherits
  `getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params` returning
  `std::shared_ptr<facebook::react::TurboModule>`.

This is why the parent spec's riskiest step has a concrete shape here instead of "whatever compiles". The
fallback it named — an Objective-C++ class conforming to the generated protocol and forwarding to Swift —
stays the escape hatch if the compiler disagrees, and still touches no Swift file.

### Decisions

**Conformance by category in the same `.mm`, not by a forwarding class.** Chosen because the macro expansion
above makes the Swift-backed class visible in the translation unit for free; the forwarding class would
duplicate every method signature and add a second module registration to keep in step. Settled by reading
`React/RCTBridgeModule.h` in React Native 0.88.1.

**Conformance is not accompanied by adopting the generated `NativeShareMenuSpec` protocol.** Adopting it would
make the compiler demand Objective-C method declarations the Swift class already provides through `@objc`
selectors, in a translation unit that deliberately does not import the Swift header. `ObjCTurboModule`
dispatches by selector at runtime, and the selectors are unchanged, so adopting `RCTTurboModule` alone is what
the module needs. Rejected alternative: importing `RNShareMenu-Swift.h` to adopt the full protocol — it makes
the Objective-C++ file depend on Swift compilation order for no behavioural gain.

**No `ios.modulesProvider` entry in `codegenConfig`.** It is optional in React Native 0.88.1's
`generateRCTModuleProviders`, which emits an empty mapping when a library omits it, and the two modules already
resolve by name in the example app today through the registration the `.mm` files keep. Adding it would be a
second place to keep the module-name-to-class mapping correct. Cheap to reverse if a later consumer needs it.

**The regenerated `example/ios/Podfile.lock` is committed.** It is tracked (it currently records
`RNShareMenu (6.0.0): - React`), and step 6 necessarily changes that entry, so leaving it uncommitted would
make `pod install` dirty the tree for everyone after this pull request.

**The new Jest test mocks `react-native` with a minimal factory, not with a spread of the real module.**
`index.js` imports exactly `NativeModules`, `NativeEventEmitter` and (after step 4) `TurboModuleRegistry`, so
the factory supplies those three and nothing else. Rejected alternative: `jest.requireActual('react-native')`
spread with overrides — it drags the real `NativeEventEmitter`, whose iOS invariants and native-module
assumptions are not what this test is about, into a test whose subject is module resolution.

## Steps

1. **Add `src/NativeShareMenu.ts`** (new file, new directory). It imports `TurboModule` as a type and
   `TurboModuleRegistry` from `react-native`, and `UnsafeObject` as a type from
   `react-native/Libraries/Types/CodegenTypes`. It exports
   `export interface Spec extends TurboModule` declaring exactly:
   `getSharedText(callback: (data: UnsafeObject) => void): void;`,
   `addListener(eventName: string): void;` and `removeListeners(count: number): void;`. It ends with
   `export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenu');` — the call expression codegen reads
   the native module name from. Nothing imports this file at runtime.

2. **Add `src/NativeShareMenuReactView.ts`** with the same imports and a `Spec` interface declaring exactly
   `dismissExtension(error: string | null): void;`, `openApp(): void;`,
   `continueInApp(extraData: UnsafeObject | null): void;` and `data(): Promise<UnsafeObject>;`, ending with
   `export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenuReactView');`. The two parameters are
   non-optional and nullable because the wrappers in `index.js` always pass a value, defaulting to `null`.
   These four methods are exactly the `RCT_EXTERN_METHOD` declarations in `ios/Modules/ShareMenuReactView.m`
   and the `@objc` selectors in `ios/Modules/ShareMenuReactView.swift` (`dismissExtension:`, `openApp`,
   `continueInApp:`, `data:reject:`). `getInitialShare` and `addNewShareListener` are JavaScript wrappers and
   stay out of both specs.

3. **Add `codegenConfig` to `package.json`**, one library and nothing else changed in the file:
   `"codegenConfig": { "name": "RNShareMenuSpec", "type": "modules", "jsSrcsDir": "src",
   "android": { "javaPackageName": "com.meedan" } }`. The Android key is set here because child 2 generates
   from the same library.

4. **Rewrite module resolution in `index.js`.** Extend the existing first-line import to
   `import { NativeModules, NativeEventEmitter, TurboModuleRegistry } from "react-native";`. Replace
   `const { ShareMenu } = NativeModules;` with
   `const ShareMenu = TurboModuleRegistry.get("ShareMenu") ?? NativeModules.ShareMenu;` and add, beside it,
   `const ShareMenuReactViewModule = TurboModuleRegistry.get("ShareMenuReactView") ??
   NativeModules.ShareMenuReactView;`. Point the four functions in the exported `ShareMenuReactView` object —
   `dismissExtension`, `openApp`, `continueInApp`, `data` — at that resolved binding instead of
   `NativeModules.ShareMenuReactView`. `new NativeEventEmitter(ShareMenu)`, `NEW_SHARE_EVENT_NAME`, the
   default export's `getSharedText` (with its `@deprecated` comment), `getInitialShare` and
   `addNewShareListener` keep their current bodies and the exported shape is unchanged.

5. **Convert `ios/Modules/ShareMenu.m` to `ios/Modules/ShareMenu.mm`** (rename, so the history follows the
   file). Keep the two `#import` lines, the `@interface RCT_EXTERN_MODULE(ShareMenu, RCTEventEmitter)` line,
   the `RCT_EXTERN_METHOD(getSharedText:(RCTResponseSenderBlock)callback)` line and the closing `@end`
   byte-for-byte. Append, after that `@end`:
   ```objc
   #ifdef RCT_NEW_ARCH_ENABLED
   #import <RNShareMenuSpec/RNShareMenuSpec.h>

   @interface ShareMenu (RCTTurboModuleConformance) <RCTTurboModule>
   @end

   @implementation ShareMenu (RCTTurboModuleConformance)

   - (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
       (const facebook::react::ObjCTurboModule::InitParams &)params
   {
     return std::make_shared<facebook::react::NativeShareMenuSpecJSI>(params);
   }

   @end
   #endif
   ```
   `ios/ShareMenu-Bridging-Header.h` and every file under `ios/Modules/*.swift` are not touched.

6. **Convert `ios/Modules/ShareMenuReactView.m` to `ios/Modules/ShareMenuReactView.mm`** the same way: the
   `#import`, the `@interface RCT_EXTERN_MODULE(ShareMenuReactView, NSObject)` line, all four
   `RCT_EXTERN_METHOD` lines and the `@end` unchanged, then the same `#ifdef RCT_NEW_ARCH_ENABLED` block with
   a category on `ShareMenuReactView` returning
   `std::make_shared<facebook::react::NativeShareMenuReactViewSpecJSI>(params)`.

7. **Switch `RNShareMenu.podspec` to `install_modules_dependencies`.** Replace the single
   `s.dependency "React"` line with the guarded pair — if the spec responds to `install_modules_dependencies`,
   call `install_modules_dependencies(s)`; otherwise `s.dependency "React-Core"`. `s.name`, `s.version`,
   `s.platforms` (`:ios => "9.0"`), `s.swift_version`, `s.source`, `s.source_files` (it already globs `.mm`)
   and `s.exclude_files` are left alone.

8. **Add `example/__tests__/ShareMenu-test.js`.** It must not mock `react-native-share-menu`; the point is to
   run `index.js`. It mocks `react-native` with a factory exposing `TurboModuleRegistry.get` as a `jest.fn()`,
   a mutable `NativeModules` object, and a stub `NativeEventEmitter` class whose `addListener` returns an
   object with a `remove` method. A shared helper builds the fake native module with `getSharedText`,
   `openApp`, `dismissExtension`, `continueInApp`, `data`, `addListener` and `removeListeners` as `jest.fn()`s.
   Two blocks, each calling `jest.resetModules()` and then requiring `react-native-share-menu` fresh:
   - *Turbo Module present*: `TurboModuleRegistry.get` returns the fake for both `"ShareMenu"` and
     `"ShareMenuReactView"`, `NativeModules` is empty. Asserts `getInitialShare(cb)` calls the fake's
     `getSharedText` with `cb`, and `ShareMenuReactView.openApp()` calls the fake's `openApp`.
   - *Turbo Module absent*: `TurboModuleRegistry.get` returns `null` and `NativeModules` carries the fakes
     under `ShareMenu` and `ShareMenuReactView`. Same two assertions.
   Each block fails if `index.js` stops consulting `TurboModuleRegistry` or stops falling back to
   `NativeModules`. The existing `example/__tests__/App-test.js` and `example/__tests__/Share-test.js` are not
   touched.

9. **Run `pod install` in `example/ios` and commit the regenerated `example/ios/Podfile.lock`.** Confirm in
   the same run that the generated sources appear under the example app's generated-codegen directory
   (`example/ios/build/generated/ios/RNShareMenuSpec/RNShareMenuSpec.h` and its `-generated.mm`) and that the
   header declares `NativeShareMenuSpec`/`NativeShareMenuSpecJSI` and
   `NativeShareMenuReactViewSpec`/`NativeShareMenuReactViewSpecJSI`. Generated artifacts themselves are build
   output and are not committed.

10. **Build, launch and screenshot the example app** on an iOS simulator from `example/ios/Test.xcworkspace`,
    scheme `Test`, bundle id `com.github.meedaan.ReactNativeShareMenuExample` — the New Architecture
    configuration the example app already is. Attach the screenshot of the launched app to the pull request.
    No New-Architecture-off build is made.

## Acceptance

- `src/NativeShareMenu.ts` and `src/NativeShareMenuReactView.ts` exist and declare exactly the methods their
  native classes implement — no `getInitialShare`, no `addNewShareListener`.
- `package.json` contains exactly one `codegenConfig` library, named `RNShareMenuSpec`, of type `modules`,
  with `jsSrcsDir` `src`.
- `pod install` in `example/ios` succeeds and emits `NativeShareMenuSpec` and `NativeShareMenuReactViewSpec`
  (protocols and `…SpecJSI` classes) into the example app's generated-codegen directory, and the regenerated
  `example/ios/Podfile.lock` is committed.
- `ios/Modules/ShareMenu.mm` and `ios/Modules/ShareMenuReactView.mm` exist, no `.m` counterpart remains, every
  `RCT_EXTERN_MODULE`/`RCT_EXTERN_METHOD` line is unchanged, and the Turbo Module conformance is inside
  `#ifdef RCT_NEW_ARCH_ENABLED`. No file under `ios/Modules/*.swift` and not
  `ios/ShareMenu-Bridging-Header.h` is modified.
- `cd example && yarn lint` and `cd example && yarn test --ci --no-watchman` pass, including the new
  `example/__tests__/ShareMenu-test.js`, whose two blocks fail if `index.js` stops resolving through
  `TurboModuleRegistry` or stops falling back to `NativeModules`.
- The example app builds and launches on an iOS simulator with the New Architecture on, and a screenshot of
  the launched app (the "React Native Share Menu" screen `example/App.js` renders) is attached to the pull
  request.
- The public JavaScript API is identical in shape: the `ShareMenuReactView` named export with
  `dismissExtension`, `openApp`, `continueInApp` and `data`, and the default export with `getSharedText`,
  `getInitialShare` and `addNewShareListener`.

## Validation

The project's gates are the three commands in `.factory/settings.json`, all run from `example`:
`yarn install --frozen-lockfile`, `yarn lint`, `yarn test --ci --no-watchman`. All three must pass. The iOS
evidence comes from the project's own device configuration (`.factory/device.json`), which installs,
pod-installs, starts Metro, builds, launches and screenshots the `Test` scheme.

One new test: `example/__tests__/ShareMenu-test.js`, described in step 8. It is worth writing because
`index.js`'s module resolution is the single place where this change can silently break every consumer who
has not enabled the New Architecture, nothing in the repository exercises `index.js` today (both existing
tests begin by mocking `react-native-share-menu`), and — since no legacy-architecture app build is made — it
is the only automated proof of the `NativeModules` fallback. No test is added for the `#ifdef` branches: a
compiler decides those, and the build in step 10 is what exercises them.

Note for the implementer: `example/node_modules/react-native-share-menu` is a `link:..` symlink to the
repository root, so the new test transforms `index.js` through `example/babel.config.js`. If Jest declines to
transform it, the fix is a `transformIgnorePatterns`-level adjustment in `example/package.json`'s Jest
config — not a change to `index.js`'s module syntax, and not a change to the two existing tests.

## Risks and rollback

- **Codegen may reject something in the specs.** `UnsafeObject`, the nullable non-optional parameters and the
  callback parameter were each checked against `@react-native/codegen` 0.88.1's parser this session, but only
  running codegen settles the whole file. It fails loudly at `pod install`, before anything is built.
- **The Objective-C++ conversion is the riskiest change.** The category pattern in steps 5 and 6 rests on the
  `RCT_EXTERN_MODULE` expansion declaring the class in the same translation unit, which was read from React
  Native 0.88.1's `React/RCTBridgeModule.h`. If it does not compile, the fallback the parent spec named
  stands: an Objective-C++ class conforming to the generated spec protocol and forwarding to the Swift
  implementation. The Swift files are not modified either way.
- **The podspec switch changes what `RNShareMenu` depends on**, and therefore `example/ios/Podfile.lock`.
  `install_modules_dependencies` adds `React-Core` and the codegen/TurboModule pods in place of the `React`
  umbrella pod, which already pulled `React-Core` in. If a consumer's React Native is too old to define the
  helper, the `respond_to?` guard keeps `React-Core`.
- **The `NativeModules` fallback is not proved by a build.** Per the maintainer's feedback only the New
  Architecture is built, so a regression in the legacy native path would be caught by the Jest test and by the
  fact that the legacy registration is untouched, not by a running legacy app. This narrowing is stated here
  so the pull request reviewer sees it.
- **Blast radius.** Every consumer goes through `index.js` and the two podspec-built modules. The change is
  additive: the `NativeModules` path survives as the fallback and the `RCT_EXTERN_MODULE` registration
  survives outside the `#ifdef`.
- **Rollback** is reverting the pull request. There is no persisted state, no migration and no generated
  artifact checked in; dropping `codegenConfig` alone returns the library to being an interop-layer module.

## Contract additions

- **`codegenConfig` in `package.json`.** Consumers who have not enabled the New Architecture never run Turbo
  Module codegen, so the key is inert for them; consumers who have enabled it get a generated spec for modules
  that already resolved under the same names `ShareMenu`/`ShareMenuReactView`, with the same methods and the
  same payloads. No existing value in `package.json` changes meaning.
- **`src/NativeShareMenu.ts` and `src/NativeShareMenuReactView.ts` as newly published files** — `.npmignore`
  excludes only `example` and `screenshots`, so they ship. They describe methods that already exist and are
  not imported at runtime, so no existing import path or behaviour changes.
- **The `install_modules_dependencies(s)` switch in `RNShareMenu.podspec`.** It is guarded by `respond_to?`
  and falls back to `s.dependency "React-Core"`, so a consumer on a React Native old enough to lack the helper
  still resolves a React dependency; `React-Core` is what the `React` umbrella pod resolved to in the first
  place. `s.platforms` is untouched, so no consumer loses a deployment target.

## Out of scope

- All Android work (steps 8-11 of the parent spec): `android/build.gradle`, `android/src/main/AndroidManifest.xml`,
  `ShareMenuModule.java`, `ShareMenuPackage.java`. That is child 2, which waits on this one.
- Bridgeless-mode configuration, as the issue says.
- Building, launching or screenshotting with the New Architecture disabled.
- Changing the public JavaScript API, the Swift implementations under `ios/Modules/`, the share-extension view
  controllers, `ios/ShareMenu-Bridging-Header.h`, or the native module names.
- Raising the podspec's deployment target, adding a TypeScript build step, adding a `main` field or scripts to
  `package.json`, or adding TypeScript to `example`'s lint or test configuration.
- Rewriting `example/__tests__/App-test.js` or `example/__tests__/Share-test.js`. They mock the library on
  purpose and keep covering the example app's own components.
- Checking generated codegen artifacts into the repository.
