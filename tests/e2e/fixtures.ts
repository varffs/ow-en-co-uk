import { test as base } from '@playwright/test';

/**
 * Every test gets its own stock rows on the server (the `x-test-scope` header, honoured on localhost
 * only), so parallel tests adding the same cushion don't hold it against each other.
 */
export const scope = (testId: string) => ({ 'x-test-scope': testId });

export const test = base.extend({
  context: async ({ context }, use, testInfo) => {
    await context.setExtraHTTPHeaders(scope(testInfo.testId));
    await use(context);
  },
});
export { expect } from '@playwright/test';
