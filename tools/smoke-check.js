const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repoRoot = path.resolve(__dirname, "..");
const miniprogramRoot = path.join(repoRoot, "miniprogram");
const cloudfunctionsRoot = path.join(repoRoot, "cloudfunctions");

function walkFiles(rootDir, predicate) {
  const result = [];

  function visit(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.forEach((entry) => {
      if (entry.name === "node_modules" || entry.name === ".git") {
        return;
      }

      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
        return;
      }

      if (!predicate || predicate(fullPath)) {
        result.push(fullPath);
      }
    });
  }

  if (fs.existsSync(rootDir)) {
    visit(rootDir);
  }

  return result;
}

function toRelative(filePath) {
  return path.relative(repoRoot, filePath).replace(/\\/g, "/");
}

function checkJavaScript(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  new vm.Script(source, {
    filename: filePath
  });
}

function checkJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function collectCloudFunctionDirs() {
  if (!fs.existsSync(cloudfunctionsRoot)) {
    return [];
  }

  return fs
    .readdirSync(cloudfunctionsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(cloudfunctionsRoot, entry.name));
}

function verifyAppPagesExist(appJson, failures) {
  const pagePaths = [];
  (appJson.pages || []).forEach((p) => pagePaths.push(p));
  (appJson.subpackages || appJson.subPackages || []).forEach((pkg) => {
    const root = String(pkg.root || "").replace(/\/+$/, "");
    (pkg.pages || []).forEach((p) => pagePaths.push(`${root}/${p}`));
  });

  pagePaths.forEach((pagePath) => {
    [".js", ".wxml", ".wxss", ".json"].forEach((ext) => {
      const target = path.join(miniprogramRoot, `${pagePath}${ext}`);
      if (!fs.existsSync(target)) {
        failures.push(`Missing Mini Program page asset: ${toRelative(target)}`);
      }
    });
  });

  return pagePaths.length;
}

function main() {
  const jsFiles = walkFiles(miniprogramRoot, (filePath) => filePath.endsWith(".js"));
  const cloudDirs = collectCloudFunctionDirs();
  const cloudEntryFiles = cloudDirs
    .map((dir) => path.join(dir, "index.js"))
    .filter((filePath) => fs.existsSync(filePath));
  const cloudPkgFiles = cloudDirs
    .map((dir) => path.join(dir, "package.json"))
    .filter((filePath) => fs.existsSync(filePath));
  const jsonFiles = [
    path.join(miniprogramRoot, "app.json"),
    path.join(miniprogramRoot, "package.json")
  ]
    .concat(cloudPkgFiles)
    .filter((filePath) => fs.existsSync(filePath));

  const failures = [];

  cloudDirs.forEach((dir) => {
    const entry = path.join(dir, "index.js");
    if (!fs.existsSync(entry)) {
      failures.push(`CloudFunction missing index.js: ${toRelative(dir)}`);
    }
  });

  jsFiles.concat(cloudEntryFiles).forEach((filePath) => {
    try {
      checkJavaScript(filePath);
    } catch (error) {
      failures.push(`${toRelative(filePath)}\n${error.message}`);
    }
  });

  let appJson = null;
  jsonFiles.forEach((filePath) => {
    try {
      const parsed = checkJson(filePath);
      if (path.basename(filePath) === "app.json") {
        appJson = parsed;
      }
    } catch (error) {
      failures.push(`${toRelative(filePath)}\n${error.message}`);
    }
  });

  let verifiedPages = 0;
  if (appJson) {
    verifiedPages = verifyAppPagesExist(appJson, failures);
  }

  if (failures.length) {
    console.error("Smoke check failed.\n");
    failures.forEach((failure, index) => {
      console.error(`${index + 1}. ${failure}\n`);
    });
    process.exit(1);
  }

  console.log(
    `Smoke check passed: ${jsFiles.length + cloudEntryFiles.length} JS files, ${jsonFiles.length} JSON files, ${verifiedPages} pages, ${cloudDirs.length} CloudFunctions.`
  );
}

main();
