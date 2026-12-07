#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const VERSION = '1.2.0';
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
  npx save-my-token init --force    Overwrite existing rule/ignore files

  npx save-my-token ignore          Create or merge missing ignore patterns into
                                    .antigravityignore, .cursorignore, .claudeignore
  npx save-my-token ignore --dry-run  Preview missing ignore patterns without writing

  npx save-my-token audit           Check rule token budget & ignore gate coverage
  npx save-my-token audit --json    Output audit report as JSON

  npx save-my-token map             Generate lightweight symbol-line index (.save-my-token-map.md)
  npx save-my-token map --stdout    Print symbol-line index without writing a file
  npx save-my-token map --json      Output symbol-line index as JSON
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
  const installAll = !onlyAgy && !onlyCursor && !onlyClaude;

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

  if (installAll) {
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

  const report = {
    version: VERSION,
    cwd: targetRoot,
    rules,
    totalRuleTokens,
    ignoreGates: ignoreStatus,
    exposedTokenHogs: exposedHogs,
    summary: {
      ruleFilesFound: rules.length,
      ruleWarnings,
      ignoreWarnings,
      exposedHogsCount: exposedHogs.length,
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

  if (ignoreWarnings > 0 || exposedHogs.length > 0) {
    console.log('\nNext step: Run "npx save-my-token ignore" to patch missing ignore gates.\n');
  } else {
    console.log('\nStatus: All checked guardrails and ignore gates look healthy.\n');
  }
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

function getArgValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

function collectSourceFiles(dir, maxFiles, outFiles = []) {
  if (outFiles.length >= maxFiles) return outFiles;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return outFiles;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (outFiles.length >= maxFiles) break;
    if (entry.isDirectory()) {
      if (MAP_SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      collectSourceFiles(path.join(dir, entry.name), maxFiles, outFiles);
      continue;
    }
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (MAP_SOURCE_EXTS.has(ext)) {
        outFiles.push(path.join(dir, entry.name));
      }
    }
  }
  return outFiles;
}

function extractSymbols(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const symbols = [];
  const seen = new Set();

  const addSymbol = (name, lineNum) => {
    if (!name || seen.has(`${name}:${lineNum}`)) return;
    seen.add(`${name}:${lineNum}`);
    symbols.push({ name, line: lineNum });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    if (ext === '.py') {
      const pyMatch = line.match(/^(?:async\s+)?(?:def|class)\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (pyMatch) addSymbol(pyMatch[1], lineNum);
      continue;
    }

    const fnOrClass = line.match(
      /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?\s+|class\s+)([A-Za-z_$][A-Za-z0-9_$]*)/
    );
    if (fnOrClass) {
      addSymbol(fnOrClass[1], lineNum);
      continue;
    }

    const tsType = line.match(
      /^(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/
    );
    if (tsType) {
      addSymbol(tsType[1], lineNum);
      continue;
    }

    const exportedVar = line.match(
      /^export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/
    );
    if (exportedVar) {
      addSymbol(exportedVar[1], lineNum);
    }
  }

  return { lineCount: lines.length, symbols };
}

function runMap() {
  const asJson = args.includes('--json');
  const toStdout = args.includes('--stdout');
  const outRel = getArgValue('--out', '.save-my-token-map.md');
  const maxFiles = Math.max(1, parseInt(getArgValue('--max-files', '150'), 10) || 150);

  const files = collectSourceFiles(targetRoot, maxFiles);
  const entries = [];

  for (const absPath of files) {
    const relPath = path.relative(targetRoot, absPath).replace(/\\/g, '/');
    const { lineCount, symbols } = extractSymbols(absPath);
    if (symbols.length === 0) continue;
    entries.push({
      file: relPath,
      lines: lineCount,
      symbols: symbols.slice(0, 14),
    });
  }

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          version: VERSION,
          scannedFiles: files.length,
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
    `> Scanned ${files.length} source file(s); ${entries.length} file(s) with symbols. Read targeted line ranges instead of full files.`,
    '',
  ];

  for (const entry of entries) {
    const symList = entry.symbols.map((s) => `\`${s.name}\` L${s.line}`).join(', ');
    mdLines.push(`- \`${entry.file}\` (${entry.lines}L): ${symList}`);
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
