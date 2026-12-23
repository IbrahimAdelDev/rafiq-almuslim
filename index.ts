import './src/background';
import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import App from './App';
import { widgetTask } from './src/widget';

registerRootComponent(App);
if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTask);
