/**
 * Validation utilities for args-kingdom CLI framework
 */

import type { ParsedOption, ParsedPositional } from './types.js';

export function validate(
  parsed: Record<string, unknown>,
  options: Map<string, ParsedOption>,
  positionals: ParsedPositional[],
  positionalValues: string[]
): string[] {
  const errors: string[] = [];

  // Validate options
  for (const [name, opt] of options) {
    const value = parsed[name];
    const { config } = opt;

    // Required check
    if (config.required && (value === undefined || value === '' || (Array.isArray(value) && value.length === 0))) {
      errors.push(`Missing required option: --${name}`);
    }

    // Choices check
    if (config.choices && value !== undefined && value !== '' && !Array.isArray(value)) {
      if (!config.choices.includes(value as string | number)) {
        errors.push(`Invalid value for --${name}: "${value}". Choices: ${config.choices.join(', ')}`);
      }
    }

    // Conflicts check
    if (config.conflicts && value !== undefined && value !== false && value !== '') {
      const conflicts = Array.isArray(config.conflicts) ? config.conflicts : [config.conflicts];
      for (const conflict of conflicts) {
        const conflictValue = parsed[conflict];
        if (conflictValue !== undefined && conflictValue !== false && conflictValue !== '') {
          errors.push(`Options --${name} and --${conflict} cannot be used together`);
        }
      }
    }

    // Implies check
    if (config.implies && value !== undefined && value !== false && value !== '') {
      const implies = Array.isArray(config.implies) ? config.implies : [config.implies];
      for (const implied of implies) {
        const impliedValue = parsed[implied];
        if (impliedValue === undefined || impliedValue === false || impliedValue === '') {
          errors.push(`Option --${name} requires --${implied}`);
        }
      }
    }
  }

  // Validate positionals
  for (let i = 0; i < positionals.length; i++) {
    const pos = positionals[i];
    const value = positionalValues[i];

    if (pos.required && value === undefined) {
      errors.push(`Missing required argument: <${pos.name}>`);
    }

    if (pos.config.choices && value !== undefined) {
      if (!pos.config.choices.includes(value)) {
        errors.push(`Invalid value for <${pos.name}>: "${value}". Choices: ${pos.config.choices.join(', ')}`);
      }
    }
  }

  return errors;
}
