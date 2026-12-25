module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  // These packages ship untranspiled ES modules.
  transformIgnorePatterns: [
    'node_modules/(?!((@react-native|react-native|@react-navigation|@react-native-[a-z-]+)(/|-)|react-native-|@microsoft/signalr|axios))',
  ],
};
