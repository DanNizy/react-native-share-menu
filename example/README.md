# example

First install all dependencies by running `yarn install`.

To run the app on iOS:

- Run `cd ios/ && pod install`
- Run `yarn react-native run-ios`, or
- Open `example/ios/Test.xcworkspace` in Xcode and hit the "Run" button

To run the app on Android:

> **Android does not compile at the moment.** `package.json`'s `codegenConfig` makes React Native's
> autolinking `#include <RNShareMenuSpec.h>` in every New Architecture app — this one included, it sets
> `newArchEnabled=true` — while `android/build.gradle` applies no `com.facebook.react` plugin, so that
> header is never generated. Wiring up Android codegen is a follow-up.

- Have an Android emulator running (quickest way to get started), or a device connected
- `yarn react-native run-android`
- You may need to run `yarn start` (more information about this [here](https://facebook.github.io/react-native/docs/getting-started.html#troubleshooting-run))
