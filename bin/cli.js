#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === '--help' || command === '-h') {
  console.log(`
Save My Token (v1.0.0) - Quota & Token Conservation Guardrails

Usage:
  npx save-my-token init          Install all platform guardrails + ignore + TASK.md
  npx save-my-token init --agy    Install Antigravity / Gemini files only
  npx save-my-token init --cursor Install Cursor files only
  npx save-my-token init --claude Install Claude Code files only
  npx save-my-token init --force  Overwrite existing rule files
`);
  process.exit(0);
}

if (command !== 'init') {
  console.error(`Unknown command: "${command}". Run "npx save-my-token --help" for usage.`);
  process.exit(1);
}

const force = args.includes('--force');
const onlyAgy = args.includes('--agy');
const onlyCursor = args.includes('--cursor');
const onlyClaude = args.includes('--claude');
const installAll = !onlyAgy && !onlyCursor && !onlyClaude;

const templatesDir = path.join(__dirname, '..', 'templates');
const targetRoot = process.cwd();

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
  fileMap.push({ src: 'CLAUDE.md', dest: 'CLAUDE.md' });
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
Next step: Open a fresh IDE session and reference @TASK.md for cross-session handoffs.
`);
