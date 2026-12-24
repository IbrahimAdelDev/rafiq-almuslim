import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { syncAlarms } from './alarms';
import * as store from './store';
import { updateWidget } from './widget';

const TASK = 'renew-prayer-alarms';
TaskManager.defineTask(TASK, async () => {
  try {
    await store.hydrate();
    await syncAlarms();
    await updateWidget();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});
export const registerBackground = () => BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 12 * 60 }).catch(() => {});
