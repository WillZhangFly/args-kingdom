import { test } from 'node:test';
import assert from 'node:assert';
import { cli, parse } from '../dist/index.js';

// ============================================================================
// parse() tests
// ============================================================================

test('parse: number with default', () => {
  const args = parse({ port: { type: 'number', default: 3000 } }, ['--port', '8080']);
  assert.strictEqual(args.port, 8080);
});

test('parse: uses default', () => {
  const args = parse({ port: { type: 'number', default: 3000 } }, []);
  assert.strictEqual(args.port, 3000);
});

test('parse: boolean flag', () => {
  const args = parse({ verbose: { type: 'boolean' } }, ['--verbose']);
  assert.strictEqual(args.verbose, true);
});

test('parse: boolean negation', () => {
  const args = parse({ verbose: { type: 'boolean', default: true } }, ['--no-verbose']);
  assert.strictEqual(args.verbose, false);
});

test('parse: aliases', () => {
  const args = parse(
    { port: { type: 'number', default: 3000, alias: 'p' }, verbose: { type: 'boolean', alias: 'v' } },
    ['-p', '8080', '-v']
  );
  assert.strictEqual(args.port, 8080);
  assert.strictEqual(args.verbose, true);
});

test('parse: array type', () => {
  const args = parse({ files: { type: 'array' } }, ['--files', 'a.txt', '--files', 'b.txt']);
  assert.deepStrictEqual(args.files, ['a.txt', 'b.txt']);
});

test('parse: count type', () => {
  const args = parse({ verbose: { type: 'count', alias: 'v' } }, ['-v', '-v', '-v']);
  assert.strictEqual(args.verbose, 3);
});

test('parse: required validation', () => {
  assert.throws(() => {
    parse({ name: { type: 'string', required: true } }, []);
  }, /Missing required option/);
});

test('parse: choices validation', () => {
  assert.throws(() => {
    parse({ env: { type: 'string', choices: ['dev', 'prod'] } }, ['--env', 'staging']);
  }, /Invalid value.*Choices/);
});

test('parse: conflicts validation', () => {
  assert.throws(() => {
    parse({
      json: { type: 'boolean', conflicts: 'verbose' },
      verbose: { type: 'boolean' }
    }, ['--json', '--verbose']);
  }, /cannot be used together/);
});

test('parse: implies validation', () => {
  assert.throws(() => {
    parse({
      cache: { type: 'boolean', implies: 'output' },
      output: { type: 'string' }
    }, ['--cache']);
  }, /requires/);
});

test('parse: coerce function', () => {
  const args = parse({
    date: { type: 'string', coerce: (v) => new Date(v) }
  }, ['--date', '2024-01-01']);
  assert.ok(args.date instanceof Date);
});

// ============================================================================
// cli() tests
// ============================================================================

test('cli: basic command', async () => {
  let result = null;
  const app = cli('myapp')
    .command('serve', 'Start server')
      .option('port', { alias: 'p', type: 'number', default: 3000 })
      .action((args) => { result = args; });

  await app.run(['serve', '--port', '8080']);
  assert.strictEqual(result.port, 8080);
});

test('cli: positional arguments', async () => {
  let result = null;
  const app = cli('myapp')
    .command('copy', 'Copy files')
      .positional('<source>', { desc: 'Source file' })
      .positional('[dest]', { desc: 'Destination', default: '.' })
      .action((args) => { result = args; });

  await app.run(['copy', 'file.txt']);
  assert.strictEqual(result.source, 'file.txt');
  assert.strictEqual(result.dest, '.');
});

test('cli: required positional validation', async () => {
  const app = cli('myapp')
    .command('copy', 'Copy files')
      .positional('<source>')
      .action(() => {});

  await assert.rejects(() => app.run(['copy']), /Missing required argument/);
});

test('cli: middleware', async () => {
  let middlewareRan = false;
  const app = cli('myapp')
    .command('test', 'Test')
      .middleware((args) => {
        middlewareRan = true;
        return { ...args, added: true };
      })
      .action((args) => {
        assert.strictEqual(args.added, true);
      });

  await app.run(['test']);
  assert.strictEqual(middlewareRan, true);
});

test('cli: default command', async () => {
  let result = null;
  const app = cli('myapp')
    .command('serve', 'Start server')
      .default()
      .option('port', { type: 'number', default: 3000 })
      .action((args) => { result = args; });

  await app.run(['--port', '8080']);
  assert.strictEqual(result.port, 8080);
});

test('cli: strict mode', async () => {
  const app = cli('myapp')
    .strict()
    .command('test', 'Test')
      .action(() => {});

  await assert.rejects(() => app.run(['test', '--unknown']), /Unknown option/);
});

test('cli: fail handler', async () => {
  let errorMsg = null;
  const app = cli('myapp')
    .fail((msg) => { errorMsg = msg; })
    .command('test', 'Test')
      .option('name', { type: 'string', required: true })
      .action(() => {});

  await app.run(['test']);
  assert.ok(errorMsg.includes('Missing required'));
});

test('cli: help output', async () => {
  let output = '';
  const log = console.log;
  console.log = (msg) => { output = msg; };

  const app = cli('myapp', '1.0.0')
    .command('serve', 'Start the server')
      .option('port', { alias: 'p', type: 'number', default: 3000, desc: 'Port number' });

  await app.run(['--help']);
  console.log = log;

  assert.ok(output.includes('Usage: myapp'));
  assert.ok(output.includes('serve'));
});

test('cli: command help with options', async () => {
  let output = '';
  const log = console.log;
  console.log = (msg) => { output = msg; };

  const app = cli('myapp')
    .command('serve', 'Start the server')
      .option('port', { alias: 'p', type: 'number', default: 3000, desc: 'Port number' });

  await app.run(['serve', '--help']);
  console.log = log;

  assert.ok(output.includes('Start the server'));
  assert.ok(output.includes('-p, --port'));
});

test('cli: version flag', async () => {
  let output = '';
  const log = console.log;
  console.log = (msg) => { output = msg; };

  const app = cli('myapp', '2.0.0');
  await app.run(['-V']);
  console.log = log;

  assert.strictEqual(output, '2.0.0');
});

test('cli: examples in help', async () => {
  let output = '';
  const log = console.log;
  console.log = (msg) => { output = msg; };

  const app = cli('myapp')
    .command('serve', 'Start server')
      .example('myapp serve --port 8080', 'Start on port 8080');

  await app.run(['serve', '--help']);
  console.log = log;

  assert.ok(output.includes('Examples:'));
  assert.ok(output.includes('myapp serve --port 8080'));
});

test('cli: option groups', async () => {
  let output = '';
  const log = console.log;
  console.log = (msg) => { output = msg; };

  const app = cli('myapp')
    .command('serve', 'Start server')
      .option('port', { type: 'number' })
      .option('host', { type: 'string' })
      .option('verbose', { type: 'boolean' })
      .group(['port', 'host'], 'Server Options:');

  await app.run(['serve', '--help']);
  console.log = log;

  assert.ok(output.includes('Server Options:'));
});

test('cli: demandCommand', async () => {
  const app = cli('myapp')
    .demandCommand(1, 'Please specify a command')
    .command('serve', 'Start server')
      .action(() => {});

  await assert.rejects(() => app.run([]), /Please specify a command/);
});
