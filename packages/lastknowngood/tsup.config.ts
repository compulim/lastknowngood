import { defineConfig, type Options } from 'tsup';
import overrideConfig from './tsup.config.override.ts';

const baseConfig: Options = {
  dts: true,
  entry: {
    array: './src/index.array.ts',
    fn: './src/index.fn.ts',
    index: './src/index.ts',
    map: './src/index.map.ts',
    set: './src/index.set.ts'
  },
  sourcemap: true
};

export default defineConfig([
  overrideConfig({
    ...baseConfig,
    format: ['esm'],
    target: 'esnext'
  }),
  overrideConfig({
    ...baseConfig,
    format: ['cjs'],
    target: 'es2019' // For compatibility with Webpack 4.
  })
]);
