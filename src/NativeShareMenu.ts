import type { TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  getSharedText(callback: (data: { data?: Array<{ [key: string]: string }>, extraData?: { [key: string]: any } }) => void): void;
}
