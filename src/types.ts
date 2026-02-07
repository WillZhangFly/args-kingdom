/**
 * Type definitions for args-kingdom CLI framework
 */

export type OptionType = 'string' | 'number' | 'boolean' | 'array' | 'count';

export interface OptionConfig {
  type?: OptionType;
  alias?: string | string[];
  desc?: string;
  default?: unknown;
  required?: boolean;
  choices?: readonly (string | number)[];
  conflicts?: string | string[];
  implies?: string | string[];
  coerce?: (value: unknown) => unknown;
  env?: string;
  group?: string;
}

export interface PositionalConfig {
  desc?: string;
  required?: boolean;
  default?: unknown;
  choices?: readonly (string | number)[];
  coerce?: (value: unknown) => unknown;
}

export interface ParsedOption {
  name: string;
  config: OptionConfig & { type: OptionType };
}

export interface ParsedPositional {
  name: string;
  required: boolean;
  config: PositionalConfig;
}

export interface Example {
  cmd: string;
  desc: string;
}

export interface CommandConfig {
  name: string;
  description: string;
  options: Map<string, ParsedOption>;
  positionals: ParsedPositional[];
  action?: (args: Record<string, unknown>) => void | Promise<void>;
  subcommands: Map<string, CommandConfig>;
  parent?: CommandConfig;
  middleware: MiddlewareFunc[];
  examples: Example[];
  epilog?: string;
  isDefault?: boolean;
}

export type MiddlewareFunc = (
  args: Record<string, unknown>
) => void | Promise<void> | Record<string, unknown> | Promise<Record<string, unknown>>;

export type FailHandler = (msg: string, err?: Error) => void;

export type InferType<T extends OptionConfig> =
  T['type'] extends 'number' ? number :
  T['type'] extends 'boolean' ? boolean :
  T['type'] extends 'array' ? string[] :
  T['type'] extends 'count' ? number :
  T['type'] extends 'string' ? string :
  T['default'] extends number ? number :
  T['default'] extends boolean ? boolean :
  T['default'] extends unknown[] ? string[] :
  string;
