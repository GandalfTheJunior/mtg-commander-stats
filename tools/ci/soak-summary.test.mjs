import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregate, renderSoak} from './soak-summary.mjs';

const vitest = 'soak-results-vitest/';
const shard = (browser, current) => `soak-results-${browser}-${current}/report.json`;
const first = shard('chromium', 1);
const file = '/repo/frontend/example.test.ts';
const quarantine = [{
  runner: 'playwright', file: 'e2e/example.pw.ts', test: 'example',
  since: '2000-01-01', until: '2099-12-31', issue: '#1',
}];
const event = {GITHUB_REF: 'refs/heads/feature', GITHUB_SHA: 'abc123', GITHUB_EVENT_NAME: 'schedule'};

function fixture() {
  const files = {};
  files[vitest + 'vitest-plan.json'] = [{file, name: 'suite > example'}];
  for (let run = 1; run <= 5; run++) {
    files[vitest + `vitest-${run}-errors.json`] = [];
    files[vitest + `vitest-${run}.json`] = {
      startTime: run, testResults: [{name: file, status: 'passed', assertionResults: [
        {title: 'example', ancestorTitles: ['suite'], status: 'passed'},
      ]}],
    };
  }
  const plan = {config: {rootDir: '/repo/frontend/e2e'}, suites: [{specs: []}], errors: []};
  files[vitest + 'playwright-plan.json'] = plan;
  for (const [name, total] of [['chromium', 2], ['webkit', 3]]) {
    for (let current = 1; current <= total; current++) {
      const specs = [];
      for (const title of ['example', 'other']) {
        for (let i = current; i <= 3; i += total) {
          const spec = {id: name + title + i, file: 'example.pw.ts', title, tests: [{projectName: name, results: []}]};
          plan.suites[0].specs.push(structuredClone(spec));
          spec.tests[0].results.push({status: 'passed'});
          specs.push(spec);
        }
      }
      files[shard(name, current)] = {
        config: {rootDir: '/__w/repo/frontend/e2e', projects: [{name, repeatEach: 3}], shard: {current, total}},
        suites: [{specs}], errors: [],
      };
    }
  }
  return files;
}

const collect = files => aggregate(new Map(Object.entries(files).map(([key, value]) => [key, JSON.stringify(value)])), 5, 3);

test('one assertion failure is complete and stays red on its engine only', () => {
  const files = fixture();
  files[first].suites[0].specs[0].tests[0].results[0].status = 'failed';
  const summary = collect(files);
  assert.equal(summary.incomplete, false);
  assert.equal(summary.executions, 17);
  assert.deepEqual(summary.failing.map(row => [row.failures, row.runs]), [[1, 3]]);
  const output = renderSoak(summary, quarantine, event);
  assert.match(output, /chromium .*example \| red \| 1 \/ 3 \| 3 of 3/);
  assert.match(output, /webkit .*example \| green \| 0 \/ 3 \| 3 of 3/);
});

test('manual runs identify their branch and commit without awarding green nights', () => {
  const output = renderSoak(collect(fixture()), quarantine, {...event, GITHUB_EVENT_NAME: 'workflow_dispatch'});
  assert.match(output, /workflow_dispatch.*refs\/heads\/feature.*abc123/);
  assert.match(output, /passed \(manual\)/);
  assert.doesNotMatch(output, /\| green \|/);
});

for (const [name, mutate] of [
  ['duplicate replacing a missing repetition', files => {
    const specs = files[first].suites[0].specs;
    specs[0] = specs[1];
  }],
  ['missing shard', files => delete files[first]],
  ['duplicate shard', files => files[shard('chromium', 2)] = files[first]],
  ['invalid report', files => files[first] = {}],
  ['missing test', files => {
    for (const index of [1, 2]) {
      const suite = files[shard('chromium', index)].suites[0];
      suite.specs = suite.specs.filter(spec => spec.title !== 'other');
    }
  }],
  ['interrupted repetition', files => files[first].suites[0].specs[0].tests[0].results[0].status = 'interrupted'],
  ['outside error', files => files[first].errors.push({message: 'global teardown'})],
  ['missing Vitest case', files => files[vitest + 'vitest-1.json'].testResults[0].assertionResults = []],
  ['unhandled Vitest error', files => files[vitest + 'vitest-3-errors.json'].push('unhandled rejection')],
  ['missing inventory', files => delete files[vitest + 'playwright-plan.json']],
]) {
  test(name + ' prevents a complete or green night', () => {
    const files = fixture();
    mutate(files);
    const summary = collect(files);
    assert.ok(summary.incomplete);
    assert.doesNotMatch(renderSoak(summary, quarantine, event), /\| green \|/);
  });
}

test('only explicitly annotated skips are accounted for and never count as passes', () => {
  const files = fixture();
  const result = files[first].suites[0].specs[0].tests[0];
  result.results[0].status = 'skipped';
  assert.ok(collect(files).incomplete);
  result.expectedStatus = 'skipped';
  result.annotations = [{type: 'skip'}];
  const summary = collect(files);
  assert.equal(summary.incomplete, false);
  const output = renderSoak(summary, quarantine, event);
  assert.ok(output.includes('| vitest | 1 | 5 | 5 | 5 | — |'));
  assert.ok(output.includes('| playwright chromium | 2 | 3 | 6 | 5 | 1 |'));
  assert.ok(output.includes('| playwright webkit | 2 | 3 | 6 | 6 | 0 |'));
  assert.match(output, /incomplete: 2 of 3 repetitions ran/);
});

test('malformed JSON does not hide a failure in another shard', () => {
  const files = fixture();
  files[first].suites[0].specs[0].tests[0].results[0].status = 'timedOut';
  const reports = new Map(Object.entries(files).map(([key, value]) => [key, JSON.stringify(value)]));
  reports.set(shard('webkit', 2), '{');
  const summary = aggregate(reports, 5, 3);
  assert.ok(summary.incomplete);
  assert.equal(summary.failing.length, 1);
  assert.match(renderSoak(summary, [], event), /Invalid report soak-results-webkit-2/);
});

test('expanded Vitest cases sharing a title must all run each time', () => {
  const files = fixture();
  const plan = files[vitest + 'vitest-plan.json'];
  plan.push({...plan[0]});
  for (let run = 1; run <= 5; run++) {
    const cases = files[vitest + `vitest-${run}.json`].testResults[0].assertionResults;
    cases.push({...cases[0]});
  }
  assert.equal(collect(files).incomplete, false);
  files[vitest + 'vitest-4.json'].testResults[0].assertionResults.pop();
  assert.ok(collect(files).incomplete);
});
