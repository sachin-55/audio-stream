import { readFile } from 'node:fs/promises';

export const readFileAsync = (path: string) => {
  return readFile(path, 'utf-8');
};
