import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('CI deploys to the live site only from the Deploy job, never for a pull request', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const jobs = workflow.split(/^ {2}(?=\w+:$)/m);
  const deploying = jobs.filter((job) => /wrangler\s+deploy(\s|$)/m.test(job));
  expect(deploying).toHaveLength(1);
  expect(deploying[0]).toMatch(/^deploy:\n/);
  expect(deploying[0]).toContain("if: github.event_name == 'push' &&");
});
