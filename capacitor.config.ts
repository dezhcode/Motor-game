import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aistudio.kavirsavar.qmxzpk.preview',
  appName: 'کویرسوار پیش‌نمایش',
  webDir: 'dist',
  android: {
    path: 'android',
    backgroundColor: '#1E293B',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
