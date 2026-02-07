/**
 * Help generator for args-kingdom CLI framework
 */

import type { CommandConfig, ParsedOption } from './types.js';

export function generateHelp(cmd: CommandConfig, programName: string): string {
  const lines: string[] = [];
  const fullName = getFullCommandName(cmd, programName);

  // Usage line
  const hasSubcommands = cmd.subcommands.size > 0;
  const hasOptions = cmd.options.size > 0;
  let usage = `Usage: ${fullName}`;
  if (hasSubcommands) usage += ' <command>';
  for (const pos of cmd.positionals) {
    usage += pos.required ? ` <${pos.name}>` : ` [${pos.name}]`;
  }
  if (hasOptions) usage += ' [options]';
  lines.push(usage);
  lines.push('');

  // Description
  if (cmd.description) {
    lines.push(cmd.description);
    lines.push('');
  }

  // Commands
  if (hasSubcommands) {
    lines.push('Commands:');
    const maxLen = Math.max(...[...cmd.subcommands.keys()].map(k => k.length));
    for (const [name, sub] of cmd.subcommands) {
      const defaultMark = sub.isDefault ? ' (default)' : '';
      lines.push(`  ${name.padEnd(maxLen + 2)} ${sub.description}${defaultMark}`);
    }
    lines.push('');
  }

  // Positionals
  if (cmd.positionals.length > 0) {
    lines.push('Arguments:');
    const maxLen = Math.max(...cmd.positionals.map(p => p.name.length + 2));
    for (const pos of cmd.positionals) {
      const name = pos.required ? `<${pos.name}>` : `[${pos.name}]`;
      lines.push(`  ${name.padEnd(maxLen + 2)} ${pos.config.desc || ''}`);
    }
    lines.push('');
  }

  // Group options
  const groups = new Map<string, ParsedOption[]>();
  groups.set('Options:', []);

  for (const [, opt] of cmd.options) {
    const group = opt.config.group || 'Options:';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(opt);
  }

  for (const [groupName, opts] of groups) {
    if (opts.length === 0 && groupName === 'Options:') continue;
    if (opts.length === 0) continue;

    lines.push(groupName);
    const optLines: [string, string][] = [];

    for (const opt of opts) {
      let flag = `--${opt.name}`;
      const aliases = Array.isArray(opt.config.alias) ? opt.config.alias : opt.config.alias ? [opt.config.alias] : [];
      if (aliases.length > 0) {
        flag = aliases.map(a => `-${a}`).join(', ') + ', ' + flag;
      }
      if (opt.config.type === 'string' || opt.config.type === 'number') {
        flag += ` <${opt.config.type}>`;
      } else if (opt.config.type === 'array') {
        flag += ' <items..>';
      }

      let desc = opt.config.desc || '';
      if (opt.config.default !== undefined && opt.config.type !== 'boolean' && opt.config.type !== 'count') {
        desc += ` [default: ${opt.config.default}]`;
      }
      if (opt.config.choices) {
        desc += ` [choices: ${opt.config.choices.join(', ')}]`;
      }
      if (opt.config.required) {
        desc += ' [required]';
      }
      if (opt.config.env) {
        desc += ` [env: ${opt.config.env}]`;
      }
      optLines.push([flag, desc]);
    }

    // Add built-in help
    if (groupName === 'Options:') {
      optLines.push(['-h, --help', 'Show help']);
    }

    const maxFlagLen = Math.max(...optLines.map(([f]) => f.length));
    for (const [flag, desc] of optLines) {
      lines.push(`  ${flag.padEnd(maxFlagLen + 2)} ${desc}`);
    }
    lines.push('');
  }

  // Examples
  if (cmd.examples.length > 0) {
    lines.push('Examples:');
    for (const ex of cmd.examples) {
      lines.push(`  $ ${ex.cmd}`);
      if (ex.desc) lines.push(`    ${ex.desc}`);
    }
    lines.push('');
  }

  // Epilog
  if (cmd.epilog) {
    lines.push(cmd.epilog);
  }

  return lines.join('\n').trimEnd();
}

export function getFullCommandName(cmd: CommandConfig, programName: string): string {
  const names: string[] = [];
  let current: CommandConfig | undefined = cmd;
  while (current) {
    if (current.name !== '$root') names.unshift(current.name);
    current = current.parent;
  }
  names.unshift(programName);
  return names.join(' ');
}
