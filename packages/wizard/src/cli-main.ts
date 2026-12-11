/** The entry of the command `dmn` (and its old name `dmn-wizard`; dist/cli.mjs). The work is in cli.ts, which a test can call. */
import { runCli } from './cli';

process.exitCode = await runCli(process.argv.slice(2));
