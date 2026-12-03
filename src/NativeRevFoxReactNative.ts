import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

// The native module, implemented in ios/ and android/ over the RevFox iOS and
// Android SDKs. Method names match the Flutter plugin's method channel, and
// values cross in the same wire form: see codec.ts. Apps use `RevFox`, never
// this.

export interface Spec extends TurboModule {
  setLogLevel(level: string): Promise<void>;
  setLogHandlerEnabled(enabled: boolean): Promise<void>;

  initialize(configuration: CodegenTypes.UnsafeObject): Promise<void>;
  isInitialized(): Promise<boolean>;
  currentCustomerId(): Promise<string | null>;
  currentCustomer(): Promise<CodegenTypes.UnsafeObject | null>;
  setCustomer(id: string): Promise<CodegenTypes.UnsafeObject>;
  clearCustomer(): Promise<void>;

  setAttributes(attributes: CodegenTypes.UnsafeObject): Promise<void>;
  setAttribute(field: string, value: string | null): Promise<void>;
  collectDeviceIdentifiers(): Promise<void>;
  setAutomaticDeviceIdentifierCollectionEnabled(
    enabled: boolean
  ): Promise<void>;
  enableAdServicesAttributionTokenCollection(): Promise<void>;

  fetchProducts(ids: string[]): Promise<CodegenTypes.UnsafeObject[]>;
  fetchPackage(id: string): Promise<CodegenTypes.UnsafeObject>;
  fetchPackages(): Promise<CodegenTypes.UnsafeObject>;

  purchase(args: CodegenTypes.UnsafeObject): Promise<CodegenTypes.UnsafeObject>;
  eligibleWinBackOffers(
    productId: string
  ): Promise<CodegenTypes.UnsafeObject[]>;
  isEligibleForIntroOffer(productId: string): Promise<boolean>;
  submitAppStoreTransaction(
    transactionId: string
  ): Promise<CodegenTypes.UnsafeObject>;
  submitPlayStorePurchase(
    originalJson: string,
    signature: string
  ): Promise<CodegenTypes.UnsafeObject>;
  restorePurchases(): Promise<CodegenTypes.UnsafeObject>;

  showStoreMessages(types: string[] | null): Promise<void>;
  presentOfferCodeRedeemSheet(): Promise<void>;
  showManageSubscriptions(subscriptionGroupId: string | null): Promise<void>;
  beginRefundRequest(purchaseId: string): Promise<string>;
  appTransaction(): Promise<CodegenTypes.UnsafeObject>;

  /** Starts sending `onCustomerUpdate`, beginning with the current customer. */
  startCustomerUpdates(): void;
  stopCustomerUpdates(): void;
  /** Starts sending `onPurchaseIntent`. iOS only; a no-op on Android. */
  startPurchaseIntents(): void;
  stopPurchaseIntents(): void;

  readonly onCustomerUpdate: CodegenTypes.EventEmitter<CodegenTypes.UnsafeObject>;
  readonly onPurchaseIntent: CodegenTypes.EventEmitter<CodegenTypes.UnsafeObject>;
  readonly onLog: CodegenTypes.EventEmitter<{
    level: string;
    message: string;
  }>;
}

/** `null` where the app has no RevFox native module, such as on the web. */
export default TurboModuleRegistry.get<Spec>('RevFoxReactNative');
