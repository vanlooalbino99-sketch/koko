import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  // Les personnages (components/personnages/bs-*.js) sont des copies exactes des modules du CRM : on ne les retouche pas.
  { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts', 'drizzle/**', 'components/personnages/bs-*.js'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
];

export default config;
