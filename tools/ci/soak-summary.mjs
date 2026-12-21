import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {playwrightOutcomes, renderMarkdown, summarize} from './flake-summary.mjs';

// Match the browser-soak matrix in .github/workflows/soak.yaml.
const shards = {chromium: 2, webkit: 3};
const identity = row => JSON.stringify([row.runner, row.file, row.test]);
const vitestKey = (file, name) => JSON.stringify([file, name]);

function count(items) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

// Keep each artifact in its own directory so downloads cannot overwrite duplicates.
export function aggregate(files, runs, repeats) {
  const planned = new Map([['vitest', runs]]);
  const reports = [];
  const errors = [];
  const coverage = [];
  const remaining = new Set(files.keys());
  function read(path, check) {
    if (!remaining.delete(path)) {
      errors.push(`Missing report: ${path}`);
      return;
    }
    try {
      check(JSON.parse(files.get(path)));
    } catch (error) {
      errors.push(`Invalid report ${path}: ${error.message}`);
    }
  }

  const prefix = 'soak-results-vitest/';
  let inventory = new Map();
  read(prefix + 'vitest-plan.json', tests => {
    if (!tests.length || tests.some(test => !test.file || !test.name)) throw Error('empty or invalid inventory');
    inventory = count(tests.map(({file, name}) => vitestKey(file, name)));
  });
  const starts = new Set();
  for (let run = 1; run <= runs; run++) {
    const path = prefix + `vitest-${run}`;
    read(path + '-errors.json', messages => {
      if (!Array.isArray(messages)) throw Error('expected error list');
      for (const message of messages) errors.push(`Vitest run ${run}: ${message}`);
    });
    read(path + '.json', report => {
      if (!Number.isFinite(report.startTime) || starts.has(report.startTime)) throw Error('missing or duplicate start time');
      if (!report.testResults.length || report.testResults.some(file =>
        typeof file.name !== 'string' || !['passed', 'failed'].includes(file.status) ||
        file.assertionResults.some(test => !test.title || !Array.isArray(test.ancestorTitles)))) {
        throw Error('empty or invalid Vitest report');
      }
      const actual = count(report.testResults.flatMap(file => file.assertionResults
        .filter(test => ['passed', 'failed'].includes(test.status))
        .map(test => vitestKey(file.name, [...test.ancestorTitles, test.title].join(' > ')))));
      for (const key of new Set([...inventory.keys(), ...actual.keys()])) {
        if (inventory.size && inventory.get(key) !== actual.get(key)) {
          errors.push(`Vitest run ${run} ${key}: expected ${inventory.get(key) ?? 0}, got ${actual.get(key) ?? 0}`);
        }
      }
      starts.add(report.startTime);
      reports.push(report);
    });
  }
  coverage.push({runner: 'vitest', tests: [...inventory.values()].reduce((a, b) => a + b, 0)});

  // Playwright assigns a distinct stable ID to every project/test/repeat.
  // Sharding may distribute repetitions of the same test across workers.
  const ids = new Map();
  read(prefix + 'playwright-plan.json', plan => {
    if (plan.config.shard || plan.errors.length) throw Error('sharded inventory or discovery errors');
    for (const row of playwrightOutcomes(plan)) {
      if (!row.id || ids.has(row.id) || !row.test || row.resultCount) throw Error('invalid or duplicate inventory entry');
      ids.set(row.id, row);
    }
    for (const [key, total] of count([...ids.values()].map(identity))) {
      if (total !== repeats) errors.push(`${key}: expected ${repeats} inventory entries, got ${total}`);
    }
  });
  const seen = new Set();
  for (const [browser, total] of Object.entries(shards)) {
    const runner = 'playwright ' + browser;
    planned.set(runner, repeats);
    const tests = new Set([...ids.values()].filter(row => row.runner === runner).map(identity));
    if (!tests.size) errors.push(`No inventory for ${runner}`);
    let excluded = 0;
    for (let current = 1; current <= total; current++) {
      read(`soak-results-${browser}-${current}/report.json`, report => {
        const {shard, projects} = report.config;
        if (shard.current !== current || shard.total !== total ||
            projects.some(project => !project?.name) ||
            projects.find(project => project.name === browser)?.repeatEach !== repeats ||
            !Array.isArray(report.errors) || report.errors.some(error => !error) || report.testResults) {
          throw Error('wrong shard, project or report format');
        }
        const rows = [...playwrightOutcomes(report)];
        if (!rows.length || rows.some(row => row.runner !== runner)) throw Error('empty or wrong engine');
        reports.push(report);
        for (const row of rows) {
          const label = `${runner} ${row.file} › ${row.test} (${row.id})`;
          if (!ids.size) continue;
          if (!ids.has(row.id) || identity(ids.get(row.id)) !== identity(row)) errors.push('Unexpected result: ' + label);
          else if (seen.has(row.id)) errors.push('Duplicate result: ' + label);
          else if (!row.validStatus || row.resultCount !== 1 || (row.status === 'skipped' && !row.excluded)) errors.push('Incomplete result: ' + label);
          else {
            seen.add(row.id);
            if (row.excluded) excluded++;
          }
        }
      });
    }
    coverage.push({runner, tests: tests.size, excluded});
  }
  for (const [id, row] of ids) {
    if (!seen.has(id)) errors.push(`Missing repetition: ${row.runner} ${row.file} › ${row.test} (${id})`);
  }
  for (const path of remaining) errors.push('Unexpected report: ' + path);
  const summary = summarize(reports, planned);
  // A missing artifact can affect thousands of IDs. Keep the GitHub step
  // summary below its size limit without truncating the failure table.
  for (const message of errors.slice(0, 100)) summary.errors.push({runner: 'soak', file: '', message});
  if (errors.length > 100) summary.errors.push({runner: 'soak', file: '', message: `${errors.length - 100} more inventory errors`});
  summary.incomplete = summary.errors.length > 0;
  summary.coverage = coverage;
  return summary;
}

export function renderSoak(summary, quarantine, env) {
  const {GITHUB_REF: ref, GITHUB_SHA: sha, GITHUB_EVENT_NAME: event} = env;
  const lines = [
    `**${event}** · \`${ref}\` · \`${sha}\``,
    event === 'schedule' ? 'Scheduled night' : 'Manual run — excluded from scheduled nights',
    '',
    `Execution: **${summary.incomplete ? 'incomplete' : 'complete'}** · Failing tests: **${summary.failing.length}**`,
    '',
    '| Runner | Planned tests | Repeats | Planned results | Executed | Explicit Playwright skips |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const {runner, tests, excluded} of summary.coverage) {
    const repeats = summary.expected.get(runner);
    const executed = summary.attempts.filter(row => row.runner === runner && row.status !== 'skipped').length;
    lines.push(`| ${runner} | ${tests} | ${repeats} | ${tests * repeats} | ${executed} | ${excluded ?? '—'} |`);
  }
  return lines.join('\n') + '\n\n' + renderMarkdown({...summary, manual: event !== 'schedule'}, quarantine);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  const paths = existsSync(directory) ? readdirSync(directory, {recursive: true, withFileTypes: true}) : [];
  const files = new Map(paths.filter(file => file.isFile()).map(file => {
    const path = join(file.parentPath, file.name);
    return [relative(directory, path), readFileSync(path, 'utf8')];
  }));
  const summary = aggregate(files, Number(process.env.VITEST_RUNS), Number(process.env.PLAYWRIGHT_REPEATS));
  const quarantine = JSON.parse(readFileSync(new URL('../../frontend/test-quarantine.json', import.meta.url), 'utf8'));
  process.stdout.write(renderSoak(summary, quarantine, process.env));
  if (summary.incomplete || summary.failing.length) process.exitCode = 1;
}
