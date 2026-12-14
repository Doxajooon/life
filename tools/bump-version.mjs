// One command changes the app version everywhere it is written:
//   node tools/bump-version.mjs 75.56
// It edits index.html, sw.js, package.json, package-lock.json, the Android gradle file, the Windows project file
// and the version checks in tests/static_qa.mjs, then copies the web files into both apps (tools/sync-platforms.mjs).
// Android versionCode = major * 1000 + minor, so 75.56 -> 75056 (always larger than the old 749).
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const arg = process.argv[2];
if (!/^\d{1,3}\.\d{1,3}$/.test(arg || "")) { console.error("usage: node tools/bump-version.mjs <major>.<minor>   e.g. 75.56"); process.exit(1); }
const [maj, min] = arg.split(".");
const code = Number(maj) * 1000 + Number(min);

const edit = (file, steps) => {
  let s = readFileSync(file, "utf8");
  for (const [re, to, label] of steps) {
    if (!re.test(s)) { console.error(`bump-version: «${label}» not found in ${file}`); process.exit(1); }
    s = s.replace(re, to);
  }
  writeFileSync(file, s);
  console.log("updated", file);
};

edit("index.html", [
  [/APP_VERSION='[\d.]+'/, `APP_VERSION='${arg}'`, "APP_VERSION"],
  [/id="appVersion">[\d.]+</, `id="appVersion">${arg}<`, "appVersion label"],
]);
edit("sw.js", [[/'life-v\d+-\d+'/, `'life-v${maj}-${min}'`, "cache name"]]);
edit("package.json", [[/"version": "[\d.]+"/, `"version": "${arg}.0"`, "version"]]);
{
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  lock.version = `${arg}.0`;
  if (lock.packages && lock.packages[""]) lock.packages[""].version = `${arg}.0`;
  writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
  console.log("updated package-lock.json");
}
edit("android/app/build.gradle", [
  [/versionCode \d+/, `versionCode ${code}`, "versionCode"],
  [/versionName '[\d.]+'/, `versionName '${arg}'`, "versionName"],
]);
edit("desktop/JamalLife.Desktop.csproj", [[/<Version>[\d.]+<\/Version>/, `<Version>${arg}.0</Version>`, "Version"]]);
edit("tests/static_qa.mjs", [
  [/pkg\.version, "[\d.]+"/, `pkg.version, "${arg}.0"`, "package version check"],
  [/versionCode \d+\\b/, `versionCode ${code}\\b`, "versionCode check"],
  [/versionName '\d+\\\.\d+'/, `versionName '${maj}\\.${min}'`, "versionName check"],
  [/<Version>\d+\\\.\d+\\\.0<\\\/Version>/, `<Version>${maj}\\.${min}\\.0<\\/Version>`, "csproj check"],
  [/APP_VERSION=\\?'[\d.]+\\?'/, `APP_VERSION=\\'${arg}\\'`, "APP_VERSION check"],
  [/appVersion">[\d.]+<\/span>/, `appVersion">${arg}</span>`, "appVersion check"],
  [/life-v\d+-\d+/g, `life-v${maj}-${min}`, "cache name check"],
]);
execFileSync("node", ["tools/sync-platforms.mjs"], { stdio: "inherit" });
console.log(`Version is now ${arg} (Android versionCode ${code}). Run: npm test`);
