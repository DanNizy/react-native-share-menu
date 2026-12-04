import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  dismissExtension(error?: string | null): void;
  openApp(): void;
  continueInApp(extraData?: { [key: string]: any } | null): void;
  data(): Promise<{ data?: Array<{ [key: string]: string }> }>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenuReactView');
