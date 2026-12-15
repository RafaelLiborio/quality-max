const fs = require("fs");
const path = require("path");
const baseConfig = require("./app.json");

module.exports = () => {
  const googleServicesPath = path.join(__dirname, "google-services.json");
  const hasGoogleServices = fs.existsSync(googleServicesPath);

  return {
    ...baseConfig.expo,
    android: {
      ...baseConfig.expo.android,
      ...(hasGoogleServices
        ? { googleServicesFile: "./google-services.json" }
        : {}),
    },
  };
};
