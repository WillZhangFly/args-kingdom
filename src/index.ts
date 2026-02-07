/**
 * args-kingdom - Clean CLI framework with full features
 * A better, lighter yargs alternative
 *
 * @packageDocumentation
 */

export type {
  OptionConfig,
  OptionType,
  PositionalConfig,
  CommandConfig,
  MiddlewareFunc,
  FailHandler,
  InferType,
} from './types.js';

export { Command } from './command.js';
export { parseArgs } from './parser.js';
export { validate } from './validation.js';
export { loadEnvVars, loadConfigFile } from './config.js';
export { generateHelp } from './help.js';

import { Command } from './command.js';
import { parseArgs } from './parser.js';
import { validate } from './validation.js';
import type { OptionConfig, OptionType, ParsedOption, InferType } from './types.js';

/**
 * Create a new CLI application
 *
 * @example
 * ```ts
 * import { cli } from 'args-kingdom';
 *
 * cli('myapp', '1.0.0')
 *   .env('MYAPP')
 *   .command('serve', 'Start server')
 *     .positional('<port>', { desc: 'Port number' })
 *     .option('host', { alias: 'h', type: 'string', default: 'localhost' })
 *     .option('verbose', { alias: 'v', type: 'count' })
 *     .action((args) => console.log(`Serving on ${args.host}:${args.port}`))
 *   .run();
 * ```
 */
export function cli(name: string, version?: string): Command {
  return new Command('$root', '', name, version);
}

/**
 * Simple argument parser (no commands)
 *
 * @example
 * ```ts
 * import { parse } from 'args-kingdom';
 *
 * const args = parse({
 *   port: { type: 'number', default: 3000 },
 *   verbose: { alias: 'v', type: 'count' },
 *   files: { type: 'array' }
 * });
 * ```
 */
export function parse<T extends Record<string, OptionConfig>>(
  spec: T,
  argv: string[] = process.argv.slice(2)
): { [K in keyof T]: InferType<T[K]> } & { _: string[] } {
  const options = new Map<string, ParsedOption>();

  for (const [name, config] of Object.entries(spec)) {
    const type = config.type ?? (typeof config.default === 'number' ? 'number' : typeof config.default === 'boolean' ? 'boolean' : 'string');
    options.set(name, { name, config: { ...config, type } as OptionConfig & { type: OptionType } });
  }

  const { parsed, positionalValues, errors } = parseArgs(argv, options, [], false);
  const validationErrors = validate(parsed, options, [], positionalValues);
  const allErrors = [...errors, ...validationErrors];

  if (allErrors.length > 0) {
    throw new Error(allErrors.join('\n'));
  }

  // Apply coerce functions
  for (const [name, opt] of options) {
    if (opt.config.coerce && parsed[name] !== undefined) {
      parsed[name] = opt.config.coerce(parsed[name]);
    }
  }

  parsed._ = positionalValues;
  return parsed as { [K in keyof T]: InferType<T[K]> } & { _: string[] };
}

export default cli;
