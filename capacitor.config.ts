// Capacitor configuration for packaging the shared web build into the Customer Android APK.
// Install @capacitor/cli and @capacitor/android when generating the native project (see README.md).
const config = {
  appId: 'com.bismillahledger.customer',
  appName: 'Bismillah Ledger',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // When packaged inside the Android APK, append ?surface=apk or detect Capacitor native runtime.
    cleartext: false,
  },
  android: {
    backgroundColor: '#0A1F44',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0A1F44',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0A1F44',
    },
  },
};

export default config;
