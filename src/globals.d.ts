// esbuild imports .css files as text (see scripts/build.mjs).
declare module '*.css' {
  const text: string;
  export default text;
}

/** Replaced at build time: 'closed' for release builds, 'open' for e2e tests. */
declare const __SHADOW_MODE__: ShadowRootMode;
