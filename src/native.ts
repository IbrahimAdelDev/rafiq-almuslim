import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/** كود أندرويد الخاص بالتطبيق (modules/widget-refresh): الودجت والأذان */
interface Native {
  setData(json: string): void; pin(kind: string): boolean;
  setAlarms(json: string): void; testAlarm(json: string): void; stopAdhan(): void;
  preview(sound: string): boolean; stopPreview(): void; canOverlay(): boolean; canFullScreen(): boolean; setSecure(on: boolean): void; is64Bit(): boolean; setEasy(on: boolean): void; setShortcut(id: string, label: string, url: string): void;
}
export const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('WidgetRefresh') : null;
