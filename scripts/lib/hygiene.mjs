// Patterns that must not appear in a public repository: personal folders from the
// machines where the labs were verified, internal package feeds, and credentials.
// Placeholders such as <user>, %USERPROFILE% and $HOME are allowed.

const PLACEHOLDER = /^(?:<.*|%.*|\$.*|\{.*|\[.*|\.\.\.|…)$/;
// Windows' own accounts, and the accounts that IsolationSession creates, which Windows names like M5-N6.
const WINDOWS_ACCOUNTS = /^(?:Public|Default|All Users|runneradmin|[A-Z]\d+-[A-Z]\d+)$/i;

// A Windows user name cannot contain " / \ [ ] : ; | = , + * ? < >, so a name ends at any of them,
// except [ and ], which placeholders such as [user] use.
const RULES = [
  {
    id: 'personal-path',
    pattern: /\b[A-Za-z]:(?:\\\\|\\|\/)Users(?:\\\\|\\|\/)([^\\/\s"'`<>|:*?,;=+]+)/g,
    allow: (name) => PLACEHOLDER.test(name) || WINDOWS_ACCOUNTS.test(name),
  },
  {
    id: 'personal-path',
    pattern: /\/mnt\/[a-z]\/Users\/([^/\s"'`<>,;=+]+)/gi,
    allow: (name) => PLACEHOLDER.test(name) || WINDOWS_ACCOUNTS.test(name),
  },
  {
    id: 'personal-path',
    pattern: /(?<![\w.:/-])\/home\/([^/\s"'`<>)]+)/g,
    allow: (name) => PLACEHOLDER.test(name) || /^(?:runner|ubuntu)$/.test(name),
  },
  {
    id: 'personal-path',
    pattern: /(?<![\w.:/-])\/Users\/([^/\s"'`<>)]+)/g,
    allow: (name) => PLACEHOLDER.test(name) || /^(?:Shared|runner)$/.test(name),
  },
  { id: 'internal-feed', pattern: /pkgs\.visualstudio\.com|pkgs\.dev\.azure\.com|\/_packaging\//gi },
  { id: 'credential', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abpr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g },
  { id: 'credential', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
];

/** Returns { line, rule, text } for every match in a text file. */
export function scanHygiene(text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((lineText, index) => {
    for (const rule of RULES) {
      for (const match of lineText.matchAll(rule.pattern)) {
        if (rule.allow && rule.allow(match[1] ?? '')) continue;
        findings.push({ line: index + 1, rule: rule.id, text: match[0] });
      }
    }
  });
  return findings;
}

/** Checks that an npm lockfile only points at the public registry with sha512 integrity. */
export function checkLockfile(json) {
  const problems = [];
  for (const [name, entry] of Object.entries(json.packages ?? {})) {
    if (name === '' || entry.link) continue;
    if (typeof entry.resolved === 'string' && !entry.resolved.startsWith('https://registry.npmjs.org/') && !entry.resolved.startsWith('file:')) {
      problems.push(`${name}: resolved is not on https://registry.npmjs.org/`);
    }
    if (typeof entry.integrity === 'string' && !entry.integrity.startsWith('sha512-')) {
      problems.push(`${name}: integrity is not sha512`);
    }
  }
  return problems;
}
