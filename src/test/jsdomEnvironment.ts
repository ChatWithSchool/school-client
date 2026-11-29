import { builtinEnvironments, type Environment } from 'vitest/environments';

const jsdomEnvironment = builtinEnvironments.jsdom;
const nodeAbortController = globalThis.AbortController;
const nodeAbortSignal = globalThis.AbortSignal;

const environment: Environment = {
  ...jsdomEnvironment,
  async setupVM(options) {
    const setupResult = await jsdomEnvironment.setupVM?.(options);
    if (!setupResult) throw new Error('jsdom VM environment is not available');

    const vmGlobal = setupResult.getVmContext();
    vmGlobal.AbortController = nodeAbortController;
    vmGlobal.AbortSignal = nodeAbortSignal;

    return setupResult;
  },
  async setup(global, options) {
    const setupResult = await jsdomEnvironment.setup(global, options);

    global.AbortController = nodeAbortController;
    global.AbortSignal = nodeAbortSignal;

    return setupResult;
  },
};

export default environment;
