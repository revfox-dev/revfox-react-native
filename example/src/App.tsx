import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import RevFox, {
  RevFoxError,
  type RevFoxCustomer,
  type RevFoxEnvironment,
  type RevFoxLogLevel,
  type RevFoxPackage,
  type RevFoxProduct,
} from '@revfox/react-native';

import Harness from '../harness/src/NativeRevFoxExampleHarness';

/**
 * A harness for exercising the SDK against a RevFox backend. Mirrors the
 * native iOS and Android examples, and the Flutter one, screen for screen.
 *
 * It can be driven without tapping through the UI: the native examples' launch
 * environment variables (iOS) and intent extras (Android) work here too. See
 * the README.
 */
const launch = Harness.launchOptions() as Record<string, string | undefined>;
const option = (key: string) => launch[key] || undefined;

const LOG_LEVELS: RevFoxLogLevel[] = [
  'verbose',
  'debug',
  'info',
  'warn',
  'error',
];
const ENVIRONMENTS: (RevFoxEnvironment | null)[] = [
  null,
  'production',
  'sandbox',
];

const log = {
  info: (message: string) => Harness.log('info', message),
  warn: (message: string) => Harness.log('warn', message),
  error: (message: string) => Harness.log('error', message),
};

/** `payAsYouGo` → `PAY_AS_YOU_GO`, as the native examples print it. */
const wireName = (name: string) =>
  name.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();

const orDash = (list: string[]) => (list.length ? list.join(', ') : '—');

/** What the store or backend said, beyond the SDK's own summary. */
const describe = (e: unknown) => {
  if (!(e instanceof RevFoxError)) return `failed: ${String(e)}`;
  const details = Object.entries(e.userInfo)
    .map(([key, value]) => `\n${key}: ${value}`)
    .join('');
  return `failed: ${e.code} — ${e.message}${details}`;
};

export default function App() {
  const dark = useColorScheme() === 'dark';
  const colors = dark ? darkColors : lightColors;

  const [baseUrl, setBaseUrl] = useState(
    option('REVFOX_BASE_URL') ?? 'http://127.0.0.1:8082'
  );
  const [apiKey, setApiKey] = useState(
    option('REVFOX_API_KEY') ??
      (Platform.OS === 'ios' ? 'rf_ios_dev_local' : '')
  );
  const [customerId, setCustomerId] = useState(
    option('REVFOX_CUSTOMER_ID') ?? ''
  );
  const [packageId, setPackageId] = useState(
    option('REVFOX_PACKAGE_ID') ?? 'pro'
  );
  const [logLevel, setLogLevel] = useState<RevFoxLogLevel>(
    LOG_LEVELS.find(
      (l) => l.toUpperCase() === option('REVFOX_LOG_LEVEL')?.toUpperCase()
    ) ?? 'verbose'
  );
  // Android only. Which entitlements to read. Sandbox by default: the harness
  // is for test purchases, and a release build would otherwise read
  // production and never show them. `null` lets the SDK decide from the
  // build type.
  const [environment, setEnvironment] = useState<RevFoxEnvironment | null>(
    'sandbox'
  );

  const [status, setStatus] = useState('Not initialized.');
  const [isInitialized, setIsInitialized] = useState(false);
  const [currentCustomerId, setCurrentCustomerId] = useState<string | null>(
    null
  );
  const [customer, setCustomer] = useState<RevFoxCustomer | null>(null);
  const [pkg, setPackage] = useState<RevFoxPackage | null>(null);
  const [packageStatus, setPackageStatus] = useState('No package loaded.');
  const [purchaseStatus, setPurchaseStatus] = useState(
    'No purchase attempted.'
  );
  const [purchasingProductId, setPurchasingProductId] = useState<string | null>(
    null
  );
  const [restoreStatus, setRestoreStatus] = useState('No restore attempted.');

  /**
   * `isInitialized` and `currentCustomerId` live on the native side, so they
   * are re-read whenever something might have changed them.
   */
  const refreshStatus = useCallback(async () => {
    setIsInitialized(await RevFox.isConfigured());
    setCurrentCustomerId(await RevFox.getCustomerId());
  }, []);

  const initialize = async () => {
    await RevFox.setLogLevel(logLevel);
    try {
      await RevFox.configure({
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim(),
        customerId: customerId.trim() || null,
        allowInsecure: true,
        environment,
      });
      setStatus('Initialized. Waiting for backend sync…');
    } catch (e) {
      setStatus(describe(e));
    }
    await refreshStatus();
  };

  const fetchPackage = async (): Promise<RevFoxPackage | null> => {
    const id = packageId.trim();
    setPackageStatus(`Fetching ${id}…`);
    try {
      const fetched = await RevFox.getPackage(id);
      setPackage(fetched);
      setPackageStatus(`Loaded ${fetched.products.length} product(s).`);
      log.info(
        `package id=${fetched.id} ` +
          `products=${fetched.products.map((p) => p.id).join(',')} ` +
          `prices=${fetched.products.map((p) => p.displayPrice).join(',')}`
      );
      return fetched;
    } catch (e) {
      setPackage(null);
      setPackageStatus(describe(e));
      log.error(`package fetch failed: ${describe(e)}`);
      return null;
    }
  };

  const purchase = async (product: RevFoxProduct) => {
    setPurchasingProductId(product.id);
    setPurchaseStatus(`Purchasing ${product.id}…`);
    try {
      const result = await RevFox.purchase(product);
      switch (result.status) {
        case 'success': {
          const { transaction, customer: purchased } = result;
          setPurchaseStatus(
            `success · tx ${transaction.id} · type ${transaction.type}\n` +
              `benefits: ${orDash(purchased.benefits)}`
          );
          log.info(
            `purchase success product=${product.id} tx=${transaction.id} ` +
              `env=${transaction.environment} ` +
              `benefits=${purchased.benefits.join(',')} ` +
              `purchases=${purchased.purchases.length}`
          );
          break;
        }
        case 'cancelled':
          setPurchaseStatus('cancelled');
          log.info('purchase cancelled');
          break;
        case 'pending':
          setPurchaseStatus('pending — waiting on approval');
          log.info('purchase pending');
      }
    } catch (e) {
      setPurchaseStatus(describe(e));
      log.error(`purchase failed ${describe(e)}`);
    } finally {
      setPurchasingProductId(null);
    }
  };

  const restore = async () => {
    setRestoreStatus('Restoring…');
    try {
      const restored = await RevFox.restorePurchases();
      setRestoreStatus(
        `restored · ${restored.purchases.length} purchase(s)\n` +
          `benefits: ${orDash(restored.benefits)}`
      );
      log.info(
        `restore success benefits=${restored.benefits.join(',')} ` +
          `purchases=${restored.purchases.length}`
      );
    } catch (e) {
      setRestoreStatus(describe(e));
      log.error(`restore failed ${describe(e)}`);
    }
  };

  /**
   * Wipes what the SDK persists, so an anonymous first launch can be
   * reproduced without reinstalling the app.
   */
  const resetLocalState = async () => {
    await Harness.resetLocalState();
    setCustomer(null);
    setStatus('Local state cleared. Relaunch the app to initialize again.');
  };

  // The launch actions read the fields' initial values, once.
  const launchActions = useRef({
    initialize,
    fetchPackage,
    purchase,
    resetLocalState,
  });

  useEffect(() => {
    // Everything the SDK has to say, including every request and response.
    RevFox.setLogLevel(logLevel);
    const remove = RevFox.addCustomerUpdateListener((update) => {
      setCustomer(update);
      setStatus('Customer update received.');
      refreshStatus();
      log.info(
        `customer update id=${update.id} anonymous=${update.isAnonymous} ` +
          `benefits=${update.benefits.join(',')} ` +
          `purchases=${update.purchases.length}`
      );
    });
    refreshStatus();

    (async () => {
      const actions = launchActions.current;
      if (option('REVFOX_RESET')) await actions.resetLocalState();
      if (option('REVFOX_AUTO_INITIALIZE')) await actions.initialize();
      const fetched = option('REVFOX_AUTO_FETCH_PACKAGE')
        ? await actions.fetchPackage()
        : null;
      const productId = option('REVFOX_AUTO_PURCHASE');
      if (productId) {
        const product = fetched?.products.find((p) => p.id === productId);
        if (product) await actions.purchase(product);
        else {
          log.warn(`auto purchase: no product ${productId} in the package`);
        }
      }
    })();
    return remove;
    // Runs once: logLevel is the launch value here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLogLevel = (level: RevFoxLogLevel) => {
    setLogLevel(level);
    RevFox.setLogLevel(level);
  };

  const ui = { colors };
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: colors.text }]}>
          RevFox Example
        </Text>

        <Section {...ui} title="Configuration">
          <Picker
            {...ui}
            label="Log level"
            options={LOG_LEVELS}
            selected={logLevel}
            describe={(level) => level.toUpperCase()}
            onChange={changeLogLevel}
          />
          {Platform.OS === 'android' && (
            <Picker
              {...ui}
              label="Environment"
              options={ENVIRONMENTS}
              selected={environment}
              describe={(env) => env?.toUpperCase() ?? 'AUTO'}
              onChange={setEnvironment}
            />
          )}
          <Field
            {...ui}
            label="Base URL"
            value={baseUrl}
            onChange={setBaseUrl}
            keyboardType="url"
          />
          <Field {...ui} label="API key" value={apiKey} onChange={setApiKey} />
          <Field
            {...ui}
            label="Customer ID"
            value={customerId}
            onChange={setCustomerId}
            placeholder="anonymous"
          />
        </Section>

        <Section
          {...ui}
          footer="Reset clears the stored anonymous ID, API key hash and cached customer. Relaunch the app afterwards — initialize only runs once per process."
        >
          <Button {...ui} title="Initialize" onPress={initialize} />
          <Button
            {...ui}
            title="Reset local state"
            onPress={resetLocalState}
            destructive
          />
        </Section>

        <Section {...ui} title="Status">
          <Mono {...ui}>{status}</Mono>
          <Labeled
            {...ui}
            label="isInitialized"
            value={String(isInitialized)}
          />
          <Labeled
            {...ui}
            label="currentCustomerId"
            value={currentCustomerId ?? '—'}
          />
        </Section>

        <Section {...ui} title="Package">
          <Field
            {...ui}
            label="Identifier"
            value={packageId}
            onChange={setPackageId}
            placeholder="pro"
          />
          <Button {...ui} title="Fetch package" onPress={fetchPackage} />
          <Mono {...ui}>{packageStatus}</Mono>
        </Section>

        {pkg && (
          <>
            <Header
              {...ui}
            >{`Products in ${pkg.displayName ?? pkg.id}`}</Header>
            {pkg.products.map((product) => (
              <ProductRow
                {...ui}
                key={product.id}
                product={product}
                enabled={purchasingProductId === null}
                onBuy={() => purchase(product)}
              />
            ))}
            <Section {...ui} title="Purchase">
              <Mono {...ui}>{purchaseStatus}</Mono>
            </Section>
          </>
        )}

        <Section {...ui} title="Restore">
          <Button {...ui} title="Restore purchases" onPress={restore} />
          <Mono {...ui}>{restoreStatus}</Mono>
        </Section>

        {customer && (
          <>
            <Section {...ui} title="Customer">
              <Labeled {...ui} label="id" value={customer.id} />
              <Labeled
                {...ui}
                label="isAnonymous"
                value={String(customer.isAnonymous)}
              />
              <Labeled
                {...ui}
                label="benefits"
                value={orDash(customer.benefits)}
              />
            </Section>
            <Header
              {...ui}
            >{`Purchases (${customer.purchases.length})`}</Header>
            {customer.purchases.map((p) => (
              <Card {...ui} key={p.id}>
                <Text style={[styles.bold, { color: colors.text }]}>
                  {p.productId}
                </Text>
                <Caption {...ui}>
                  {`${p.store} · active: ${p.isActive} · renews: ${p.willRenew}`}
                </Caption>
                <Caption {...ui}>
                  {`expires: ${p.expiresAt?.toLocaleString() ?? 'never'}`}
                </Caption>
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// region Form pieces

type Colors = typeof lightColors;
type UI = { colors: Colors };

function ProductRow({
  colors,
  product,
  enabled,
  onBuy,
}: UI & { product: RevFoxProduct; enabled: boolean; onBuy: () => void }) {
  const period = product.subscriptionPeriod;
  const offer = product.introductoryOffer;
  return (
    <Card colors={colors}>
      <View style={styles.row}>
        <Text style={[styles.bold, styles.grow, { color: colors.text }]}>
          {product.title}
        </Text>
        <Text style={{ color: colors.text }}>{product.displayPrice}</Text>
      </View>
      <Caption colors={colors}>{product.id}</Caption>
      {product.description ? (
        <Caption colors={colors}>{product.description}</Caption>
      ) : null}
      {period && (
        <Caption
          colors={colors}
        >{`every ${period.value} ${period.unit}`}</Caption>
      )}
      {offer && (
        <Caption colors={colors}>
          {`intro: ${wireName(offer.paymentMode)} · ` +
            `${offer.periodCount}×${offer.period.value} ${offer.period.unit}`}
        </Caption>
      )}
      <View style={styles.row}>
        <Button
          colors={colors}
          title={`Buy ${product.displayPrice}`}
          onPress={onBuy}
          disabled={!enabled}
        />
      </View>
    </Card>
  );
}

function Section({
  colors,
  title,
  footer,
  children,
}: UI & { title?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title && <Header colors={colors}>{title}</Header>}
      <Card colors={colors}>{children}</Card>
      {footer && <Caption colors={colors}>{footer}</Caption>}
    </View>
  );
}

function Card({ colors, children }: UI & { children: ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      {children}
    </View>
  );
}

function Header({ colors, children }: UI & { children: string }) {
  return (
    <Text style={[styles.header, { color: colors.accent }]}>
      {children.toUpperCase()}
    </Text>
  );
}

function Caption({ colors, children }: UI & { children: ReactNode }) {
  return (
    <Text style={[styles.caption, { color: colors.muted }]}>{children}</Text>
  );
}

function Mono({ colors, children }: UI & { children: string }) {
  return <Text style={[styles.mono, { color: colors.text }]}>{children}</Text>;
}

function Labeled({
  colors,
  label,
  value,
}: UI & { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={{ color: colors.text }}>{label}</Text>
      <Text
        style={[styles.mono, styles.grow, styles.end, { color: colors.muted }]}
      >
        {value}
      </Text>
    </View>
  );
}

function Field({
  colors,
  label,
  value,
  onChange,
  placeholder,
  keyboardType = 'default',
}: UI & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'url';
}) {
  return (
    <View>
      <Text style={[styles.caption, { color: colors.muted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.input,
          { color: colors.text, borderColor: colors.border },
        ]}
      />
    </View>
  );
}

function Picker<T>({
  colors,
  label,
  options,
  selected,
  describe: name,
  onChange,
}: UI & {
  label: string;
  options: T[];
  selected: T;
  describe: (option: T) => string;
  onChange: (option: T) => void;
}) {
  return (
    <View>
      <Text style={[styles.caption, { color: colors.muted }]}>{label}</Text>
      <View style={styles.chips}>
        {options.map((each) => {
          const on = each === selected;
          return (
            <Pressable
              key={name(each)}
              onPress={() => onChange(each)}
              style={[
                styles.chip,
                { borderColor: on ? colors.accent : colors.border },
                on && { backgroundColor: colors.accent },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: on ? colors.onAccent : colors.text },
                ]}
              >
                {name(each)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Button({
  colors,
  title,
  onPress,
  disabled,
  destructive,
}: UI & {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const tint = destructive ? colors.error : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        destructive
          ? { borderColor: tint, borderWidth: 1 }
          : { backgroundColor: tint },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          { color: destructive ? tint : colors.onAccent },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

// endregion

const lightColors = {
  background: '#f2f2f7',
  card: '#ffffff',
  text: '#1c1917',
  muted: '#6b7280',
  border: '#d1d5db',
  accent: '#cc3900',
  onAccent: '#ffffff',
  error: '#dc2626',
};

const darkColors: Colors = {
  background: '#090b0f',
  card: '#141922',
  text: '#f1f5f9',
  muted: '#9aa7b8',
  border: '#2c3442',
  accent: '#ff4a00',
  onAccent: '#ffffff',
  error: '#f87171',
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingTop: 64, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 16 },
  section: { marginBottom: 16 },
  card: { borderRadius: 12, padding: 16, marginBottom: 8, gap: 8 },
  header: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  caption: { fontSize: 12 },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontSize: 12,
  },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1 },
  end: { textAlign: 'right' },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
    fontSize: 15,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  button: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: { fontWeight: '600', fontSize: 15 },
  dimmed: { opacity: 0.5 },
});
