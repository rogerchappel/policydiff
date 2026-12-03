import { rmSync } from 'node:fs';

// The compiler writes only src/ and tests/ under dist/. Keep other content in
// dist intact so build/test never remove unrelated user data.
for (const directory of ['dist/src', 'dist/tests']) {
  rmSync(directory, { recursive: true, force: true });
}
