/**
 * Every failure the SDK reports. `code` is stable and safe to branch on: one
 * of `RevFoxErrorCode`, or `http_<status>` when the backend answered with an
 * error and no recognisable body. `message` is for people.
 *
 * ```ts
 * try {
 *   await RevFox.purchase(product);
 * } catch (e) {
 *   if (e instanceof RevFoxError) {
 *     switch (e.code) {
 *       case RevFoxErrorCode.productAlreadyPurchased:
 *         await RevFox.restorePurchases();
 *         break;
 *       case RevFoxErrorCode.networkFailure:
 *         showOfflineNotice();
 *         break;
 *       default:
 *         showError(e.message);
 *     }
 *   }
 * }
 * ```
 */
export class RevFoxError extends Error {
  readonly code: string;

  /** What the store or backend said, beyond the SDK's own summary. */
  readonly userInfo: Record<string, string>;

  constructor(
    code: string,
    message: string,
    userInfo: Record<string, string> = {}
  ) {
    super(message);
    this.name = 'RevFoxError';
    this.code = code;
    this.userInfo = userInfo;
  }

  override toString(): string {
    const info = Object.keys(this.userInfo).length
      ? `, ${JSON.stringify(this.userInfo)}`
      : '';
    return `RevFoxError(${this.code}: ${this.message}${info})`;
  }
}

/**
 * The codes `RevFoxError.code` takes. Both stores report the same code where
 * they have an equivalent failure.
 */
export const RevFoxErrorCode = {
  // Setup and identity.
  notInitialized: 'not_initialized',
  alreadyInitialized: 'already_initialized',
  alreadyAnonymous: 'already_anonymous',
  invalidApiKey: 'invalid_api_key',
  invalidBaseUrl: 'invalid_base_url',
  insecureUrl: 'insecure_url',
  invalidCustomerId: 'invalid_customer_id',

  // Products and offers.
  packageNotFound: 'package_not_found',
  productNotFound: 'product_not_found',
  offerNotFound: 'offer_not_found',
  storeProductsUnavailable: 'store_products_unavailable',
  /** **iOS.** The customer isn't eligible for the offer. */
  offerIneligible: 'offer_ineligible',
  /** **iOS.** The App Store refused the offer: its identifier, price or signature is wrong. */
  invalidOffer: 'invalid_offer',
  /** **iOS.** A promotional offer and a win-back offer were both passed. */
  conflictingOffers: 'conflicting_offers',

  // Purchases.
  purchaseFailed: 'purchase_failed',
  purchaseInProgress: 'purchase_in_progress',
  purchasePending: 'purchase_pending',
  /** `purchase` was called with `transactionFinisher: 'manual'`. */
  purchaseUnavailable: 'purchase_unavailable',
  productAlreadyPurchased: 'product_already_purchased',
  /**
   * Purchases are turned off: by Screen Time on iOS, or Play Billing isn't
   * available on the Android device or Google account.
   */
  purchaseNotAllowed: 'purchase_not_allowed',
  /** The product isn't sold to this customer, for example in their country. */
  productUnavailable: 'product_unavailable',
  /** The store had a problem. Retrying later can succeed. */
  storeProblem: 'store_problem',
  /** **Android.** The device's Play Store is too old for the request. */
  featureNotSupported: 'feature_not_supported',
  /**
   * **Android.** Play refused the request as malformed, such as a replacement
   * mode the plan does not allow. A bug to fix, not a message for the
   * customer.
   */
  invalidPurchase: 'invalid_purchase',
  /** **Android.** The subscription passed as `replacing` isn't owned on this Google account. */
  oldSubscriptionNotFound: 'old_subscription_not_found',
  /** **iOS.** StoreKit's signature on a transaction didn't verify. */
  transactionUnverified: 'transaction_unverified',
  /** **iOS, observer mode.** StoreKit has no transaction with that id. */
  transactionNotFound: 'transaction_not_found',

  // Store sheets and app transaction (iOS).
  storeSheetFailed: 'store_sheet_failed',
  refundUnavailable: 'refund_unavailable',
  appTransactionUnavailable: 'app_transaction_unavailable',
  noWindowScene: 'no_window_scene',

  // Backend.
  networkFailure: 'network_failure',
  invalidResponse: 'invalid_response',
  receiptInvalid: 'receipt_invalid',
  receiptMalformed: 'receipt_malformed',
  receiptExpired: 'receipt_expired',
  storeMismatch: 'store_mismatch',
  productNotConfigured: 'product_not_configured',

  // The bridge.
  /** The call exists on the other platform only, or the platform has no RevFox SDK, such as the web. */
  unsupportedPlatform: 'unsupported_platform',
  /** **Android.** A purchase or store message needs a foreground activity. */
  noActivity: 'no_activity',
  /** **iOS.** Saving to the keychain failed. */
  keychainError: 'keychain_error',
} as const;

export type RevFoxErrorCode =
  (typeof RevFoxErrorCode)[keyof typeof RevFoxErrorCode];

/**
 * Turns what a rejected native promise throws into a `RevFoxError`. React
 * Native puts the reject code on `code`, and the native error's details on
 * `userInfo`.
 */
export function toRevFoxError(error: unknown): RevFoxError {
  if (error instanceof RevFoxError) return error;
  const e = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
    userInfo?: unknown;
  };
  const code = typeof e.code === 'string' ? e.code : 'unknown';
  const message = typeof e.message === 'string' ? e.message : String(error);
  const userInfo: Record<string, string> = {};
  if (e.userInfo && typeof e.userInfo === 'object') {
    for (const [key, value] of Object.entries(e.userInfo)) {
      if (typeof value === 'string') userInfo[key] = value;
    }
  }
  return new RevFoxError(code, message, userInfo);
}
