#import "RevFoxReactNative.h"

#if __has_include("RevFoxReactNative-Swift.h")
#import "RevFoxReactNative-Swift.h"
#else
#import <RevFoxReactNative/RevFoxReactNative-Swift.h>
#endif

/// `nil` arguments cross to Swift as `NSNull`, as JavaScript's `null` would.
static id orNull(id value) { return value ?: [NSNull null]; }

@implementation RevFoxReactNative {
  RevFoxBridge *_bridge;
}

- (instancetype)init
{
  if (self = [super init]) {
    _bridge = [RevFoxBridge new];
    __weak RevFoxReactNative *weakSelf = self;
    _bridge.emitCustomerUpdate = ^(NSDictionary<NSString *, id> *value) {
      [weakSelf emitOnCustomerUpdate:value];
    };
    _bridge.emitPurchaseIntent = ^(NSDictionary<NSString *, id> *value) {
      [weakSelf emitOnPurchaseIntent:value];
    };
    _bridge.emitLog = ^(NSDictionary<NSString *, id> *value) {
      [weakSelf emitOnLog:value];
    };
  }
  return self;
}

+ (NSString *)moduleName
{
  return @"RevFoxReactNative";
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeRevFoxReactNativeSpecJSI>(params);
}

/// Runs `method` in Swift, answering the promise with its result or its
/// `RevFoxError`, whose user info React Native passes on as `userInfo`.
- (void)call:(NSString *)method
        args:(NSDictionary *)args
     resolve:(RCTPromiseResolveBlock)resolve
      reject:(RCTPromiseRejectBlock)reject
{
  [_bridge call:method
           args:args
        resolve:^(id result) {
          resolve(result);
        }
         reject:^(NSString *code, NSString *message, NSDictionary<NSString *, NSString *> *userInfo) {
           reject(code, message, [NSError errorWithDomain:@"RevFox" code:0 userInfo:userInfo]);
         }];
}

#pragma mark - Logging

- (void)setLogLevel:(NSString *)level resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setLogLevel" args:@{@"level" : level} resolve:resolve reject:reject];
}

- (void)setLogHandlerEnabled:(BOOL)enabled resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setLogHandlerEnabled" args:@{@"enabled" : @(enabled)} resolve:resolve reject:reject];
}

#pragma mark - Lifecycle and identity

- (void)initialize:(NSDictionary *)configuration resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"initialize" args:configuration resolve:resolve reject:reject];
}

- (void)isInitialized:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"isInitialized" args:@{} resolve:resolve reject:reject];
}

- (void)currentCustomerId:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"currentCustomerId" args:@{} resolve:resolve reject:reject];
}

- (void)currentCustomer:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"currentCustomer" args:@{} resolve:resolve reject:reject];
}

- (void)setCustomer:(NSString *)id resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setCustomer" args:@{@"id" : id} resolve:resolve reject:reject];
}

- (void)clearCustomer:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"clearCustomer" args:@{} resolve:resolve reject:reject];
}

#pragma mark - Attributes

- (void)setAttributes:(NSDictionary *)attributes resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setAttributes" args:@{@"attributes" : attributes} resolve:resolve reject:reject];
}

- (void)setAttribute:(NSString *)field
               value:(NSString *_Nullable)value
             resolve:(RCTPromiseResolveBlock)resolve
              reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setAttribute" args:@{@"field" : field, @"value" : orNull(value)} resolve:resolve reject:reject];
}

- (void)collectDeviceIdentifiers:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"collectDeviceIdentifiers" args:@{} resolve:resolve reject:reject];
}

- (void)setAutomaticDeviceIdentifierCollectionEnabled:(BOOL)enabled
                                              resolve:(RCTPromiseResolveBlock)resolve
                                               reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"setAutomaticDeviceIdentifierCollectionEnabled"
        args:@{@"enabled" : @(enabled)}
     resolve:resolve
      reject:reject];
}

- (void)enableAdServicesAttributionTokenCollection:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"enableAdServicesAttributionTokenCollection" args:@{} resolve:resolve reject:reject];
}

#pragma mark - Products

- (void)fetchProducts:(NSArray *)ids resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"fetchProducts" args:@{@"ids" : ids} resolve:resolve reject:reject];
}

- (void)fetchPackage:(NSString *)id resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"fetchPackage" args:@{@"id" : id} resolve:resolve reject:reject];
}

- (void)fetchPackages:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"fetchPackages" args:@{} resolve:resolve reject:reject];
}

#pragma mark - Purchases

- (void)purchase:(NSDictionary *)args resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"purchase" args:args resolve:resolve reject:reject];
}

- (void)eligibleWinBackOffers:(NSString *)productId
                      resolve:(RCTPromiseResolveBlock)resolve
                       reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"eligibleWinBackOffers" args:@{@"productId" : productId} resolve:resolve reject:reject];
}

- (void)isEligibleForIntroOffer:(NSString *)productId
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"isEligibleForIntroOffer" args:@{@"productId" : productId} resolve:resolve reject:reject];
}

- (void)submitAppStoreTransaction:(NSString *)transactionId
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"submitAppStoreTransaction" args:@{@"transactionId" : transactionId} resolve:resolve reject:reject];
}

- (void)submitPlayStorePurchase:(NSString *)originalJson
                      signature:(NSString *)signature
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"submitPlayStorePurchase"
        args:@{@"originalJson" : originalJson, @"signature" : signature}
     resolve:resolve
      reject:reject];
}

- (void)restorePurchases:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"restorePurchases" args:@{} resolve:resolve reject:reject];
}

#pragma mark - Store UI

- (void)showStoreMessages:(NSArray *_Nullable)types
                  resolve:(RCTPromiseResolveBlock)resolve
                   reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"showStoreMessages" args:@{@"types" : orNull(types)} resolve:resolve reject:reject];
}

- (void)presentOfferCodeRedeemSheet:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"presentOfferCodeRedeemSheet" args:@{} resolve:resolve reject:reject];
}

- (void)showManageSubscriptions:(NSString *_Nullable)subscriptionGroupId
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"showManageSubscriptions"
        args:@{@"subscriptionGroupId" : orNull(subscriptionGroupId)}
     resolve:resolve
      reject:reject];
}

- (void)beginRefundRequest:(NSString *)purchaseId
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"beginRefundRequest" args:@{@"purchaseId" : purchaseId} resolve:resolve reject:reject];
}

- (void)appTransaction:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self call:@"appTransaction" args:@{} resolve:resolve reject:reject];
}

#pragma mark - Events

- (void)startCustomerUpdates
{
  [_bridge startCustomerUpdates];
}

- (void)stopCustomerUpdates
{
  [_bridge stopCustomerUpdates];
}

- (void)startPurchaseIntents
{
  [_bridge startPurchaseIntents];
}

- (void)stopPurchaseIntents
{
  [_bridge stopPurchaseIntents];
}

@end
