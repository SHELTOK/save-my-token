const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'cli.js');

function runCli(args, cwd) {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

function makeTempWorkspace(prefix = 'smt-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('fallback mode detects indented JS & Python class methods and never fakes folded end lines', () => {
  const dir = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src', 'service.js'),
      [
        'export class OrderService {',
        '  async createOrder(id) {',
        '    if (!id) { return null; }',
        '    return { id };',
        '  }',
        '  cancelOrder(id) {',
        '    return false;',
        '  }',
        '}',
        '',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(dir, 'src', 'worker.py'),
      [
        'class InvoiceWorker:',
        '    async def process(self, job_id):',
        '        return job_id',
        '    def retry(self, job_id):',
        '        return True',
        '',
      ].join('\n')
    );

    const mapJson = JSON.parse(runCli(['map', '--json'], dir));
    const jsEntry = mapJson.entries.find((e) => e.file === 'src/service.js');
    const pyEntry = mapJson.entries.find((e) => e.file === 'src/worker.py');

    assert.ok(jsEntry, 'JS file should be indexed');
    assert.deepEqual(
      jsEntry.symbols.map((s) => s.name),
      ['OrderService', 'OrderService.createOrder', 'OrderService.cancelOrder']
    );
    assert.ok(pyEntry, 'Python file should be indexed');
    assert.deepEqual(
      pyEntry.symbols.map((s) => s.name),
      ['InvoiceWorker', 'InvoiceWorker.process', 'InvoiceWorker.retry']
    );

    // Conservative fallback: without host typescript, bodies are NOT brace-folded (end === null)
    const skJson = JSON.parse(runCli(['map', '--skeleton', '--json'], dir));
    assert.equal(skJson.astEngine, 'regex-signature-fallback');
    for (const entry of skJson.entries) {
      for (const item of entry.items) {
        assert.equal(item.end, null, 'fallback mode must not fabricate end line numbers');
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('explicit truncation markers fire for >max-symbols and >max-files', () => {
  const dir = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    const manyFns = Array.from({ length: 17 }, (_, i) => `export function fn${i + 1}() { return ${i + 1}; }`).join('\n');
    fs.writeFileSync(path.join(dir, 'src', 'a.js'), manyFns + '\n');
    fs.writeFileSync(path.join(dir, 'src', 'b.js'), 'export function b1() {}\n');
    fs.writeFileSync(path.join(dir, 'src', 'c.js'), 'export function c1() {}\n');
    fs.writeFileSync(path.join(dir, 'src', 'd.js'), 'export function d1() {}\n');

    const mdOut = runCli(['map', '--max-files', '2', '--stdout'], dir);
    assert.match(mdOut, /\[truncated: \+3 symbols, read file before editing\]/);
    assert.match(mdOut, /\[truncated: \+2 files omitted by --max-files 2/);

    const jsonOut = JSON.parse(runCli(['map', '--max-files', '2', '--json'], dir));
    assert.equal(jsonOut.totalMatchedFiles, 4);
    assert.equal(jsonOut.scannedFiles, 2);
    assert.equal(jsonOut.truncatedFiles, 2);
    assert.equal(jsonOut.entries[0].truncatedSymbols, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('single-file map refresh works for a direct file path', () => {
  const dir = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'one.js'), 'export function alpha() {}\n');
    fs.writeFileSync(path.join(dir, 'src', 'two.js'), 'export function beta() {}\n');

    const jsonOut = JSON.parse(runCli(['map', 'src/two.js', '--skeleton', '--json'], dir));
    assert.equal(jsonOut.scannedFiles, 1);
    assert.equal(jsonOut.indexedFiles, 1);
    assert.equal(jsonOut.entries[0].file, 'src/two.js');
    assert.equal(jsonOut.entries[0].items[0].name, 'beta');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('audit detects stale line counts and deleted files in generated map', () => {
  const dir = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    const fileA = path.join(dir, 'src', 'a.js');
    const fileB = path.join(dir, 'src', 'b.js');
    fs.writeFileSync(fileA, 'export function a() {\n  return 1;\n}\n');
    fs.writeFileSync(fileB, 'export function b() {\n  return 2;\n}\n');

    runCli(['map'], dir);

    const freshAudit = JSON.parse(runCli(['audit', '--json'], dir));
    assert.equal(freshAudit.summary.staleIndexFilesCount, 0);

    // Mutate fileA line count (+3 lines) and delete fileB
    fs.appendFileSync(fileA, '\n// extra line 1\n// extra line 2\n');
    fs.unlinkSync(fileB);

    const staleAudit = JSON.parse(runCli(['audit', '--json'], dir));
    assert.equal(staleAudit.summary.staleIndexFilesCount, 2);
    const mapIdx = staleAudit.indexFreshness.find((x) => x.indexFile === '.save-my-token-map.md');
    assert.ok(mapIdx);
    const staleA = mapIdx.staleFiles.find((f) => f.file === 'src/a.js');
    const staleB = mapIdx.staleFiles.find((f) => f.file === 'src/b.js');
    assert.equal(staleA.recordedLines, 4);
    assert.equal(staleA.actualLines, 7);
    assert.equal(staleB.missing, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('host TypeScript AST skeleton produces exact folded line ranges and filters third-party imports', (t) => {
  const realTsRepo = path.resolve(__dirname, '..', '..', 'searchanything-web');
  if (!fs.existsSync(path.join(realTsRepo, 'node_modules', 'typescript'))) {
    t.skip('searchanything-web with host typescript not present on this machine');
    return;
  }

  const singleJson = JSON.parse(
    runCli(['map', 'src/lib/legal-guard/index.ts', '--skeleton', '--json'], realTsRepo)
  );
  assert.equal(singleJson.astEngine, 'host-typescript');
  assert.equal(singleJson.indexedFiles, 1);
  const entry = singleJson.entries[0];
  assert.equal(entry.truncatedSymbols, 4);

  const nricFn = entry.items.find((i) => i.name === 'isValidSgNric');
  const redactFn = entry.items.find((i) => i.name === 'redactText');
  assert.equal(nricFn.start, 22);
  assert.equal(nricFn.end, 37);
  assert.equal(redactFn.start, 225);
  assert.equal(redactFn.end, 298);

  const apiKeyJson = JSON.parse(
    runCli(['map', 'src/lib/radar/api-key.ts', '--skeleton', '--json'], realTsRepo)
  );
  const imports = apiKeyJson.entries[0].internalImports;
  assert.ok(imports.includes('@/lib/supabase/server'));
  assert.ok(imports.every((i) => i.startsWith('./') || i.startsWith('../') || i.startsWith('@/')));
});

test('init --codex and init --claude install their respective templates cleanly', () => {
  const codexDir = makeTempWorkspace('smt-codex-');
  const claudeDir = makeTempWorkspace('smt-claude-');
  try {
    runCli(['init', '--codex'], codexDir);
    assert.equal(fs.existsSync(path.join(codexDir, 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(codexDir, 'TASK.md')), true);
    assert.equal(fs.existsSync(path.join(codexDir, 'CLAUDE.md')), false);

    runCli(['init', '--claude'], claudeDir);
    assert.equal(fs.existsSync(path.join(claudeDir, 'CLAUDE.md')), true);
    assert.equal(fs.existsSync(path.join(claudeDir, '.claudeignore')), true);
    assert.equal(fs.existsSync(path.join(claudeDir, 'AGENTS.md')), false);
  } finally {
    fs.rmSync(codexDir, { recursive: true, force: true });
    fs.rmSync(claudeDir, { recursive: true, force: true });
  }
});
