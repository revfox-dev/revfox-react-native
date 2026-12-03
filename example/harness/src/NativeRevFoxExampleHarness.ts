import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

// What the example does natively: wiping the SDK's storage, logging where the
// native examples log (the `com.revfox.example` subsystem on iOS, the
// `RevFoxExample` tag on Android), and reading the launch options the native
// examples take (environment variables on iOS, intent extras on Android).

export interface Spec extends TurboModule {
  resetLocalState(): Promise<void>;
  log(level: string, message: string): void;
  /** Every `REVFOX_*` launch option, by name. */
  launchOptions(): CodegenTypes.UnsafeObject;
}

export default TurboModuleRegistry.getEnforcing<Spec>('RevFoxExampleHarness');
