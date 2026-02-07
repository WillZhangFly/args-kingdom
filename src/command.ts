/**
 * Command builder for args-kingdom CLI framework
 */

import type {
  OptionConfig,
  PositionalConfig,
  ParsedOption,
  CommandConfig,
  MiddlewareFunc,
  FailHandler,
  InferType,
  OptionType,
} from './types.js';
import { parseArgs } from './parser.js';
import { validate } from './validation.js';
import { loadEnvVars, loadConfigFile } from './config.js';
import { generateHelp } from './help.js';

export class Command<TOptions extends Record<string, OptionConfig> = Record<string, never>> {
  private config: CommandConfig;
  private programName: string;
  private version?: string;
  private rootConfig: CommandConfig;
  private envPrefix?: string;
  private configPath?: string;
  private strictMode = false;
  private failHandler?: FailHandler;
  private demandCommandCount = 0;
  private demandCommandMsg?: string;

  constructor(
    name: string,
    description: string,
    programName: string,
    version?: string,
    parent?: CommandConfig,
    rootConfig?: CommandConfig
  ) {
    this.programName = programName;
    this.version = version;
    this.config = {
      name,
      description,
      options: new Map(),
      positionals: [],
      subcommands: new Map(),
      parent,
      middleware: [],
      examples: [],
    };
    this.rootConfig = rootConfig ?? this.config;
  }

  /** Add an option */
  option<K extends string, C extends OptionConfig>(name: K, config: C): Command<TOptions & Record<K, C>> {
    const type = config.type ?? (typeof config.default === 'number' ? 'number' : typeof config.default === 'boolean' ? 'boolean' : 'string');
    this.config.options.set(name, { name, config: { ...config, type } as OptionConfig & { type: OptionType } });
    return this as unknown as Command<TOptions & Record<K, C>>;
  }

  /** Add a positional argument: <required> or [optional] */
  positional(name: string, config: PositionalConfig = {}): this {
    const required = name.startsWith('<');
    const cleanName = name.replace(/[<>\[\]]/g, '');
    this.config.positionals.push({ name: cleanName, required, config });
    return this;
  }

  /** Add a subcommand */
  command(name: string, description: string): Command<Record<string, never>> {
    const sub = new Command<Record<string, never>>(name, description, this.programName, this.version, this.config, this.rootConfig);
    sub.envPrefix = this.envPrefix;
    sub.strictMode = this.strictMode;
    sub.failHandler = this.failHandler;
    sub.demandCommandCount = this.demandCommandCount;
    sub.demandCommandMsg = this.demandCommandMsg;
    this.config.subcommands.set(name, sub.config);
    return sub;
  }

  /** Set as default command (runs when no command given) */
  default(): this {
    this.config.isDefault = true;
    return this;
  }

  /** Add middleware */
  middleware(fn: MiddlewareFunc): this {
    this.config.middleware.push(fn);
    return this;
  }

  /** Add an example */
  example(cmd: string, desc = ''): this {
    this.config.examples.push({ cmd, desc });
    return this;
  }

  /** Add epilog text */
  epilog(text: string): this {
    this.config.epilog = text;
    return this;
  }

  /** Group options in help */
  group(optionNames: string[], groupName: string): this {
    for (const name of optionNames) {
      const opt = this.config.options.get(name);
      if (opt) opt.config.group = groupName;
    }
    return this;
  }

  /** Enable environment variable loading */
  env(prefix: string): this {
    this.envPrefix = prefix;
    return this;
  }

  /** Load config from file */
  configFile(path: string): this {
    this.configPath = path;
    return this;
  }

  /** Enable strict mode (error on unknown options) */
  strict(): this {
    this.strictMode = true;
    return this;
  }

  /** Demand at least N commands */
  demandCommand(count = 1, msg?: string): this {
    this.demandCommandCount = count;
    this.demandCommandMsg = msg;
    return this;
  }

  /** Custom fail handler */
  fail(handler: FailHandler): this {
    this.failHandler = handler;
    return this;
  }

  /** Set action handler */
  action(handler: (args: { [K in keyof TOptions]: InferType<TOptions[K]> } & { _: string[] }) => void | Promise<void>): this {
    this.config.action = handler as (args: Record<string, unknown>) => void | Promise<void>;
    return this;
  }

  /** Parse and execute */
  async run(argv: string[] = process.argv.slice(2)): Promise<void> {
    try {
      await this.execute(argv, this.rootConfig);
    } catch (err) {
      if (this.failHandler) {
        this.failHandler(err instanceof Error ? err.message : String(err), err instanceof Error ? err : undefined);
      } else {
        throw err;
      }
    }
  }

  private async execute(argv: string[], cmd: CommandConfig): Promise<void> {
    // Version flag at root
    if (this.version && cmd.name === '$root' && (argv.includes('-V') || argv.includes('--version'))) {
      console.log(this.version);
      return;
    }

    // Route to subcommand first
    if (cmd.subcommands.size > 0) {
      // Find command name in argv (not flag values)
      const commandNames = [...cmd.subcommands.keys()];
      const cmdArg = argv.find(a => !a.startsWith('-') && commandNames.includes(a));

      if (cmdArg) {
        const idx = argv.indexOf(cmdArg);
        const subCmd = cmd.subcommands.get(cmdArg)!;
        await this.execute([...argv.slice(0, idx), ...argv.slice(idx + 1)], subCmd);
        return;
      }

      // Check for default command (when no explicit command given)
      const defaultCmd = [...cmd.subcommands.values()].find(c => c.isDefault);
      if (defaultCmd) {
        await this.execute(argv, defaultCmd);
        return;
      }

      // Demand command check
      if (this.demandCommandCount > 0 && !argv.includes('-h') && !argv.includes('--help')) {
        throw new Error(this.demandCommandMsg || 'You need to specify a command');
      }
    }

    // Help flag
    if (argv.includes('-h') || argv.includes('--help')) {
      console.log(generateHelp(cmd, this.programName));
      return;
    }

    // Load config file
    const configValues = await loadConfigFile(this.configPath);

    // Load env vars
    const envValues = loadEnvVars(cmd.options, this.envPrefix);

    // Parse arguments
    const { parsed, positionalValues, errors } = parseArgs(argv, cmd.options, cmd.positionals, this.strictMode);

    // Merge: defaults < config < env < argv
    const merged: Record<string, unknown> = { ...configValues, ...envValues, ...parsed };

    // Apply coerce functions
    for (const [name, opt] of cmd.options) {
      if (opt.config.coerce && merged[name] !== undefined) {
        merged[name] = opt.config.coerce(merged[name]);
      }
    }

    // Set positional values
    for (let i = 0; i < cmd.positionals.length; i++) {
      const pos = cmd.positionals[i];
      let value: unknown = positionalValues[i] ?? pos.config.default;
      if (pos.config.coerce && value !== undefined) {
        value = pos.config.coerce(value);
      }
      merged[pos.name] = value;
    }

    // Validate
    const validationErrors = validate(merged, cmd.options, cmd.positionals, positionalValues);
    const allErrors = [...errors, ...validationErrors];

    if (allErrors.length > 0) {
      throw new Error(allErrors.join('\n'));
    }

    // Run middleware
    for (const mw of cmd.middleware) {
      const result = await mw(merged);
      if (result && typeof result === 'object') {
        Object.assign(merged, result);
      }
    }

    // Execute action
    if (cmd.action) {
      merged._ = positionalValues.slice(cmd.positionals.length);
      await cmd.action(merged);
    } else if (cmd.subcommands.size > 0) {
      console.log(generateHelp(cmd, this.programName));
    }
  }

  /** @internal */
  _getConfig(): CommandConfig {
    return this.config;
  }
}
