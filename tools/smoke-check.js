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
  JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function collectCloudFunctionEntryFiles() {
  if (!fs.existsSync(cloudfunctionsRoot)) {
    return [];
  }

  return fs
    .readdirSync(cloudfunctionsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(cloudfunctionsRoot, entry.name, "index.js"))
    .filter((filePath) => fs.existsSync(filePath));
}

function main() {
  const jsFiles = walkFiles(miniprogramRoot, (filePath) => filePath.endsWith(".js"));
  const cloudEntryFiles = collectCloudFunctionEntryFiles();
  const jsonFiles = [
    path.join(miniprogramRoot, "app.json"),
    path.join(miniprogramRoot, "package.json")
  ].filter((filePath) => fs.existsSync(filePath));

  const failures = [];

  jsFiles.concat(cloudEntryFiles).forEach((filePath) => {
    try {
      checkJavaScript(filePath);
    } catch (error) {
      failures.push(error.message);
    }
  });

  jsonFiles.forEach((filePath) => {
    try {
      checkJson(filePath);
    } catch (error) {
      failures.push(`${toRelative(filePath)}\n${error.message}`);
    }
  });

  if (failures.length) {
    console.error("Smoke check failed.\n");
    failures.forEach((failure, index) => {
      console.error(`${index + 1}. ${failure}\n`);
    });
    process.exit(1);
  }

  console.log(
    `Smoke check passed: ${jsFiles.length + cloudEntryFiles.length} JS files, ${jsonFiles.length} JSON files.`
  );
}

main();
