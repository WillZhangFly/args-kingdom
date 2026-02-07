/**
 * Argument parser for args-kingdom CLI framework
 */

import type { ParsedOption, ParsedPositional } from './types.js';

export function parseArgs(
  argv: string[],
  options: Map<string, ParsedOption>,
  _positionals: ParsedPositional[],
  strict: boolean
): { parsed: Record<string, unknown>; positionalValues: string[]; errors: string[] } {
  const result: Record<string, unknown> = {};
  const positionalValues: string[] = [];
  const errors: string[] = [];

  // Build alias map
  const aliasMap = new Map<string, string>();
  for (const [name, opt] of options) {
    // Set defaults
    if (opt.config.default !== undefined) {
      result[name] = opt.config.default;
    } else if (opt.config.type === 'array') {
      result[name] = [];
    } else if (opt.config.type === 'count') {
      result[name] = 0;
    } else if (opt.config.type === 'boolean') {
      result[name] = false;
    }

    // Map aliases
    const aliases = Array.isArray(opt.config.alias) ? opt.config.alias : opt.config.alias ? [opt.config.alias] : [];
    for (const alias of aliases) {
      aliasMap.set(alias, name);
    }
  }

  const resolveOption = (flag: string): ParsedOption | null => {
    const name = flag.replace(/^-+/, '');
    if (options.has(name)) return options.get(name)!;
    if (aliasMap.has(name)) return options.get(aliasMap.get(name)!)!;
    return null;
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];

    // End of flags
    if (arg === '--') {
      positionalValues.push(...argv.slice(i + 1));
      break;
    }

    // --no-flag negation
    if (arg.startsWith('--no-')) {
      const opt = resolveOption(arg.slice(5));
      if (opt && opt.config.type === 'boolean') {
        result[opt.name] = false;
        i++;
        continue;
      }
    }

    // --flag=value
    if (arg.startsWith('-') && arg.includes('=')) {
      const eqIdx = arg.indexOf('=');
      const opt = resolveOption(arg.slice(0, eqIdx));
      const value = arg.slice(eqIdx + 1);
      if (opt) {
        setOptionValue(result, opt, value);
        i++;
        continue;
      } else if (strict) {
        errors.push(`Unknown option: ${arg.slice(0, eqIdx)}`);
      }
    }

    // --flag or -f
    if (arg.startsWith('-')) {
      const opt = resolveOption(arg);
      if (opt) {
        if (opt.config.type === 'boolean') {
          result[opt.name] = true;
          i++;
        } else if (opt.config.type === 'count') {
          result[opt.name] = (result[opt.name] as number) + 1;
          i++;
        } else {
          const nextArg = argv[++i];
          if (nextArg === undefined || nextArg.startsWith('-')) {
            errors.push(`Option ${arg} requires a value`);
            continue;
          }
          setOptionValue(result, opt, nextArg);
          i++;
        }
        continue;
      } else if (strict) {
        errors.push(`Unknown option: ${arg}`);
      }
    }

    // Positional argument
    positionalValues.push(arg);
    i++;
  }

  return { parsed: result, positionalValues, errors };
}

function setOptionValue(result: Record<string, unknown>, opt: ParsedOption, value: string): void {
  const { name, config } = opt;
  if (config.type === 'array') {
    (result[name] as string[]).push(value);
  } else if (config.type === 'number') {
    result[name] = Number(value);
  } else if (config.type === 'boolean') {
    result[name] = value !== 'false' && value !== '0';
  } else {
    result[name] = value;
  }
}
