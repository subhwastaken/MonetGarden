import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import ts from "typescript";

test("compiled Vercel API starts in plain Node and serves health without secrets", async () => {
  const directory = await mkdtemp(".api-runtime-");
  try {
    for (const file of ["api/index", "server/index", "server/github", "server/normalize"]) {
      await mkdir(`${directory}/${file.split("/")[0]}`, { recursive: true });
      const source = await readFile(`${file}.ts`, "utf8");
      await writeFile(`${directory}/${file}.js`, ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      }).outputText);
    }
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      const { default: app } = await import('./${directory}/api/index.js');
      const server = app.listen(0);
      await new Promise(resolve => server.once('listening', resolve));
      try {
        const response = await fetch('http://localhost:' + server.address().port + '/api/health');
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { ok: true });
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
    `], {
      encoding: "utf8",
      timeout: 15000,
      env: { ...process.env, NODE_ENV: "production", DOTENV_CONFIG_PATH: "/dev/null", SESSION_PASSWORD: "" },
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
