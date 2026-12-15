const fs = require("fs");
const path = require("path");
const baseConfig = require("./app.json");

module.exports = () => {
  const googleServicesPath = path.join(__dirname, "google-services.json");
  const hasGoogleServices = fs.existsSync(googleServicesPath);

  const iosGoogleServicesPath = path.join(__dirname, "GoogleService-Info.plist");
  const hasIosGoogleServices = fs.existsSync(iosGoogleServicesPath);

  return {
    ...baseConfig.expo,
    ios: {
      ...baseConfig.expo.ios,
      ...(hasIosGoogleServices
        ? { googleServicesFile: "./GoogleService-Info.plist" }
        : {}),
    },
    android: {
      ...baseConfig.expo.android,
      ...(hasGoogleServices
        ? { googleServicesFile: "./google-services.json" }
        : {}),
    },
  };
};
