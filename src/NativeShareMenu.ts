import { TurboModuleRegistry } from 'react-native';
import type { TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  getSharedText(callback: (data: { data?: Array<{ [key: string]: string }>, extraData?: { [key: string]: string | number | boolean | null } }) => void): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenu');
