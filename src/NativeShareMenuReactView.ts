import { TurboModuleRegistry } from 'react-native';
import type { TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  dismissExtension(error?: string | null): void;
  openApp(): void;
  continueInApp(extraData?: { [key: string]: string | number | boolean | null } | null): void;
  data(): Promise<{ data?: Array<{ [key: string]: string }> }>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenuReactView');
