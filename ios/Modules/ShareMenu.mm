#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(ShareMenu, RCTEventEmitter)

RCT_EXTERN_METHOD(getSharedText:(RCTResponseSenderBlock)callback)

@end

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
