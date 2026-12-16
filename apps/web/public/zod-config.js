// Zod v4 stores its global config on this object and reads `jitless` when
// schemas are instantiated. Running as a classic script before the module
// entry keeps the JIT probe (`new Function`) out of strict CSP builds.
globalThis.__zod_globalConfig = {
  ...globalThis.__zod_globalConfig,
  jitless: true,
};
