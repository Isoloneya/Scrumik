const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
// Use Expo's React version for the native renderer and hoisted dependencies.
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === "react" || name.startsWith("react/")) {
    return {
      type: "sourceFile",
      filePath: require.resolve(name, { paths: [__dirname] }),
    };
  }
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
