const path = require("path");
const { spawnSync } = require("child_process");

const args = process.argv.slice(2);
const env = { ...process.env };

if (process.platform === "win32") {
  require("./exfat-readlink-fix.cjs");
  const reqFlag = "--require ./scripts/exfat-readlink-fix.cjs";
  env.NODE_OPTIONS = env.NODE_OPTIONS
    ? `${env.NODE_OPTIONS} ${reqFlag}`
    : reqFlag;
}

const nextBin = path.resolve(
  __dirname,
  "..",
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

const result = spawnSync(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 0);
