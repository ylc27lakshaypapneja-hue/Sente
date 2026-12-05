import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

function collectFiles(dir, predicate) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, predicate));
    } else if (entry.isFile() && predicate(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sente-tests-"));

try {
  const outDir = path.join(tempDir, "dist");
  const tsconfigPath = path.join(tempDir, "tsconfig.test.json");
  const preloadPath = path.join(tempDir, "resolve-hook.cjs");

  const srcLibFiles = collectFiles(path.join(repoRoot, "src", "lib"), (p) =>
    p.endsWith(".ts")
  );
  const srcApiFiles = collectFiles(path.join(repoRoot, "src", "app", "api"), (p) =>
    p.endsWith(".ts")
  );
  const testSourceFiles = collectFiles(path.join(repoRoot, "tests"), (p) =>
    p.endsWith(".test.ts")
  );

  const nextGlobalDts = path.join(
    repoRoot,
    "node_modules",
    "next",
    "types",
    "global.d.ts"
  );
  const extraFiles = fs.existsSync(nextGlobalDts) ? [nextGlobalDts] : [];

  if (testSourceFiles.length === 0) {
    console.error("No test files found in tests/*.test.ts");
    process.exitCode = 1;
  } else {
    const tsconfig = {
      compilerOptions: {
        target: "ES2022",
        lib: ["dom", "dom.iterable", "esnext"],
        allowJs: true,
        skipLibCheck: true,
        strict: true,
        esModuleInterop: true,
        module: "commonjs",
        moduleResolution: "node",
        resolveJsonModule: true,
        isolatedModules: true,
        noEmit: false,
        outDir,
        rootDir: repoRoot,
        baseUrl: repoRoot,
        paths: {
          "@/*": ["src/*"],
        },
        typeRoots: [path.join(repoRoot, "node_modules", "@types")],
        types: ["node"],
      },
      files: [...extraFiles, ...srcLibFiles, ...srcApiFiles, ...testSourceFiles],
    };

    fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2), "utf8");

    const preloadSource = `"use strict";
const Module = require("node:module");
const path = require("node:path");

const compiledSrcDir = process.env.SENTE_TEST_COMPILED_SRC;
const nodeModulesDir = process.env.SENTE_TEST_NODE_MODULES;

const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (typeof request === "string" && request.startsWith("@/")) {
    const mapped = path.join(compiledSrcDir, request.slice(2));
    return origResolveFilename.call(this, mapped, parent, isMain, options);
  }
  try {
    return origResolveFilename.call(this, request, parent, isMain, options);
  } catch (err) {
    if (nodeModulesDir) {
      const nextOptions = options ? { ...options } : {};
      const existingPaths = Array.isArray(nextOptions.paths) ? nextOptions.paths : [];
      if (!existingPaths.includes(nodeModulesDir)) {
        nextOptions.paths = [...existingPaths, nodeModulesDir];
      }
      return origResolveFilename.call(this, request, parent, isMain, nextOptions);
    }
    throw err;
  }
};
`;

    fs.writeFileSync(preloadPath, preloadSource, "utf8");

    const localTsc = path.join(repoRoot, "node_modules", ".bin", "tsc");
    const tscCommand = fs.existsSync(localTsc) ? localTsc : "npx";
    const tscArgs = fs.existsSync(localTsc)
      ? ["-p", tsconfigPath]
      : ["tsc", "-p", tsconfigPath];

    const compileResult = spawnSync(tscCommand, tscArgs, {
      cwd: repoRoot,
      stdio: "inherit",
    });

    if (compileResult.status !== 0) {
      process.exitCode = compileResult.status ?? 1;
    } else {
      const compiledTestsDir = path.join(outDir, "tests");
      const compiledTestFiles = collectFiles(compiledTestsDir, (p) =>
        p.endsWith(".test.js")
      ).sort();

      if (compiledTestFiles.length === 0) {
        console.error("Compiled test files not found in", compiledTestsDir);
        process.exitCode = 1;
      } else {
        const testResult = spawnSync(
          process.execPath,
          ["--require", preloadPath, "--test", ...compiledTestFiles],
          {
            cwd: repoRoot,
            stdio: "inherit",
            env: {
              ...process.env,
              SENTE_TEST_COMPILED_SRC: path.join(outDir, "src"),
              SENTE_TEST_NODE_MODULES: path.join(repoRoot, "node_modules"),
              NODE_PATH: path.join(repoRoot, "node_modules"),
            },
          }
        );
        process.exitCode = testResult.status ?? 1;
      }
    }
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
