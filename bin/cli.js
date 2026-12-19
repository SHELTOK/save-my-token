#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const VERSION = '1.3.1';
const args = process.argv.slice(2);
const command = args[0];

const templatesDir = path.join(__dirname, '..', 'templates');
const targetRoot = process.cwd();

const RULE_FILES = [
  { path: 'AGENTS.md', label: 'AGENTS.md', softLimitTokens: 500 },
  { path: 'CLAUDE.md', label: 'CLAUDE.md', softLimitTokens: 500 },
  { path: '.cursorrules', label: '.cursorrules', softLimitTokens: 500 },
  {
    path: '.agents/skills/save-my-token/SKILL.md',
    label: '.agents/skills/save-my-token/SKILL.md',
    softLimitTokens: 800,
  },
  {
    path: '.github/copilot-instructions.md',
    label: '.github/copilot-instructions.md',
    softLimitTokens: 500,
  },
  { path: 'TASK.md', label: 'TASK.md', softLimitTokens: 600 },
];

const CRITICAL_IGNORE_PATTERNS = [
  'node_modules/',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  '.next/',
  'dist/',
  'build/',
];

const TOKEN_HOG_TARGETS = [
  { name: 'package-lock.json', pattern: 'package-lock.json', type: 'file' },
  { name: 'pnpm-lock.yaml', pattern: 'pnpm-lock.yaml', type: 'file' },
  { name: 'yarn.lock', pattern: 'yarn.lock', type: 'file' },
  { name: '.next', pattern: '.next/', type: 'dir' },
  { name: 'dist', pattern: 'dist/', type: 'dir' },
  { name: 'build', pattern: 'build/', type: 'dir' },
];

function printHelp() {
  console.log(`
Save My Token (v${VERSION}) - Quota & Token Conservation Guardrails

Usage:
  npx save-my-token init            Install all guardrails + ignore gates + TASK.md
  npx save-my-token init --agy      Install Antigravity / Gemini files only
  npx save-my-token init --cursor   Install Cursor files + .cursorignore
  npx save-my-token init --claude   Install Claude Code files + .claudeignore
  npx save-my-token init --codex    Install Codex CLI files (AGENTS.md + TASK.md)
  npx save-my-token init --force    Overwrite existing rule/ignore files

  npx save-my-token ignore          Create or merge missing ignore patterns into
                                    .antigravityignore, .cursorignore, .claudeignore
  npx save-my-token ignore --dry-run  Preview missing ignore patterns without writing

  npx save-my-token audit           Check rule token budget & ignore gate coverage
  npx save-my-token audit --json    Output audit report as JSON

  npx save-my-token map [subpath]             Generate lightweight symbol-line index (.save-my-token-map.md)
  npx save-my-token map [subpath] --skeleton  AST skeleton (signatures, types, internal imports, folded bodies)
  npx save-my-token map --stdout              Print symbol-line index without writing a file
  npx save-my-token map --json                Output symbol-line index as JSON
`);
}

function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

function parseIgnoreLines(content) {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function normalizePattern(p) {
  return p.replace(/\/+$/, '');
}

function hasPattern(existingSet, pattern) {
  const norm = normalizePattern(pattern);
  return existingSet.has(pattern) || existingSet.has(norm) || existingSet.has(`${norm}/`);
}

function getIgnoreTargets() {
  const onlyAgy = args.includes('--agy');
  const onlyCursor = args.includes('--cursor');
  const onlyClaude = args.includes('--claude');
  const all = !onlyAgy && !onlyCursor && !onlyClaude;

  const targets = [];
  if (all || onlyAgy) targets.push('.antigravityignore');
  if (all || onlyCursor) targets.push('.cursorignore');
  if (all || onlyClaude) targets.push('.claudeignore');
  return targets;
}

function runInit() {
  const force = args.includes('--force');
  const onlyAgy = args.includes('--agy');
  const onlyCursor = args.includes('--cursor');
  const onlyClaude = args.includes('--claude');
  const onlyCodex = args.includes('--codex');
  const installAll = !onlyAgy && !onlyCursor && !onlyClaude && !onlyCodex;

  const fileMap = [];

  if (installAll || onlyAgy) {
    fileMap.push(
      { src: 'SKILL.md', dest: '.agents/skills/save-my-token/SKILL.md' },
      { src: '.antigravityignore', dest: '.antigravityignore' }
    );
  }

  if (installAll || onlyCursor) {
    fileMap.push(
      { src: '.cursorrules', dest: '.cursorrules' },
      { src: '.antigravityignore', dest: '.cursorignore' }
    );
  }

  if (installAll || onlyClaude) {
    fileMap.push(
      { src: 'CLAUDE.md', dest: 'CLAUDE.md' },
      { src: '.antigravityignore', dest: '.claudeignore' }
    );
  }

  if (installAll || onlyCodex) {
    fileMap.push(
      { src: 'AGENTS.md', dest: 'AGENTS.md' },
      { src: 'TASK.md', dest: 'TASK.md' }
    );
  }

  console.log('\n[save-my-token] Initializing quota guardrails...\n');

  let createdCount = 0;
  let skippedCount = 0;

  for (const item of fileMap) {
    const srcPath = path.join(templatesDir, item.src);
    const destPath = path.join(targetRoot, item.dest);

    if (fs.existsSync(destPath) && !force) {
      console.log(`  [SKIP] ${item.dest} already exists (use --force to overwrite)`);
      skippedCount++;
      continue;
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(srcPath, destPath);
    console.log(`  [OK]   Created ${item.dest}`);
    createdCount++;
  }

  console.log(`
Done! Created ${createdCount} file(s), skipped ${skippedCount} file(s).
Next step: Run "npx save-my-token audit" to verify rule token budget & ignore gates.
`);
}

function runIgnore() {
  const dryRun = args.includes('--dry-run');
  const templatePath = path.join(templatesDir, '.antigravityignore');
  const templateContent = fs.readFileSync(templatePath, 'utf8');
  const templatePatterns = parseIgnoreLines(templateContent);
  const targets = getIgnoreTargets();

  console.log(
    `\n[save-my-token] ${dryRun ? 'Dry-run ignore gate check' : 'Applying ignore gates'}...\n`
  );

  for (const relPath of targets) {
    const destPath = path.join(targetRoot, relPath);

    if (!fs.existsSync(destPath)) {
      if (!dryRun) {
        fs.writeFileSync(destPath, templateContent, 'utf8');
      }
      console.log(
        `  [OK]   ${dryRun ? 'Would create' : 'Created'} ${relPath} (${templatePatterns.length} patterns)`
      );
      continue;
    }

    const existingContent = fs.readFileSync(destPath, 'utf8');
    const existingSet = new Set(parseIgnoreLines(existingContent));
    const missing = templatePatterns.filter((p) => !hasPattern(existingSet, p));

    if (missing.length === 0) {
      console.log(`  [OK]   ${relPath} already covers all ${templatePatterns.length} patterns`);
      continue;
    }

    if (!dryRun) {
      const separator = existingContent.endsWith('\n') ? '' : '\n';
      const addition = `${separator}\n# Added by save-my-token v${VERSION}\n${missing.join('\n')}\n`;
      fs.writeFileSync(destPath, existingContent + addition, 'utf8');
    }

    console.log(
      `  [OK]   ${dryRun ? 'Would append' : 'Merged'} ${missing.length} missing pattern(s) into ${relPath}`
    );
  }

  console.log('');
}

function runAudit() {
  const asJson = args.includes('--json');

  const rules = [];
  let totalRuleTokens = 0;
  let ruleWarnings = 0;

  for (const item of RULE_FILES) {
    const fullPath = path.join(targetRoot, item.path);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');
    const tokens = estimateTokens(content);
    const overBudget = tokens > item.softLimitTokens;
    if (overBudget) ruleWarnings++;
    totalRuleTokens += tokens;
    rules.push({
      file: item.label,
      bytes: Buffer.byteLength(content, 'utf8'),
      estTokens: tokens,
      softLimitTokens: item.softLimitTokens,
      status: overBudget ? 'OVER_BUDGET' : 'OK',
    });
  }

  const ignoreFiles = ['.antigravityignore', '.cursorignore', '.claudeignore'];
  const ignoreStatus = [];
  const unionIgnoreSet = new Set();
  let ignoreWarnings = 0;

  for (const relPath of ignoreFiles) {
    const fullPath = path.join(targetRoot, relPath);
    if (!fs.existsSync(fullPath)) {
      ignoreWarnings++;
      ignoreStatus.push({ file: relPath, exists: false, missingCritical: CRITICAL_IGNORE_PATTERNS });
      continue;
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    const patterns = parseIgnoreLines(content);
    const patternSet = new Set(patterns);
    for (const p of patterns) unionIgnoreSet.add(p);

    const missingCritical = CRITICAL_IGNORE_PATTERNS.filter((p) => !hasPattern(patternSet, p));
    if (missingCritical.length > 0) ignoreWarnings++;
    ignoreStatus.push({
      file: relPath,
      exists: true,
      patternCount: patterns.length,
      missingCritical,
    });
  }

  const exposedHogs = [];
  for (const hog of TOKEN_HOG_TARGETS) {
    const fullPath = path.join(targetRoot, hog.name);
    if (!fs.existsSync(fullPath)) continue;
    const coveredByAll = ignoreStatus.every(
      (entry) => entry.exists && !entry.missingCritical.includes(hog.pattern)
    );
    if (coveredByAll) continue;

    let estTokens = null;
    if (hog.type === 'file') {
      const stat = fs.statSync(fullPath);
      estTokens = Math.ceil(stat.size / 4);
    }
    exposedHogs.push({
      target: hog.name,
      pattern: hog.pattern,
      estTokensIfRead: estTokens,
    });
  }

  const indexFreshness = checkIndexFreshness();
  const staleIndexCount = indexFreshness.reduce((acc, idx) => acc + idx.staleFiles.length, 0);

  const report = {
    version: VERSION,
    cwd: targetRoot,
    rules,
    totalRuleTokens,
    ignoreGates: ignoreStatus,
    exposedTokenHogs: exposedHogs,
    indexFreshness,
    summary: {
      ruleFilesFound: rules.length,
      ruleWarnings,
      ignoreWarnings,
      exposedHogsCount: exposedHogs.length,
      staleIndexFilesCount: staleIndexCount,
    },
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`\n[save-my-token v${VERSION}] Token Hygiene Audit\n`);
  console.log('1) Rule Files (est. ~4 chars/token):');
  if (rules.length === 0) {
    console.log('  [WARN] No rule files found. Run "npx save-my-token init" to install guardrails.');
  } else {
    for (const r of rules) {
      const tag = r.status === 'OVER_BUDGET' ? '[WARN]' : '[OK]  ';
      console.log(
        `  ${tag} ${r.file}: ~${r.estTokens} est. tokens (soft limit: ${r.softLimitTokens})`
      );
    }
    console.log(`  Total rule footprint: ~${totalRuleTokens} est. tokens`);
  }

  console.log('\n2) Ignore Gates (.antigravityignore / .cursorignore / .claudeignore):');
  for (const g of ignoreStatus) {
    if (!g.exists) {
      console.log(`  [WARN] ${g.file}: missing`);
    } else if (g.missingCritical.length > 0) {
      console.log(
        `  [WARN] ${g.file}: ${g.patternCount} pattern(s), missing: ${g.missingCritical.join(', ')}`
      );
    } else {
      console.log(`  [OK]   ${g.file}: ${g.patternCount} pattern(s), critical gates covered`);
    }
  }

  if (exposedHogs.length > 0) {
    console.log('\n3) Unprotected Token Hogs Detected in Root:');
    for (const h of exposedHogs) {
      const sizeInfo = h.estTokensIfRead
        ? ` (~${h.estTokensIfRead.toLocaleString()} est. tokens if read)`
        : '';
      console.log(`  [WARN] ${h.target}${sizeInfo} is not covered by all ignore gates`);
    }
  } else {
    console.log('\n3) Root Token Hogs: [OK] No unprotected lockfiles or build folders detected.');
  }

  console.log('\n4) Map / Skeleton Freshness (Stale Line-Number Guard):');
  if (indexFreshness.length === 0) {
    console.log('  [INFO] No generated .save-my-token-map.md or .save-my-token-skeleton.md found.');
  } else {
    for (const idx of indexFreshness) {
      if (idx.staleFiles.length === 0) {
        console.log(`  [OK]   ${idx.indexFile}: ${idx.checkedFiles} file(s) fresh (line counts match)`);
      } else {
        const sample = idx.staleFiles
          .slice(0, 3)
          .map((s) => (s.missing ? `${s.file} (deleted)` : `${s.file} (${s.recordedLines}L -> ${s.actualLines}L)`))
          .join(', ');
        const more = idx.staleFiles.length > 3 ? ` +${idx.staleFiles.length - 3} more` : '';
        console.log(`  [WARN] ${idx.indexFile}: ${idx.staleFiles.length} stale file(s): ${sample}${more}`);
      }
    }
  }

  if (ignoreWarnings > 0 || exposedHogs.length > 0) {
    console.log('\nNext step: Run "npx save-my-token ignore" to patch missing ignore gates.\n');
  } else if (staleIndexCount > 0) {
    console.log('\nNext step: Run "npx save-my-token map" (or "map <file> --skeleton") to refresh stale line numbers.\n');
  } else {
    console.log('\nStatus: All checked guardrails, ignore gates, and indexes look healthy.\n');
  }
}

function checkIndexFreshness() {
  const candidates = ['.save-my-token-map.md', '.save-my-token-skeleton.md'];
  const results = [];

  for (const relIndex of candidates) {
    const absIndex = path.join(targetRoot, relIndex);
    if (!fs.existsSync(absIndex)) continue;
    const content = fs.readFileSync(absIndex, 'utf8');
    const lines = content.split(/\r?\n/);
    const staleFiles = [];
    let checkedFiles = 0;

    for (const line of lines) {
      const m = line.match(/^(?:-|##)\s+`([^`]+)`\s+\((\d+)L\)/);
      if (!m) continue;
      checkedFiles++;
      const relFile = m[1];
      const recordedLines = parseInt(m[2], 10);
      const absFile = path.resolve(targetRoot, relFile);
      if (!fs.existsSync(absFile)) {
        staleFiles.push({ file: relFile, recordedLines, actualLines: null, missing: true });
        continue;
      }
      const actualLines = fs.readFileSync(absFile, 'utf8').split(/\r?\n/).length;
      if (actualLines !== recordedLines) {
        staleFiles.push({ file: relFile, recordedLines, actualLines, missing: false });
      }
    }

    results.push({ indexFile: relIndex, checkedFiles, staleFiles });
  }

  return results;
}

const MAP_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'out',
  '.turbo',
  '.vercel',
  '.cache',
  'coverage',
  'venv',
  '.venv',
  '__pycache__',
  'tmp',
  'temp',
  '.agents',
]);

const MAP_SOURCE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py']);

const MAP_VALUE_FLAGS = new Set(['--out', '--max-files', '--max-symbols']);
const JS_CONTROL_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'else',
  'try',
  'finally',
  'return',
  'throw',
  'new',
  'do',
  'with',
]);

function getArgValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

function getPositionalSubpath() {
  for (let i = 1; i < args.length; i++) {
    const token = args[i];
    if (token.startsWith('--')) {
      if (MAP_VALUE_FLAGS.has(token)) i++;
      continue;
    }
    return token;
  }
  return null;
}

function collectSourceFiles(target, maxFiles, state = { files: [], totalMatched: 0 }) {
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    return state;
  }

  if (stat.isFile()) {
    const ext = path.extname(target).toLowerCase();
    if (MAP_SOURCE_EXTS.has(ext)) {
      state.totalMatched++;
      if (state.files.length < maxFiles) {
        state.files.push(target);
      }
    }
    return state;
  }

  let entries;
  try {
    entries = fs.readdirSync(target, { withFileTypes: true });
  } catch {
    return state;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (MAP_SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      collectSourceFiles(path.join(target, entry.name), maxFiles, state);
      continue;
    }
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (MAP_SOURCE_EXTS.has(ext)) {
        state.totalMatched++;
        if (state.files.length < maxFiles) {
          state.files.push(path.join(target, entry.name));
        }
      }
    }
  }
  return state;
}

function extractSymbols(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const symbols = [];
  const seen = new Set();

  const addSymbol = (name, lineNum, signature = null) => {
    if (!name || seen.has(`${name}:${lineNum}`)) return;
    seen.add(`${name}:${lineNum}`);
    symbols.push({ name, line: lineNum, signature });
  };

  let currentPyClass = null;
  let currentJsClass = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    if (ext === '.py') {
      const pyMatch = line.match(/^(\s*)(?:async\s+)?(def|class)\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (pyMatch) {
        const indent = pyMatch[1].length;
        const kind = pyMatch[2];
        const name = pyMatch[3];
        if (indent === 0) {
          currentPyClass = kind === 'class' ? name : null;
          addSymbol(name, lineNum, line.trim());
        } else {
          const display = currentPyClass ? `${currentPyClass}.${name}` : name;
          addSymbol(display, lineNum, line.trim());
        }
      }
      continue;
    }

    const fnOrClass = line.match(
      /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(function\*?\s+|class\s+)([A-Za-z_$][A-Za-z0-9_$]*)/
    );
    if (fnOrClass) {
      const isClass = fnOrClass[1].trim() === 'class';
      currentJsClass = isClass ? fnOrClass[2] : null;
      addSymbol(fnOrClass[2], lineNum, line.trim().replace(/\s*\{\s*$/, ''));
      continue;
    }

    const tsType = line.match(
      /^(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/
    );
    if (tsType) {
      currentJsClass = null;
      addSymbol(tsType[1], lineNum, line.trim().replace(/\s*\{\s*$/, ''));
      continue;
    }

    const exportedVar = line.match(
      /^export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/
    );
    if (exportedVar) {
      currentJsClass = null;
      addSymbol(exportedVar[1], lineNum, line.trim().replace(/\s*\{\s*$/, ''));
      continue;
    }

    if (currentJsClass) {
      if (/^\}\s*$/.test(line)) {
        currentJsClass = null;
        continue;
      }
      const methodMatch = line.match(
        /^\s+(?:(?:public|private|protected|static|readonly|override|async|get|set)\s+)*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:<[^>{]+>)?\s*\([^)]*\)\s*(?::\s*[^={]+)?\s*\{/
      );
      if (methodMatch && !JS_CONTROL_KEYWORDS.has(methodMatch[1])) {
        addSymbol(
          `${currentJsClass}.${methodMatch[1]}`,
          lineNum,
          line.trim().replace(/\s*\{\s*$/, '')
        );
      }
    }
  }

  return { lineCount: lines.length, symbols };
}

function loadHostTypeScript(startDirs) {
  const visited = new Set();
  for (const startDir of startDirs) {
    let dir = path.resolve(startDir);
    while (dir && !visited.has(dir)) {
      visited.add(dir);
      const pkgPath = path.join(dir, 'package.json');
      const directTs = path.join(dir, 'node_modules', 'typescript', 'package.json');
      try {
        if (fs.existsSync(directTs)) {
          const req = createRequire(directTs);
          return { ts: req('typescript'), resolvedFrom: path.dirname(directTs) };
        }
        if (fs.existsSync(pkgPath)) {
          const req = createRequire(pkgPath);
          const resolved = req.resolve('typescript');
          return { ts: req(resolved), resolvedFrom: path.dirname(resolved) };
        }
      } catch {
        // Keep walking up to parent directories (monorepo / pnpm hoisting)
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

function getNodeLineRange(ts, sourceFile, node) {
  const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
  const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
  return { start, end };
}

function isInternalImport(specifier) {
  return specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('@/');
}

function compactText(str, maxLen = 180) {
  const oneLine = str.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen - 3)}...`;
}

function extractTsSkeleton(ts, filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const ext = path.extname(filePath).toLowerCase();
  const scriptKind =
    ext === '.tsx'
      ? ts.ScriptKind.TSX
      : ext === '.jsx'
        ? ts.ScriptKind.JSX
        : ext === '.js' || ext === '.mjs' || ext === '.cjs'
          ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;

  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, scriptKind);
  const internalImports = [];
  const items = [];

  const getHeaderBeforeBody = (node, bodyNode) => {
    const startPos = node.getStart(sourceFile);
    const endPos = bodyNode ? bodyNode.getStart(sourceFile) : node.getEnd();
    return compactText(content.slice(startPos, endPos));
  };

  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      if (isInternalImport(spec)) {
        internalImports.push(spec);
      }
      continue;
    }

    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      const range = getNodeLineRange(ts, sourceFile, stmt);
      const header = getHeaderBeforeBody(stmt, stmt.body);
      const bodyNote = stmt.body
        ? (() => {
            const b = getNodeLineRange(ts, sourceFile, stmt.body);
            return ` { /* body folded L${b.start}-L${b.end} */ }`;
          })()
        : ';';
      items.push({
        name: stmt.name.text,
        start: range.start,
        end: range.end,
        text: `${header}${bodyNote}`,
      });
      continue;
    }

    if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
      const range = getNodeLineRange(ts, sourceFile, stmt);
      const raw = content.slice(stmt.getStart(sourceFile), stmt.getEnd());
      const spanLines = range.end - range.start + 1;
      const text =
        spanLines <= 10
          ? compactText(raw, 220)
          : `${compactText(raw.split(/\r?\n/)[0], 140)} /* folded L${range.start}-L${range.end} (${spanLines}L) */`;
      items.push({
        name: stmt.name.text,
        start: range.start,
        end: range.end,
        text,
      });
      continue;
    }

    if (ts.isClassDeclaration(stmt) && stmt.name) {
      const range = getNodeLineRange(ts, sourceFile, stmt);
      const classHeader = compactText(
        content.slice(stmt.getStart(sourceFile), stmt.members.pos).replace(/\{\s*$/, '')
      );
      const memberLines = [];
      for (const member of stmt.members) {
        const mRange = getNodeLineRange(ts, sourceFile, member);
        if (ts.isMethodDeclaration(member) || ts.isConstructorDeclaration(member) || ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
          const mHeader = getHeaderBeforeBody(member, member.body);
          const bNote = member.body
            ? (() => {
                const b = getNodeLineRange(ts, sourceFile, member.body);
                return ` { /* folded L${b.start}-L${b.end} */ }`;
              })()
            : ';';
          memberLines.push(`  ${mHeader}${bNote}`);
        } else if (ts.isPropertyDeclaration(member) && member.name) {
          memberLines.push(`  ${compactText(member.getText(sourceFile), 120)} // L${mRange.start}`);
        }
      }
      items.push({
        name: stmt.name.text,
        start: range.start,
        end: range.end,
        text:
          memberLines.length > 0
            ? `${classHeader} { // L${range.start}-L${range.end}\n${memberLines.join('\n')}\n}`
            : `${classHeader} { /* L${range.start}-L${range.end} */ }`,
      });
      continue;
    }

    if (ts.isVariableStatement(stmt)) {
      const isExported = Boolean(
        stmt.modifiers && stmt.modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      );
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) continue;
        const init = decl.initializer;
        const isFnInit = init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init));
        if (!isExported && !isFnInit) continue;
        const range = getNodeLineRange(ts, sourceFile, stmt);
        if (isFnInit) {
          const header = getHeaderBeforeBody(stmt, init.body);
          const b = getNodeLineRange(ts, sourceFile, init.body);
          items.push({
            name: decl.name.text,
            start: range.start,
            end: range.end,
            text: `${header} { /* body folded L${b.start}-L${b.end} */ }`,
          });
        } else {
          items.push({
            name: decl.name.text,
            start: range.start,
            end: range.end,
            text: `${compactText(content.slice(stmt.getStart(sourceFile), decl.name.getEnd()), 120)} // L${range.start}-L${range.end}`,
          });
        }
      }
    }
  }

  return { lineCount: lines.length, internalImports, items };
}

function runMap() {
  const asJson = args.includes('--json');
  const toStdout = args.includes('--stdout');
  const skeletonMode = args.includes('--skeleton');
  const subpath = getPositionalSubpath();
  const scanRoot = subpath ? path.resolve(targetRoot, subpath) : targetRoot;

  if (!fs.existsSync(scanRoot)) {
    console.error(`Target path not found: "${subpath}"`);
    process.exit(1);
  }

  const defaultOut = skeletonMode ? '.save-my-token-skeleton.md' : '.save-my-token-map.md';
  const outRel = getArgValue('--out', defaultOut);
  const maxFiles = Math.max(1, parseInt(getArgValue('--max-files', '150'), 10) || 150);
  const maxSymbols = Math.max(1, parseInt(getArgValue('--max-symbols', '14'), 10) || 14);

  const collected = collectSourceFiles(scanRoot, maxFiles);
  const files = collected.files;
  const truncatedFiles = Math.max(0, collected.totalMatched - files.length);

  if (skeletonMode) {
    const hostTs = loadHostTypeScript([scanRoot, targetRoot]);
    const ts = hostTs ? hostTs.ts : null;
    const entries = [];

    for (const absPath of files) {
      const relPath = path.relative(targetRoot, absPath).replace(/\\/g, '/');
      const ext = path.extname(absPath).toLowerCase();

      if (ts && ext !== '.py') {
        const sk = extractTsSkeleton(ts, absPath);
        if (sk.items.length === 0 && sk.internalImports.length === 0) continue;
        const shown = sk.items.slice(0, maxSymbols);
        const truncatedSymbols = Math.max(0, sk.items.length - shown.length);
        entries.push({
          file: relPath,
          lines: sk.lineCount,
          engine: 'ts-ast',
          internalImports: sk.internalImports,
          items: shown,
          totalSymbols: sk.items.length,
          truncatedSymbols,
        });
      } else {
        const { lineCount, symbols } = extractSymbols(absPath);
        if (symbols.length === 0) continue;
        const shown = symbols.slice(0, maxSymbols);
        const truncatedSymbols = Math.max(0, symbols.length - shown.length);
        entries.push({
          file: relPath,
          lines: lineCount,
          engine: 'regex-signature-fallback',
          internalImports: [],
          items: shown.map((s) => ({
            name: s.name,
            start: s.line,
            end: null,
            text: `${s.signature || s.name} // L${s.line}`,
          })),
          totalSymbols: symbols.length,
          truncatedSymbols,
        });
      }
    }

    if (asJson) {
      console.log(
        JSON.stringify(
          {
            version: VERSION,
            mode: 'skeleton',
            scope: subpath || '.',
            astEngine: ts ? 'host-typescript' : 'regex-signature-fallback',
            scannedFiles: files.length,
            totalMatchedFiles: collected.totalMatched,
            truncatedFiles,
            indexedFiles: entries.length,
            entries,
          },
          null,
          2
        )
      );
      return;
    }

    const engineLabel = ts
      ? 'host TypeScript AST'
      : 'regex signature fallback (host typescript not found; bodies not brace-folded)';
    const mdLines = [
      `# Structural Skeleton (save-my-token v${VERSION})`,
      '',
      `> Scope: \`${subpath || '.'}\` | Engine: ${engineLabel} | Scanned ${files.length}/${collected.totalMatched} file(s); ${entries.length} indexed. Third-party imports omitted.`,
      '',
    ];

    for (const entry of entries) {
      mdLines.push(`## \`${entry.file}\` (${entry.lines}L)`);
      if (entry.internalImports.length > 0) {
        mdLines.push(`- imports: ${entry.internalImports.map((i) => `\`${i}\``).join(', ')}`);
      }
      for (const item of entry.items) {
        const rangeTag = item.end ? `L${item.start}-L${item.end}` : `L${item.start}`;
        mdLines.push(`- [${rangeTag}] \`${item.text.replace(/\n/g, ' ')}\``);
      }
      if (entry.truncatedSymbols > 0) {
        mdLines.push(
          `- [truncated: +${entry.truncatedSymbols} symbols, read file before editing]`
        );
      }
      mdLines.push('');
    }

    if (truncatedFiles > 0) {
      mdLines.push(
        `> [truncated: +${truncatedFiles} files omitted by --max-files ${maxFiles}; pass a subdirectory or higher --max-files before editing]`,
        ''
      );
    }

    const output = mdLines.join('\n');
    if (toStdout) {
      console.log(output);
      return;
    }

    const outPath = path.join(targetRoot, outRel);
    fs.writeFileSync(outPath, output, 'utf8');
    console.log(
      `\n[save-my-token v${VERSION}] Generated ${outRel} (${entries.length} files indexed, ~${estimateTokens(output)} est. tokens, engine: ${ts ? 'host-ts-ast' : 'regex-fallback'}).\n`
    );
    return;
  }

  const entries = [];
  for (const absPath of files) {
    const relPath = path.relative(targetRoot, absPath).replace(/\\/g, '/');
    const { lineCount, symbols } = extractSymbols(absPath);
    if (symbols.length === 0) continue;
    const shown = symbols.slice(0, maxSymbols);
    const truncatedSymbols = Math.max(0, symbols.length - shown.length);
    entries.push({
      file: relPath,
      lines: lineCount,
      symbols: shown.map(({ name, line }) => ({ name, line })),
      totalSymbols: symbols.length,
      truncatedSymbols,
    });
  }

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          version: VERSION,
          mode: 'map',
          scope: subpath || '.',
          scannedFiles: files.length,
          totalMatchedFiles: collected.totalMatched,
          truncatedFiles,
          indexedFiles: entries.length,
          entries,
        },
        null,
        2
      )
    );
    return;
  }

  const mdLines = [
    `# Symbol Map (save-my-token v${VERSION})`,
    '',
    `> Scope: \`${subpath || '.'}\` | Scanned ${files.length}/${collected.totalMatched} source file(s); ${entries.length} file(s) with symbols. Read targeted line ranges instead of full files.`,
    '',
  ];

  for (const entry of entries) {
    const symList = entry.symbols.map((s) => `\`${s.name}\` L${s.line}`).join(', ');
    const truncTag =
      entry.truncatedSymbols > 0
        ? `, [truncated: +${entry.truncatedSymbols} symbols, read file before editing]`
        : '';
    mdLines.push(`- \`${entry.file}\` (${entry.lines}L): ${symList}${truncTag}`);
  }
  if (truncatedFiles > 0) {
    mdLines.push(
      '',
      `> [truncated: +${truncatedFiles} files omitted by --max-files ${maxFiles}; pass a subdirectory or higher --max-files before editing]`
    );
  }
  mdLines.push('');

  const output = mdLines.join('\n');
  if (toStdout) {
    console.log(output);
    return;
  }

  const outPath = path.join(targetRoot, outRel);
  fs.writeFileSync(outPath, output, 'utf8');
  console.log(
    `\n[save-my-token v${VERSION}] Generated ${outRel} (${entries.length} files indexed, ~${estimateTokens(output)} est. tokens).\n`
  );
}

if (!command || command === '--help' || command === '-h') {
  printHelp();
  process.exit(0);
}

if (command === '--version' || command === '-v') {
  console.log(VERSION);
  process.exit(0);
}

if (command === 'init') {
  runInit();
} else if (command === 'ignore') {
  runIgnore();
} else if (command === 'audit') {
  runAudit();
} else if (command === 'map') {
  runMap();
} else {
  console.error(`Unknown command: "${command}". Run "npx save-my-token --help" for usage.`);
  process.exit(1);
}
