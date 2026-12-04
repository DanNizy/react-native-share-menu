import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  getSharedText(callback: (data: { data?: Array<{ [key: string]: string }>, extraData?: { [key: string]: any } }) => void): void;
  getInitialShare(callback: (data: { data?: Array<{ [key: string]: string }>, extraData?: { [key: string]: any } }) => void): void;
  addNewShareListener(callback: (data: { data?: Array<{ [key: string]: string }>, extraData?: { [key: string]: any } }) => void): { remove: () => void };
}

export default TurboModuleRegistry.getEnforcing<Spec>('ShareMenu');
