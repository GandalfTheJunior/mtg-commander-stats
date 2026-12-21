import {writeFileSync} from 'node:fs';

// Vitest's JSON reporter omits unhandled errors and suite hook failures.
export default class SoakErrors {
  onTestRunEnd(modules, unhandledErrors) {
    const errors = [...unhandledErrors];
    for (const module of modules) {
      for (const suite of module.children.allSuites()) errors.push(...suite.errors());
    }
    writeFileSync(`${process.env.SOAK_REPORT}-errors.json`, JSON.stringify(errors.map(error => error.message)));
  }
}
