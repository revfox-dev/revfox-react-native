#import "RevFoxExampleHarness.h"

#import <Security/Security.h>
#import <os/log.h>

@implementation RevFoxExampleHarness

+ (NSString *)moduleName
{
  return @"RevFoxExampleHarness";
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeRevFoxExampleHarnessSpecJSI>(params);
}

/// Wipes what the SDK persists, so an anonymous first launch can be reproduced
/// without reinstalling the app.
- (void)resetLocalState:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
  for (NSString *key in defaults.dictionaryRepresentation.allKeys) {
    if ([key hasPrefix:@"revfox."]) {
      [defaults removeObjectForKey:key];
    }
  }
  SecItemDelete((__bridge CFDictionaryRef) @{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService : @"com.revfox.sdk",
  });
  resolve(nil);
}

- (void)log:(NSString *)level message:(NSString *)message
{
  static os_log_t log;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    log = os_log_create("com.revfox.example", "Harness");
  });
  os_log_type_t type = [level isEqualToString:@"error"] ? OS_LOG_TYPE_ERROR
      : [level isEqualToString:@"warn"]                ? OS_LOG_TYPE_DEFAULT
                                                       : OS_LOG_TYPE_INFO;
  os_log_with_type(log, type, "%{public}@", message);
}

- (NSDictionary *)launchOptions
{
  NSMutableDictionary *options = [NSMutableDictionary new];
  [NSProcessInfo.processInfo.environment
      enumerateKeysAndObjectsUsingBlock:^(NSString *key, NSString *value, BOOL *stop) {
        if ([key hasPrefix:@"REVFOX_"]) {
          options[key] = value;
        }
      }];
  return options;
}

@end
