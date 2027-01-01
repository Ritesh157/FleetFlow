/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      { jsc: { parser: { syntax: 'typescript' }, target: 'es2022' }, module: { type: 'commonjs' } },
    ],
  },
  collectCoverageFrom: [
    'src/auth/**/*.ts',
    'src/http/**/*.ts',
    'src/companies/**/*.ts',
    'src/users/**/*.ts',
    'src/vehicles/**/*.ts',
    'src/drivers/**/*.ts',
    'src/app.ts',
    '!src/**/*.test.ts',
  ],
};
