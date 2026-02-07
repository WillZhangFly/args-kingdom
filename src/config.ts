/**
 * Environment and config file loading for args-kingdom CLI framework
 */

import type { ParsedOption } from './types.js';

export function loadEnvVars(
  options: Map<string, ParsedOption>,
  prefix?: string
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [name, opt] of options) {
    const envName = opt.config.env || (prefix ? `${prefix}_${name.toUpperCase().replace(/-/g, '_')}` : null);
    if (envName && process.env[envName] !== undefined) {
      const value = process.env[envName]!;
      if (opt.config.type === 'boolean') {
        result[name] = value !== '0' && value.toLowerCase() !== 'false';
      } else if (opt.config.type === 'number') {
        result[name] = Number(value);
      } else if (opt.config.type === 'array') {
        result[name] = value.split(',');
      } else {
        result[name] = value;
      }
    }
  }

  return result;
}

export async function loadConfigFile(configPath?: string): Promise<Record<string, unknown>> {
  if (!configPath) return {};

  try {
    const fs = await import('fs');
    const path = await import('path');

    const ext = path.extname(configPath);
    const content = fs.readFileSync(configPath, 'utf-8');

    if (ext === '.json') {
      return JSON.parse(content);
    } else if (ext === '.js' || ext === '.mjs') {
      const module = await import(configPath);
      return module.default || module;
    }
  } catch {
    // Config file not found or invalid - ignore
  }

  return {};
}
