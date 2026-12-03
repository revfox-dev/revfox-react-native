import type {
  RevFoxAppTransaction,
  RevFoxCustomer,
  RevFoxEnvironment,
  RevFoxOffer,
  RevFoxOfferKind,
  RevFoxOfferPaymentMode,
  RevFoxOfferPhase,
  RevFoxOwnershipKind,
  RevFoxPackage,
  RevFoxPackageProduct,
  RevFoxPackageProductType,
  RevFoxPackages,
  RevFoxPeriodType,
  RevFoxPeriodUnit,
  RevFoxProduct,
  RevFoxProductKind,
  RevFoxPurchaseIntent,
  RevFoxPurchaseResult,
  RevFoxPurchaseStatus,
  RevFoxRefundRequestStatus,
  RevFoxSubscriptionPeriod,
  RevFoxTransaction,
} from './types';

// Decodes what the native side sends. Enums arrive as the native SDKs'
// SCREAMING_SNAKE names, dates as milliseconds since the epoch, decimals as
// strings so no precision is lost on the way. The same wire format the Flutter
// plugin reads.

export type Json = Record<string, unknown>;

/** `autoRenewableSubscription` → `AUTO_RENEWABLE_SUBSCRIPTION`. */
export function wireName(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();
}

/** `AUTO_RENEWABLE_SUBSCRIPTION` → `autoRenewableSubscription`. */
export function fromWireName(wire: string): string {
  return wire
    .toLowerCase()
    .replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function enumValue<T extends string>(
  values: readonly T[],
  wire: unknown,
  fallback?: T
): T {
  const name = typeof wire === 'string' ? fromWireName(wire) : undefined;
  const value = values.find((v) => v === name);
  if (value !== undefined) return value;
  if (fallback !== undefined) return fallback;
  throw new TypeError(`unknown value ${String(wire)}`);
}

const ENVIRONMENTS = ['production', 'sandbox'] as const;
const OWNERSHIP = ['purchased', 'familyShared'] as const;
const PERIOD_TYPES = [
  'normal',
  'trial',
  'intro',
  'promotional',
  'prepaid',
] as const;
const PERIOD_UNITS = ['day', 'week', 'month', 'year'] as const;
const PRODUCT_KINDS = [
  'consumable',
  'nonConsumable',
  'autoRenewableSubscription',
  'nonRenewableSubscription',
] as const;
const OFFER_KINDS = ['introductory', 'promotional', 'winBack'] as const;
const PAYMENT_MODES = ['payAsYouGo', 'payUpFront', 'freeTrial'] as const;
const PACKAGE_PRODUCT_TYPES = [
  'monthly',
  'annual',
  'sixMonth',
  'threeMonth',
  'twoMonth',
  'weekly',
  'lifetime',
  'custom',
] as const;
const REFUND_STATUSES = ['success', 'userCancelled'] as const;

function date(millis: unknown): Date | null {
  return typeof millis === 'number' ? new Date(millis) : null;
}

function requiredDate(millis: unknown, field: string): Date {
  const value = date(millis);
  if (!value) throw new TypeError(`${field} is missing`);
  return value;
}

function decimal(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  throw new TypeError(`not a decimal: ${String(value)}`);
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((s): s is string => typeof s === 'string')
    : [];
}

function list<T>(value: unknown, decode: (json: Json) => T): T[] {
  return Array.isArray(value) ? value.map((e) => decode(e as Json)) : [];
}

export function decodeCustomer(map: Json): RevFoxCustomer {
  return {
    id: map.id as string,
    isAnonymous: map.isAnonymous as boolean,
    benefits: strings(map.benefits),
    purchases: list(map.purchases, decodePurchaseStatus),
  };
}

export function decodePurchaseStatus(map: Json): RevFoxPurchaseStatus {
  return {
    id: map.id as string,
    productId: map.productId as string,
    store: map.store as string,
    environment: enumValue<RevFoxEnvironment>(ENVIRONMENTS, map.environment),
    benefits: strings(map.benefits),
    isActive: map.isActive as boolean,
    willRenew: map.willRenew as boolean,
    inGracePeriod: map.inGracePeriod as boolean,
    ownership: enumValue<RevFoxOwnershipKind>(OWNERSHIP, map.ownership),
    purchasedAt: requiredDate(map.purchasedAt, 'purchasedAt'),
    renewedAt: date(map.renewedAt),
    expiresAt: date(map.expiresAt),
    unsubscribedAt: date(map.unsubscribedAt),
    billingIssueDetectedAt: date(map.billingIssueDetectedAt),
    gracePeriodExpiresAt: date(map.gracePeriodExpiresAt),
    // A value this version does not know is treated as full price.
    periodType: enumValue<RevFoxPeriodType>(
      PERIOD_TYPES,
      map.periodType,
      'normal'
    ),
    managementUrl: optionalString(map.managementUrl),
    pendingProductId: optionalString(map.pendingProductId),
  };
}

function period(value: unknown): RevFoxSubscriptionPeriod | null {
  if (value == null) return null;
  const map = value as Json;
  return {
    unit: enumValue<RevFoxPeriodUnit>(PERIOD_UNITS, map.unit),
    value: map.value as number,
  };
}

function phase(map: Json): RevFoxOfferPhase {
  return {
    paymentMode: enumValue<RevFoxOfferPaymentMode>(
      PAYMENT_MODES,
      map.paymentMode
    ),
    price: decimal(map.price),
    displayPrice: map.displayPrice as string,
    period: period(map.period)!,
    periodCount: map.periodCount as number,
  };
}

export function decodeOffer(map: Json): RevFoxOffer {
  const first = phase(map);
  const phases = list(map.phases, phase);
  return {
    id: optionalString(map.id),
    kind: enumValue<RevFoxOfferKind>(OFFER_KINDS, map.kind),
    paymentMode: first.paymentMode,
    price: first.price,
    displayPrice: first.displayPrice,
    period: first.period,
    periodCount: first.periodCount,
    tags: strings(map.tags),
    phases: phases.length ? phases : [first],
  };
}

export function decodeProduct(map: Json): RevFoxProduct {
  const introductoryOffer =
    map.introductoryOffer == null
      ? null
      : decodeOffer(map.introductoryOffer as Json);
  return {
    id: map.id as string,
    kind: enumValue<RevFoxProductKind>(PRODUCT_KINDS, map.kind),
    title: map.title as string,
    description: map.description as string,
    price: decimal(map.price),
    displayPrice: map.displayPrice as string,
    currencyCode: optionalString(map.currencyCode),
    currencySymbol: optionalString(map.currencySymbol),
    subscriptionPeriod: period(map.subscriptionPeriod),
    subscriptionGroupId: optionalString(map.subscriptionGroupId),
    isFamilyShareable: map.isFamilyShareable as boolean,
    introductoryOffer,
    promotionalOffers: list(map.promotionalOffers, decodeOffer),
    winBackOffers: list(map.winBackOffers, decodeOffer),
    isEligibleForIntroOffer: introductoryOffer !== null,
    packageId: optionalString(map.packageId),
  };
}

export function decodeProducts(value: unknown): RevFoxProduct[] {
  return list(value, decodeProduct);
}

export function decodePackageProduct(map: Json): RevFoxPackageProduct {
  return {
    identifier: map.identifier as string,
    // A type this version does not know is treated as custom.
    type: enumValue<RevFoxPackageProductType>(
      PACKAGE_PRODUCT_TYPES,
      map.type,
      'custom'
    ),
    displayName: optionalString(map.displayName),
    storeIds: strings(map.storeIds),
  };
}

/** The package's methods and shorthands, which look products up by type. */
function withLookups(
  pkg: Omit<
    RevFoxPackage,
    | 'productOfType'
    | 'productWithIdentifier'
    | 'monthly'
    | 'annual'
    | 'sixMonth'
    | 'threeMonth'
    | 'twoMonth'
    | 'weekly'
    | 'lifetime'
  >
): RevFoxPackage {
  const storeProduct = (matches: RevFoxPackageProduct[]) => {
    const first = matches[0];
    if (!first) return null;
    for (const storeId of first.storeIds) {
      // A Play subscription linked as a whole matches each of its base plans,
      // which are named `productId:basePlanId`.
      const product = pkg.products.find(
        (p) => p.id === storeId || p.id.split(':')[0] === storeId
      );
      if (product) return product;
    }
    return null;
  };
  const productOfType = (type: RevFoxPackageProductType) =>
    storeProduct(pkg.packageProducts.filter((p) => p.type === type));
  const productWithIdentifier = (identifier: string) =>
    storeProduct(
      pkg.packageProducts.filter((p) => p.identifier === identifier)
    );
  return {
    ...pkg,
    productOfType,
    productWithIdentifier,
    get monthly() {
      return productOfType('monthly');
    },
    get annual() {
      return productOfType('annual');
    },
    get sixMonth() {
      return productOfType('sixMonth');
    },
    get threeMonth() {
      return productOfType('threeMonth');
    },
    get twoMonth() {
      return productOfType('twoMonth');
    },
    get weekly() {
      return productOfType('weekly');
    },
    get lifetime() {
      return productOfType('lifetime');
    },
  };
}

export function decodePackage(map: Json): RevFoxPackage {
  const metadata: Record<string, string> = {};
  for (const [key, value] of Object.entries((map.metadata as Json) ?? {})) {
    if (typeof value === 'string') metadata[key] = value;
  }
  return withLookups({
    id: map.id as string,
    displayName: optionalString(map.displayName),
    products: decodeProducts(map.products),
    metadata,
    packageProducts: list(map.packageProducts, decodePackageProduct),
  });
}

export function decodePackages(map: Json): RevFoxPackages {
  const all: Record<string, RevFoxPackage> = {};
  for (const pkg of list(map.all, decodePackage)) all[pkg.id] = pkg;
  const current = typeof map.current === 'string' ? all[map.current] : null;
  return { current: current ?? null, all };
}

export function decodeTransaction(map: Json): RevFoxTransaction {
  return {
    id: map.id as string,
    originalTransactionId: map.originalTransactionId as string,
    customerId: map.customerId as string,
    ownerId: map.ownerId as string,
    accountId: optionalString(map.accountId),
    environment: map.environment as string,
    store: map.store as string,
    productId: map.productId as string,
    productDisplayName: optionalString(map.productDisplayName),
    country: optionalString(map.country),
    purchasedAt: requiredDate(map.purchasedAt, 'purchasedAt'),
    expiresAt: date(map.expiresAt),
    price: optionalNumber(map.price),
    priceInPurchasedCurrency: optionalNumber(map.priceInPurchasedCurrency),
    amountPaid: optionalNumber(map.amountPaid),
    currency: optionalString(map.currency),
    type: map.type as string,
    renewalNumber: optionalNumber(map.renewalNumber),
    commissionPercentage: optionalNumber(map.commissionPercentage),
    taxPercentage: optionalNumber(map.taxPercentage),
    benefits: strings(map.benefits),
    jws: optionalString(map.jws),
    purchaseToken: optionalString(map.purchaseToken),
  };
}

export function decodeOffers(value: unknown): RevFoxOffer[] {
  return list(value, decodeOffer);
}

export function decodePurchaseIntent(map: Json): RevFoxPurchaseIntent {
  return {
    product: decodeProduct(map.product as Json),
    offer: map.offer == null ? null : decodeOffer(map.offer as Json),
  };
}

export function decodeAppTransaction(map: Json): RevFoxAppTransaction {
  return {
    originalAppVersion: map.originalAppVersion as string,
    originalPurchaseDate: requiredDate(
      map.originalPurchaseDate,
      'originalPurchaseDate'
    ),
    appVersion: map.appVersion as string,
    environment: enumValue<RevFoxEnvironment>(ENVIRONMENTS, map.environment),
  };
}

export function decodeRefundRequestStatus(
  wire: unknown
): RevFoxRefundRequestStatus {
  return enumValue<RevFoxRefundRequestStatus>(REFUND_STATUSES, wire);
}

export function decodePurchaseResult(map: Json): RevFoxPurchaseResult {
  switch (map.status) {
    case 'success':
      return {
        status: 'success',
        transaction: decodeTransaction(map.transaction as Json),
        customer: decodeCustomer(map.customer as Json),
      };
    case 'userCancelled':
      return { status: 'cancelled' };
    case 'pending':
      return { status: 'pending' };
    default:
      throw new TypeError(`unknown purchase status ${String(map.status)}`);
  }
}
