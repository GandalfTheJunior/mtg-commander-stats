#!/usr/bin/env node
// Repeats the test files a change added or modified so a timing-sensitive test
// fails before the branch that introduces it is merged. See docs/development/testing.md.
import {spawn, execFileSync} from 'node:child_process';
import {availableParallelism} from 'node:os';
import {fileURLToPath} from 'node:url';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));

const suites = {
  vitest: /^frontend\/(src\/.+\.(?:test|spec)\.tsx?)$/,
  playwright: /^frontend\/(e2e\/.+\.pw\.ts)$/,
};

// Vitest runs test files side by side in CI, so each round starts as many
// single-worker runs as CI has workers: 5 rounds of 4 runs execute a file 20 times.
export const vitestRuns = 20;
export const vitestParallelRuns = 4;
// Keep in sync with the one-based browser-burn-in matrix in burn-in.yaml.
const playwrightParts = 3;
export const playwrightRepeats = 10;
export const playwrightRepeatsForManyFiles = 3;
export const manyFiles = 3;

/** Returns the suite's test files among repository-relative paths, relative to frontend/. */
export function selectTestFiles(suite, changedPaths) {
  const pattern = suites[suite];
  if (!pattern) throw new Error(`Unknown suite "${suite}"; expected ${Object.keys(suites).join(' or ')}.`);
  return [...new Set(changedPaths.map(path => pattern.exec(path)?.[1]).filter(Boolean))].sort();
}

export function playwrightRepeatCount(fileCount, part) {
  const total = fileCount > manyFiles ? playwrightRepeatsForManyFiles : playwrightRepeats;
  if (part === undefined) return total;
  if (!Number.isInteger(part) || part < 1 || part > playwrightParts) {
    throw new Error(`BURN_IN_PART must be an integer from 1 to ${playwrightParts}.`);
  }
  // Give one extra repetition to each of the first jobs until the remainder is spent.
  return Math.floor(total / playwrightParts) + (part <= total % playwrightParts ? 1 : 0);
}

/**
 * Concurrent runs per round. Fewer CPUs mean more rounds, never fewer runs:
 * every machine executes each file vitestRuns times.
 */
export function vitestRoundSizes(cpus) {
  const parallelRuns = Math.max(1, Math.min(vitestParallelRuns, cpus));
  const rounds = Math.ceil(vitestRuns / parallelRuns);
  return Array.from({length: rounds}, (_, round) => Math.min(parallelRuns, vitestRuns - round * parallelRuns));
}

/**
 * Playwright reads each positional argument as a regular expression matched
 * against the absolute test file path, so a file name is passed escaped and
 * anchored to match exactly that file. The /.../ form also disables the
 * case-insensitive flag Playwright adds to plain patterns, and its trailing
 * slash keeps a name ending in ":<number>" from being read as a line filter.
 */
export function playwrightFileFilter(file) {
  // A line break would end the /.../ form early and silently match nothing.
  if (/[\r\n]/.test(file)) throw new Error(`Cannot select a test file whose name contains a line break: ${JSON.stringify(file)}`);
  const escaped = file.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  return `/(?:^|\\/)${escaped}$/`;
}

/** Paths added, modified or renamed on HEAD since it diverged from base. Deleted files have nothing to run. */
function changedPaths(base) {
  const output = execFileSync('git', ['diff', '--name-only', '--diff-filter=AMR', '-z', `${base}...HEAD`],
    {cwd: repository, encoding: 'utf8'});
  return output.split('\0').filter(Boolean);
}

// Runner entry points are started directly, never through a shell: file names come from the change under test.
const vitestCli = fileURLToPath(new URL('../../frontend/node_modules/vitest/vitest.mjs', import.meta.url));
const playwrightCli = fileURLToPath(new URL('../../frontend/node_modules/@playwright/test/cli.js', import.meta.url));

function run(args, {capture}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {cwd: frontend, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'});
    let output = '';
    child.stdout?.on('data', chunk => { output += chunk; });
    child.stderr?.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({code, output}));
  });
}

async function burnInVitest(files) {
  const rounds = vitestRoundSizes(availableParallelism());
  let failedRuns = 0;
  for (const [index, parallelRuns] of rounds.entries()) {
    const runs = await Promise.all(Array.from({length: parallelRuns}, () =>
      run([vitestCli, 'run', '--maxWorkers=1', ...files], {capture: true})));
    const failed = runs.filter(({code}) => code !== 0);
    failedRuns += failed.length;
    console.log(`Round ${index + 1}/${rounds.length}: ${parallelRuns - failed.length}/${parallelRuns} runs passed.`);
    for (const {output} of failed) console.log(output);
  }
  console.log(`Vitest burn-in: ${vitestRuns - failedRuns}/${vitestRuns} runs passed.`);
  return failedRuns === 0 ? 0 : 1;
}

async function burnInPlaywright(files, extraArgs) {
  const part = process.env.BURN_IN_PART;
  const repeats = playwrightRepeatCount(files.length, part === undefined ? undefined : Number(part));
  const {code} = await run([playwrightCli, 'test', `--repeat-each=${repeats}`, ...extraArgs, ...files.map(playwrightFileFilter)], {capture: false});
  return code === 0 ? 0 : 1;
}

async function main([mode, base, ...rest]) {
  if (!mode || !base) {
    console.error('Usage: burn-in.mjs <count|vitest|playwright> <base-ref> [-- <extra runner arguments>]');
    return 2;
  }
  const paths = changedPaths(base);
  if (mode === 'count') {
    // GITHUB_OUTPUT format; counts only, so no file name reaches a workflow expression.
    for (const suite of Object.keys(suites)) console.log(`${suite}=${selectTestFiles(suite, paths).length}`);
    return 0;
  }
  const files = selectTestFiles(mode, paths);
  if (files.length === 0) {
    console.log(`No added or changed ${mode} test files since ${base}; nothing to burn in.`);
    return 0;
  }
  console.log(`Burning in ${files.length} ${mode} test file(s) changed since ${base}:\n${files.map(file => `  ${file}`).join('\n')}`);
  const extraArgs = rest[0] === '--' ? rest.slice(1) : rest;
  return mode === 'vitest' ? burnInVitest(files) : burnInPlaywright(files, extraArgs);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
