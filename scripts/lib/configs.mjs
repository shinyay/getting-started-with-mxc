import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

// The contract versions that MXC v1.3.0 accepts: schemas/schema-version.json in microsoft/mxc
// has "min": "0.9.0-alpha" and "maxSupported": "1.1.0-alpha".
export const SCHEMAS = {
  '0.9.0-alpha': 'schemas/mxc/1.3.0/mxc-config.schema.0.9.0-alpha.json',
  '1.0.0': 'schemas/mxc/1.3.0/mxc-config.schema.1.0.0.json',
  '1.1.0-alpha': 'schemas/mxc/1.3.0/mxc-config.schema.1.1.0-alpha.json',
};

export const PHASES = ['provision-session', 'provision', 'start', 'exec', 'stop', 'deprovision-session', 'deprovision'];

// `wxc-exec --operation <phase>` inserts these top-level fields, and MXC rejects a request
// that already has them (docs/schema.md L48-L57 in microsoft/mxc v1.3.0).
// `wslc.provision.sessionId` is part of the body and is not affected.
const ROUTING_FIELDS = ['phase', 'sandboxId', 'sessionId'];
const PLACEHOLDER_ID = 'placeholder-id-from-provision';
const MARKER = /^<!--\s*mxc-config:\s*(.*?)\s*-->$/;

export function loadValidators(root) {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  return Object.fromEntries(
    Object.entries(SCHEMAS).map(([version, file]) => [version, ajv.compile(JSON.parse(readFileSync(path.join(root, file), 'utf8')))]),
  );
}

/** Parses JSON text, or returns undefined when it is not valid JSON. */
export function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** True when a parsed value has the shape of an MXC request. */
export function looksLikeRequest(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value.version === 'string'
    && ('containment' in value || 'process' in value || 'phase' in value);
}

/**
 * Reads the `<!-- mxc-config: ... -->` marker on the line before a code block.
 * Returns null when the line is not a marker, { error } for an unknown token,
 * and otherwise { skip, invalid, phase }.
 */
export function parseMarker(line) {
  const match = line.match(MARKER);
  if (!match) return null;
  const marker = { skip: false, invalid: false, phase: undefined };
  for (const token of match[1].split(/\s+/).filter(Boolean)) {
    const phase = token.match(/^phase=(.+)$/)?.[1];
    if (token === 'skip') marker.skip = true;
    else if (token === 'invalid') marker.invalid = true;
    else if (phase !== undefined && PHASES.includes(phase)) marker.phase = phase;
    else return { error: `unknown mxc-config marker "${token}" (use skip, invalid or phase=<${PHASES.join('|')}>)` };
  }
  return marker;
}

/**
 * Parses and validates one request. Returns the reasons it fails, or [] when it is valid.
 * With `phase`, the text is a file for `wxc-exec --operation <phase>`: it must not contain
 * the routing fields, and they are added, with a placeholder ID, before schema validation.
 */
export function requestFailures(text, validators, phase) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return [`not valid JSON (${error.message})`];
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return ['is not a JSON object'];
  let request = value;
  if (phase) {
    const present = ROUTING_FIELDS.filter((field) => Object.hasOwn(value, field));
    if (present.length > 0) {
      return [`remove ${present.join(', ')}: wxc-exec --operation ${phase} inserts the routing fields and rejects duplicates`];
    }
    request = { ...value, phase };
    if (phase === 'deprovision-session') request.sessionId = PLACEHOLDER_ID;
    else if (phase !== 'provision' && phase !== 'provision-session') request.sandboxId = PLACEHOLDER_ID;
  }
  const validator = validators[request.version];
  if (!validator) return [`version ${JSON.stringify(request.version)} is not one of ${Object.keys(validators).join(', ')}`];
  if (validator(request)) return [];
  const details = validator.errors.slice(0, 5).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');
  return [`does not match schema ${request.version}: ${details}`];
}

/**
 * Compares the result with the expectation. An example that must fail passes the check
 * when it fails for any reason. Returns a problem message, or null.
 */
export function unexpectedOutcome(failures, expectInvalid) {
  if (expectInvalid) return failures.length === 0 ? 'expected to fail validation, but it is a valid request' : null;
  return failures.length === 0 ? null : failures.join('; ');
}
