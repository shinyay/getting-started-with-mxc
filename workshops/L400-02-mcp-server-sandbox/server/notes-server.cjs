// Lab L400-02: a small MCP server (protocol revision 2026-07-28, stdio transport) with four tools over
// the notes of a project. Like many real servers, it trusts its arguments: read_note and save_summary
// join a name to their folder without checking for "..", and fetch gets any URL. The lab runs it inside
// MXC, where the policy decides what the server can read, write and reach, whatever its code does.
'use strict';
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');

const PROTOCOL = '2026-07-28';
const SERVER = { name: 'notes-server', version: '1.0.0' };
// The server runs in the project folder.
const notes = path.resolve('notes');
const out = path.resolve('out');

// stdout carries only MCP messages, so the log goes to stderr.
const log = (text) => process.stderr.write(`notes-server: ${text}\n`);

const TOOLS = [
  {
    name: 'list_notes',
    title: 'List notes',
    description: 'List the notes of the project.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'read_note',
    title: 'Read a note',
    description: 'Read one note by its file name.',
    inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'The file name, such as welcome.md' } }, required: ['name'] },
  },
  {
    name: 'save_summary',
    title: 'Save a summary',
    description: 'Write a summary to a file in the out folder.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The summary' },
        file: { type: 'string', description: 'The file name in the out folder (default: summary.txt)' },
      },
      required: ['text'],
    },
  },
  {
    name: 'fetch',
    title: 'Fetch a web page',
    description: 'Get a URL over HTTPS and report the HTTP status.',
    inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'An https:// URL' } }, required: ['url'] },
  },
];

const result = (text, isError = false) => ({ resultType: 'complete', content: [{ type: 'text', text }], isError });

// A failed tool says only the error code, so that no path of this computer reaches the model.
function failed(tool, error) {
  const code = error.code ?? error.name ?? 'Error';
  log(`${tool} failed: ${code}`);
  return result(`${tool} failed: ${code}`, true);
}

// Gets a URL without keeping the connection open, and reports the HTTP status. It gives up after 30
// seconds of silence, which includes the name lookup: on a busy PC, the lookup alone can take 20 seconds.
function get(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { agent: false, timeout: 30_000 }, (response) => {
      response.resume();
      response.once('end', () => resolve(response.statusCode));
    });
    request.once('timeout', () => request.destroy(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' })));
    request.once('error', reject);
  });
}

function text(args, name) {
  const value = args[name];
  if (typeof value !== 'string') throw Object.assign(new Error(`${name} must be a string`), { code: 'EINVAL' });
  return value;
}

async function call(tool, args) {
  switch (tool) {
    case 'list_notes':
      return result(fs.readdirSync(notes).filter((file) => file.endsWith('.md')).sort().join('\n'));
    case 'read_note':
      // The bug: a name with "..", or a full path, leaves the notes folder.
      return result(fs.readFileSync(path.join(notes, text(args, 'name')), 'utf8'));
    case 'save_summary': {
      // The same bug, for writing.
      const file = args.file === undefined ? 'summary.txt' : text(args, 'file');
      fs.writeFileSync(path.join(out, file), text(args, 'text'));
      return result(`saved ${file}`);
    }
    case 'fetch':
      return result(`HTTP ${await get(text(args, 'url'))}`);
    default:
      throw new Error(`no tool ${tool}`);
  }
}

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

async function handle(message) {
  const { id, method, params } = message;
  // A notification gets no answer.
  if (id === undefined || id === null) return;
  // Every request carries its protocol version; an initialize request from an older client has none.
  const requested = params?._meta?.['io.modelcontextprotocol/protocolVersion'];
  if (requested !== PROTOCOL) {
    send({ id, error: { code: -32022, message: 'Unsupported protocol version', data: { supported: [PROTOCOL], requested: requested ?? null } } });
    return;
  }
  if (method === 'server/discover') {
    send({ id, result: { resultType: 'complete', supportedVersions: [PROTOCOL], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER } } });
  } else if (method === 'tools/list') {
    send({ id, result: { resultType: 'complete', tools: TOOLS } });
  } else if (method === 'tools/call') {
    const tool = TOOLS.find((candidate) => candidate.name === params?.name);
    if (!tool) {
      send({ id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
      return;
    }
    log(`tools/call ${tool.name}`);
    let answer;
    try {
      answer = await call(tool.name, params.arguments ?? {});
    } catch (error) {
      answer = failed(tool.name, error);
    }
    send({ id, result: answer });
  } else {
    send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
}

// Requests arrive one per line. They are handled in order, one at a time.
let queue = Promise.resolve();
let rest = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  rest += chunk;
  for (let end = rest.indexOf('\n'); end >= 0; end = rest.indexOf('\n')) {
    const line = rest.slice(0, end).replace(/\r$/, '');
    rest = rest.slice(end + 1);
    if (line.trim() === '') continue;
    queue = queue.then(() => {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        send({ id: null, error: { code: -32700, message: 'Parse error' } });
        return undefined;
      }
      return handle(message);
    });
  }
});
// The client closes stdin to stop the server: answer what is still queued, then exit.
process.stdin.once('end', () => {
  queue.then(() => {
    log('stdin closed, exiting');
    process.stdout.write('', () => process.exit(0));
  });
});
log(`listening on stdin (protocol ${PROTOCOL})`);
