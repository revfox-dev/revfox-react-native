import { readFileSync } from 'fs';
import { join } from 'path';

import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// The native module, faked: each method records its call and answers with
// `mockAnswer`, the way the Flutter plugin's tests fake its method channel.
type Call = { method: string; args: unknown[] };
const mockCalls: Call[] = [];
let mockAnswer: (method: string, args: unknown[]) => unknown = () => null;
const mockEmitters: Record<string, ((value: unknown) => void) | undefined> = {};

jest.mock('../NativeRevFoxReactNative', () => {
  const emitter = (name: string) => (handler: (value: unknown) => void) => {
    mockEmitters[name] = handler;
    return { remove: () => delete mockEmitters[name] };
  };
  return {
    __esModule: true,
    default: new Proxy(
      {
        onCustomerUpdate: emitter('onCustomerUpdate'),
        onPurchaseIntent: emitter('onPurchaseIntent'),
        onLog: emitter('onLog'),
      } as Record<string | symbol, unknown>,
      {
        get(target, method) {
          if (method in target) return target[method];
          return (...args: unknown[]) => {
            mockCalls.push({ method: String(method), args });
            const sync = /^(start|stop)/.test(String(method));
            if (sync) return undefined;
            try {
              return Promise.resolve(mockAnswer(String(method), args));
            } catch (e) {
              return Promise.reject(e);
            }
          };
        },
      }
    ),
  };
});

import RevFox, {
  RevFoxError,
  RevFoxErrorCode,
  revfoxReactNativeVersion,
  type RevFoxCustomer,
} from '../index';

const customer = (id = 'c1', benefits = ['pro']) => ({
  id,
  isAnonymous: false,
  benefits,
  purchases: [
    {
      id: 'p1',
      productId: 'pro_monthly',
      store: 'APP_STORE',
      environment: 'SANDBOX',
      benefits: ['pro'],
      isActive: true,
      willRenew: true,
      inGracePeriod: false,
      ownership: 'FAMILY_SHARED',
      purchasedAt: 1700000000000,
      renewedAt: null,
      expiresAt: 1702592000000,
      unsubscribedAt: null,
      billingIssueDetectedAt: null,
      gracePeriodExpiresAt: 1702600000000,
      periodType: 'TRIAL',
      managementUrl: 'https://apps.apple.com/account/subscriptions',
      pendingProductId: 'pro_monthly',
    } as Record<string, unknown>,
  ],
});

const trial = {
  id: 'trial',
  kind: 'INTRODUCTORY',
  paymentMode: 'FREE_TRIAL',
  price: '0',
  displayPrice: 'Free',
  period: { unit: 'WEEK', value: 1 },
  periodCount: 1,
};

const product = {
  id: 'pro:monthly',
  kind: 'AUTO_RENEWABLE_SUBSCRIPTION',
  title: 'Pro',
  description: 'Everything',
  price: '9.99',
  displayPrice: '$9.99',
  currencyCode: 'USD',
  currencySymbol: '$',
  subscriptionPeriod: { unit: 'MONTH', value: 1 },
  subscriptionGroupId: 'pro',
  isFamilyShareable: false,
  introductoryOffer: trial,
  promotionalOffers: [],
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  mockCalls.length = 0;
  mockAnswer = () => null;
});

it('configure sends the configuration in wire form', async () => {
  await RevFox.configure({
    apiKey: 'key',
    baseUrl: 'https://revfox.example.com',
    transactionFinisher: 'manual',
    environment: 'sandbox',
    consumableProductIds: ['coins'],
  });

  expect(mockCalls).toEqual([
    {
      method: 'initialize',
      args: [
        {
          apiKey: 'key',
          baseUrl: 'https://revfox.example.com',
          customerId: null,
          transactionFinisher: 'MANUAL',
          allowInsecure: false,
          environment: 'SANDBOX',
          consumableProductIds: ['coins'],
          showStoreMessagesAutomatically: true,
          sdkVersion: revfoxReactNativeVersion,
        },
      ],
    },
  ]);
});

it('the reported version is the one package.json publishes', () => {
  const pkg = JSON.parse(
    readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')
  );
  expect(revfoxReactNativeVersion).toBe(pkg.version);
});

it('native errors surface as RevFoxError', async () => {
  mockAnswer = () => {
    throw Object.assign(new Error('No package "x".'), {
      code: 'package_not_found',
      userInfo: { packageId: 'x', ignored: 3 },
    });
  };

  const error = await RevFox.getPackage('x').catch((e: unknown) => e);
  expect(error).toBeInstanceOf(RevFoxError);
  expect(error).toMatchObject({
    code: 'package_not_found',
    message: 'No package "x".',
    userInfo: { packageId: 'x' },
  });
});

it('decodes customers', async () => {
  mockAnswer = () => customer();

  const decoded = await RevFox.logIn('c1');

  expect(mockCalls[0]).toEqual({ method: 'setCustomer', args: ['c1'] });
  expect(decoded.id).toBe('c1');
  expect(decoded.benefits).toEqual(['pro']);
  const purchase = decoded.purchases[0]!;
  expect(purchase.environment).toBe('sandbox');
  expect(purchase.ownership).toBe('familyShared');
  expect(purchase.purchasedAt).toEqual(new Date(1700000000000));
  expect(purchase.renewedAt).toBeNull();
  expect(purchase.periodType).toBe('trial');
  expect(purchase.managementUrl).toBe(
    'https://apps.apple.com/account/subscriptions'
  );
  expect(purchase.gracePeriodExpiresAt).toEqual(new Date(1702600000000));
  expect(purchase.pendingProductId).toBe('pro_monthly');
});

it('reads an older native SDK, or a new period type, as full price', async () => {
  const older = customer();
  const purchase = older.purchases[0]!;
  delete purchase.gracePeriodExpiresAt;
  delete purchase.managementUrl;
  delete purchase.pendingProductId;
  purchase.periodType = 'SOMETHING_NEW';
  mockAnswer = () => older;

  const decoded = (await RevFox.logIn('c1')).purchases[0]!;
  expect(decoded.periodType).toBe('normal');
  expect(decoded.managementUrl).toBeNull();
  expect(decoded.gracePeriodExpiresAt).toBeNull();
  expect(decoded.pendingProductId).toBeNull();
});

it('decodes products and their offers', async () => {
  mockAnswer = () => [product];

  const [decoded] = await RevFox.getProducts(['pro']);

  expect(mockCalls[0]).toEqual({ method: 'fetchProducts', args: [['pro']] });
  expect(decoded!.kind).toBe('autoRenewableSubscription');
  expect(decoded!.price).toBe(9.99);
  expect(decoded!.subscriptionPeriod!.unit).toBe('month');
  expect(decoded!.introductoryOffer!.paymentMode).toBe('freeTrial');
  expect(decoded!.introductoryOffer!.period.unit).toBe('week');
  expect(decoded!.isEligibleForIntroOffer).toBe(true);
  expect(decoded!.winBackOffers).toEqual([]);
  expect(decoded!.packageId).toBeNull();
});

it('purchase sends the product id and decodes each outcome', async () => {
  mockAnswer = () => [product];
  const [decoded] = await RevFox.getProducts(['pro']);

  mockAnswer = () => ({ status: 'userCancelled' });
  expect(
    await RevFox.purchase(decoded!, { offer: decoded!.introductoryOffer })
  ).toEqual({ status: 'cancelled' });
  expect(mockCalls.at(-1)).toEqual({
    method: 'purchase',
    args: [
      {
        productId: 'pro:monthly',
        packageId: null,
        offerId: 'trial',
        offerKind: 'INTRODUCTORY',
        promoOffer: null,
        appAccountToken: null,
        obfuscatedAccountId: null,
        isPersonalizedPrice: false,
        replacing: null,
      },
    ],
  });

  mockAnswer = () => ({ status: 'pending' });
  expect(await RevFox.purchase(decoded!)).toEqual({ status: 'pending' });

  mockAnswer = () => ({
    status: 'success',
    customer: customer(),
    transaction: {
      id: 't1',
      originalTransactionId: 't1',
      customerId: 'c1',
      ownerId: 'c1',
      environment: 'SANDBOX',
      store: 'PLAY_STORE',
      productId: 'pro:monthly',
      purchasedAt: 1700000000000,
      type: 'PURCHASE',
      price: 9,
      benefits: ['pro'],
      purchaseToken: 'token',
    },
  });
  const result = await RevFox.purchase(decoded!);
  expect(result.status).toBe('success');
  if (result.status !== 'success') return;
  expect(result.transaction.price).toBe(9);
  expect(result.transaction.purchaseToken).toBe('token');
  expect(result.transaction.jws).toBeNull();
  expect(result.customer.benefits).toEqual(['pro']);
});

it('an offer without phases on the wire is its own single phase', async () => {
  mockAnswer = () => [product];

  const offer = (await RevFox.getProducts(['pro']))[0]!.introductoryOffer!;

  expect(offer.tags).toEqual([]);
  expect(offer.phases).toHaveLength(1);
  expect(offer.phases[0]!.paymentMode).toBe('freeTrial');
  expect(offer.phases[0]!.periodCount).toBe(1);
});

it('decodes every offer phase, tags and win-back offers', async () => {
  const stepped = {
    ...trial,
    id: 'stepped',
    tags: ['winback'],
    phases: [
      {
        paymentMode: 'FREE_TRIAL',
        price: '0',
        displayPrice: 'Free',
        period: { unit: 'WEEK', value: 1 },
        periodCount: 1,
      },
      {
        paymentMode: 'PAY_AS_YOU_GO',
        price: '4.99',
        displayPrice: '$4.99',
        period: { unit: 'MONTH', value: 1 },
        periodCount: 3,
      },
    ],
  };
  const winBack = { ...trial, id: 'comeback', kind: 'WIN_BACK' };
  mockAnswer = () => [
    { ...product, introductoryOffer: stepped, winBackOffers: [winBack] },
  ];

  const [decoded] = await RevFox.getProducts(['pro']);

  const offer = decoded!.introductoryOffer!;
  expect(offer.tags).toEqual(['winback']);
  expect(offer.phases.map((p) => p.price)).toEqual([0, 4.99]);
  expect(offer.phases[1]!.periodCount).toBe(3);
  expect(decoded!.winBackOffers[0]!.kind).toBe('winBack');

  mockAnswer = () => ({ status: 'userCancelled' });
  await RevFox.purchase(decoded!, { offer: decoded!.winBackOffers[0] });
  expect((mockCalls.at(-1)!.args[0] as Record<string, unknown>).offerKind).toBe(
    'WIN_BACK'
  );
});

it('purchase sends a replacement, a promo offer and the personalised-price flag', async () => {
  mockAnswer = () => [product];
  const [decoded] = await RevFox.getProducts(['pro']);
  mockAnswer = () => ({ status: 'userCancelled' });

  await RevFox.purchase(decoded!, {
    isPersonalizedPrice: true,
    obfuscatedAccountId: 'acct',
    replacing: { oldProductId: 'pro:yearly', mode: 'withTimeProration' },
    promoOffer: {
      id: 'promo',
      keyId: 'KEY',
      nonce: '3F2504E0-4F89-11D3-9A0C-0305E82C3301',
      signature: 'c2lnbmF0dXJl',
      timestamp: 1700000000000,
    },
  });

  expect(mockCalls.at(-1)!.args[0]).toMatchObject({
    isPersonalizedPrice: true,
    obfuscatedAccountId: 'acct',
    replacing: { oldProductId: 'pro:yearly', mode: 'WITH_TIME_PRORATION' },
    promoOffer: { id: 'promo', signature: 'c2lnbmF0dXJl' },
  });
});

it('a product from a package is bought with that package', async () => {
  mockAnswer = () => ({
    id: 'pro',
    products: [{ ...product, packageId: 'pro' }],
  });
  const pkg = await RevFox.getPackage('pro');
  mockAnswer = () => ({ status: 'userCancelled' });

  await RevFox.purchase(pkg.products[0]!);

  expect(mockCalls.at(-1)!.args[0]).toMatchObject({
    productId: 'pro:monthly',
    packageId: 'pro',
  });
});

it('getPackages decodes the current package and its products by type', async () => {
  const yearly = { ...product, id: 'pro:yearly' };
  const coins = { ...product, id: 'coins', kind: 'CONSUMABLE' };
  mockAnswer = () => ({
    current: 'pro',
    all: [
      {
        id: 'pro',
        displayName: 'Pro',
        metadata: { title: 'Go Pro' },
        products: [product, yearly, coins],
        packageProducts: [
          { identifier: 'monthly', type: 'MONTHLY', storeIds: ['pro:monthly'] },
          // Linked as the whole Play subscription: matches its base plans.
          {
            identifier: 'annual',
            type: 'ANNUAL',
            storeIds: ['nothing', 'pro'],
          },
          { identifier: 'coins_100', type: 'CUSTOM', storeIds: ['coins'] },
          { identifier: 'new_kind', type: 'SOMETHING_NEW', storeIds: [] },
        ],
      },
      { id: 'other', products: [] },
    ],
  });

  const packages = await RevFox.getPackages();

  expect(Object.keys(packages.all)).toEqual(['pro', 'other']);
  const current = packages.current!;
  expect(current.id).toBe('pro');
  expect(current.metadata).toEqual({ title: 'Go Pro' });
  expect(current.monthly!.id).toBe('pro:monthly');
  expect(current.annual!.id).toBe('pro:monthly');
  expect(current.weekly).toBeNull();
  expect(current.productWithIdentifier('coins_100')!.kind).toBe('consumable');
  expect(current.packageProducts[3]!.type).toBe('custom');
  expect(packages.all.other!.displayName).toBeNull();
});

it('getPackages without a current package', async () => {
  mockAnswer = () => ({ all: [] });
  expect((await RevFox.getPackages()).current).toBeNull();
});

it('attribute setters name the field they set', async () => {
  await RevFox.setEmail('ada@example.com');
  await RevFox.setPushToken(null);
  await RevFox.setTrackingAuthorizationStatus('notDetermined');
  await RevFox.setAdjustID('adid');
  await RevFox.setAttributes({ plan: 'team', old: null });

  expect(mockCalls).toEqual([
    { method: 'setAttribute', args: ['email', 'ada@example.com'] },
    { method: 'setAttribute', args: ['pushToken', null] },
    {
      method: 'setAttribute',
      args: ['trackingAuthorizationStatus', 'notDetermined'],
    },
    { method: 'setAttribute', args: ['adjustID', 'adid'] },
    { method: 'setAttributes', args: [{ plan: 'team', old: null }] },
  ]);
});

async function decodedCustomer(): Promise<RevFoxCustomer> {
  const before = mockAnswer;
  mockAnswer = () => customer();
  const decoded = await RevFox.logIn('c1');
  mockAnswer = before;
  return decoded;
}

it('store UI calls send their arguments and decode their answers', async () => {
  await RevFox.showStoreMessages(['billingIssue', 'winBackOffer']);
  await RevFox.showStoreMessages();
  await RevFox.showManageSubscriptions({ subscriptionGroupId: 'pro' });

  const purchase = (await decodedCustomer()).purchases[0]!;
  mockAnswer = () => 'USER_CANCELLED';
  expect(await RevFox.beginRefundRequest(purchase)).toBe('userCancelled');

  mockAnswer = () => ({
    originalAppVersion: '1.0',
    originalPurchaseDate: 1600000000000,
    appVersion: '42',
    environment: 'PRODUCTION',
  });
  expect(await RevFox.appTransaction()).toEqual({
    originalAppVersion: '1.0',
    originalPurchaseDate: new Date(1600000000000),
    appVersion: '42',
    environment: 'production',
  });

  expect(mockCalls.slice(0, 3)).toEqual([
    {
      method: 'showStoreMessages',
      args: [['BILLING_ISSUE', 'WIN_BACK_OFFER']],
    },
    { method: 'showStoreMessages', args: [null] },
    { method: 'showManageSubscriptions', args: ['pro'] },
  ]);
  expect(mockCalls.at(-2)).toEqual({
    method: 'beginRefundRequest',
    args: ['p1'],
  });
});

it('isEligibleForIntroOffer asks for the product by id', async () => {
  mockAnswer = () => [product];
  const [decoded] = await RevFox.getProducts(['pro']);
  mockAnswer = () => true;

  expect(await RevFox.isEligibleForIntroOffer(decoded!)).toBe(true);
  expect(mockCalls.at(-1)).toEqual({
    method: 'isEligibleForIntroOffer',
    args: ['pro:monthly'],
  });
});

it('error code constants are the native wire codes', () => {
  expect(RevFoxErrorCode.purchaseNotAllowed).toBe('purchase_not_allowed');
  expect(RevFoxErrorCode.oldSubscriptionNotFound).toBe(
    'old_subscription_not_found'
  );
  expect(RevFoxErrorCode.unsupportedPlatform).toBe('unsupported_platform');
});

describe('customer update listeners', () => {
  it('share one native subscription and stop it with the last listener', async () => {
    const first = jest.fn();
    const second = jest.fn();

    const removeFirst = RevFox.addCustomerUpdateListener(first);
    const removeSecond = RevFox.addCustomerUpdateListener(second);
    await flush();

    expect(
      mockCalls.filter((c) => c.method === 'startCustomerUpdates')
    ).toHaveLength(1);
    mockEmitters.onCustomerUpdate!(customer('c1', ['pro']));
    expect(first).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1', benefits: ['pro'] })
    );
    expect(second).toHaveBeenCalledTimes(1);

    removeFirst();
    expect(mockEmitters.onCustomerUpdate).toBeDefined();
    removeSecond();
    expect(mockEmitters.onCustomerUpdate).toBeUndefined();
    expect(
      mockCalls.filter((c) => c.method === 'stopCustomerUpdates')
    ).toHaveLength(1);
  });

  it('catch a later listener up with the current customer', async () => {
    const first = jest.fn();
    const removeFirst = RevFox.addCustomerUpdateListener(first);
    // The native side replays the current customer to the shared subscription.
    mockEmitters.onCustomerUpdate!(customer('c1'));

    mockAnswer = (method) =>
      method === 'currentCustomer' ? customer('c1') : null;
    const later = jest.fn();
    const removeLater = RevFox.addCustomerUpdateListener(later);
    await flush();

    expect(first).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledTimes(1);
    expect((later.mock.calls[0]![0] as RevFoxCustomer).id).toBe('c1');
    removeFirst();
    removeLater();
  });
});

it('purchase intents arrive decoded', () => {
  const listener = jest.fn();
  const remove = RevFox.addPurchaseIntentListener(listener);

  mockEmitters.onPurchaseIntent!({ product, offer: trial });

  expect(mockCalls.at(-1)).toEqual({
    method: 'startPurchaseIntents',
    args: [],
  });
  expect(listener).toHaveBeenCalledWith(
    expect.objectContaining({
      product: expect.objectContaining({ id: 'pro:monthly' }),
      offer: expect.objectContaining({ id: 'trial', kind: 'introductory' }),
    })
  );
  remove();
  expect(mockCalls.at(-1)).toEqual({ method: 'stopPurchaseIntents', args: [] });
});

it('native logs reach the log handler with lower-case levels', async () => {
  const handler = jest.fn();
  await RevFox.setLogHandler(handler);
  mockEmitters.onLog!({ level: 'DEBUG', message: 'GET /v1/customer' });
  await RevFox.setLogHandler(null);

  expect(handler).toHaveBeenCalledWith('debug', 'GET /v1/customer');
  expect(mockEmitters.onLog).toBeUndefined();
  expect(mockCalls.map((c) => c.args)).toEqual([[true], [false]]);
});

it('log levels cross in upper case', async () => {
  await RevFox.setLogLevel('debug');
  expect(mockCalls).toEqual([{ method: 'setLogLevel', args: ['DEBUG'] }]);
});
