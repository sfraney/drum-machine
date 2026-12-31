import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const output = resolve(root, process.argv[2] ?? "dist/tech-tuesday");
const template = join(root, "apps/student-template");
const library = join(root, "packages/drum-machine");
const answers = join(root, "docs/tech-tuesday/answers");
const samples = join(root, "apps/pad-room/public/samples/electronic");
const lessons = [
  "01-pads.js",
  "02-record-a-loop.js",
  "03-layer-a-beat.js",
  "04-edit-and-share.js",
];

const rootLock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
const libraryPackage = JSON.parse(await readFile(join(library, "package.json"), "utf8"));
const templatePackage = JSON.parse(await readFile(join(template, "package.json"), "utf8"));
const { name, version, type, exports, types } = libraryPackage;
const vendorPackage = { name, version, type, exports, types, private: true };
const vendorPath = "vendor/drum-machine";
const appPackage = {
  ...templatePackage,
  scripts: {
    dev: templatePackage.scripts.dev,
    build: templatePackage.scripts.build,
    preview: templatePackage.scripts.preview,
  },
  dependencies: { [name]: `file:${vendorPath}` },
  devDependencies: { vite: rootLock.packages["node_modules/vite"].version },
};

await mkdir(dirname(output), { recursive: true });
await mkdir(output);
const finished = join(output, "finished-example");
await mkdir(finished);
for (const entry of ["index.html", "START-HERE.md", "activities", "example", "src"]) {
  await cp(join(template, entry), join(finished, entry), { recursive: true });
}

const vendor = join(finished, vendorPath);
await mkdir(vendor, { recursive: true });
await writeFile(join(vendor, "package.json"), JSON.stringify(vendorPackage, null, 2) + "\n");
await cp(join(library, "dist"), join(vendor, "dist"), { recursive: true });

const publicSamples = join(finished, "public/samples/electronic");
await mkdir(publicSamples, { recursive: true });
for (const name of ["kick.wav", "snare.wav", "hi_hat_open.wav"]) {
  await copyFile(join(samples, name), join(publicSamples, name));
}

await writeFile(join(finished, "package.json"), JSON.stringify(appPackage, null, 2) + "\n");
await writeFile(join(finished, ".gitignore"), "node_modules/\ndist/\n.DS_Store\n");

// Seed npm with the pinned workspace versions and platform-specific packages.
// npm removes entries the standalone app does not need.
const { scripts, ...appLockEntry } = appPackage;
const packages = Object.fromEntries(Object.entries(rootLock.packages).filter(([path, entry]) =>
  path.startsWith("node_modules/") && !entry.link,
));
packages[""] = appLockEntry;
packages[vendorPath] = { name, version };
packages[`node_modules/${name}`] = { resolved: vendorPath, link: true };
const lock = { ...rootLock, name: appPackage.name, version: appPackage.version, packages };
await writeFile(join(finished, "package-lock.json"), JSON.stringify(lock, null, 2) + "\n");
execFileSync("npm", ["install", "--package-lock-only", "--offline", "--no-audit", "--no-fund"], {
  cwd: finished,
  stdio: "inherit",
});

const copies = [join(output, "start-session-02"), join(output, "start-session-03"), join(output, "start-session-04"), finished];
for (const copy of copies.slice(0, -1)) {
  await cp(finished, copy, { recursive: true });
}
for (const [index, copy] of copies.entries()) {
  for (const lesson of lessons.slice(0, index + 1)) {
    await copyFile(join(answers, lesson), join(copy, "src", lesson));
  }
}

console.log(`Recovery copies and the finished example are ready in ${output}`);
