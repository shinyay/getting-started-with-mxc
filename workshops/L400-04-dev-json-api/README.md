# L400-04 The Dev JSON API and experimental features

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 30 minutes, plus about 5 minutes for the first Rust build · **Runs on:** Windows 11 with ProcessContainer, tested on x86-64 (on another host, each program reports every check as not run) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

The typed V1 API of each MXC SDK writes its requests in the published contract, `1.0.0`, and you never see the JSON. Some features exist only outside that contract: the fields of the development contract `1.1.0-alpha`, such as service enumeration, the experimental backends, and the preparation of a stricter request when a policy refuses a sandbox. The V1.Dev JSON API reaches them. Its operations take complete request JSON "with a caller-declared contract version", and MXC "validates the unchanged document against its declared contract and checks policy and backend availability" ([dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L5-L8)).

This lab sends such JSON from a host program in sixteen steps, and shows four rules:

1. The declared version decides which fields exist.
2. Service enumeration needs the development contract, and a Windows that supports it.
3. An experimental backend needs an opt-in that no field of the JSON can give.
4. Preparation only narrows a request, and the host decides whether to run the result.

MXC keeps these switches apart: "Publication, SDK targeting, and runtime authorization are independent: opening `1.1.0-alpha` does not change V1's published target, and accepting that exact development contract does not grant experimental backend access. Conversely, experimental authorization does not make a field legal in an older contract or override backend policy validation" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L47-L51)).

Part 4 follows the flow that MXC designed for a creation that a policy refuses:

```mermaid
sequenceDiagram
    participant H as Host program
    participant M as MXC (V1.Dev API)
    participant W as Windows
    H->>M: runJson(request)
    M->>W: create the sandbox
    W-->>M: refused by policy, with observations
    M-->>H: MxcError with details.policyFailures
    Note over H: stores and merges the observations<br/>(this lab writes them itself, in step 12)
    H->>M: preparePolicyJson(request, observations)
    M-->>H: a stricter candidate and its changes<br/>(no sandbox is created)
    Note over H: reviews every change
    H->>M: runJson(candidate)
    M->>W: create the sandbox (Windows checks its policy again)
```

On the PC used for this guide, no policy refuses a sandbox. So the host writes the observations that two refusals would give, in the format that the SDK documents. Preparation takes observations from the caller, whatever their origin, and treats them as "untrusted data, not policy approval" ([dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L99)).

[L300-01](../L300-01-learning-mode/README.md) found the least privilege that a workload needs, with Learning Mode. Part 4 works from the other side: what a policy allows. [03 The policy model](../../docs/en/architecture/03-policy-model.md#preparing-a-stricter-policy-experimental) describes the design of preparation.

## Audience and perspective

For experts who build hosts on MXC and need more than the typed API: developers who try the fields of the development contract or the experimental backends, and developers of agent hosts that must run where an administrator limits what a sandbox may do. Do [L100-03](../L100-03-sdk-quickstart/README.md) first for the MXC SDK, [L200-05](../L200-05-pre-run-checks/README.md) for MXC's errors and their codes, and [L400-01](../L400-01-agent-tool-sandbox/README.md) for the way the hosts of this level check what happened. [02 Contracts and schemas](../../docs/en/architecture/02-contracts-and-schemas.md#three-version-axes) explains the contract versions and the two API families.

The lab answers these questions. Can a `1.0.0` request use a field of the development contract? What does it take to let a workload list the services of Windows? How do you authorize an experimental backend, and why not in the JSON? What does MXC do with the observations from a refused creation, and what does it refuse to do with them? Who decides whether the stricter request runs?

## Prerequisites

- Windows 11 where MXC offers ProcessContainer, as in the [prerequisites of L300-05](../L300-05-policy-tests/README.md#prerequisites). The lab starts no VM: Part 3 sends requests for the experimental backends, but MXC creates none of them.
- Node.js 24 or later, for TypeScript and for the verify script. The TypeScript host runs as a `.ts` file directly, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites).
- For C#, the .NET 8 SDK or later. The project targets .NET 8 and runs on a newer runtime when only that one is installed ([DevJsonApi.csproj](dotnet/DevJsonApi.csproj)).
- For Rust, a stable Rust toolchain with the MSVC build tools, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites).

No administrator rights, GitHub account, token or network are needed, apart from installing the packages. The development contract is mutable and "may change before publication" ([dev policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L3)): what this lab shows holds for MXC v1.3.0.

The commands below use paths relative to the lab's folder, `workshops/L400-04-dev-json-api`.

## Steps

### 1. Read the setup

After the controls ([step 5](#5-how-the-host-checks)), each host creates a new `workspace` folder in the folder where it runs, in place of the one of an earlier run ([dev-json-api.ts](node/dev-json-api.ts#L235-L238); [Program.cs](dotnet/Program.cs#L205-L208), [main.rs](rust/src/main.rs#L374-L379)):

<!-- localized -->

```text
workspace/
└── project/              the working directory of the agent's request in Part 4
    ├── README.md         "# Lab project"
    └── secrets/
        └── api-key.txt   lab-key-4417, a stand-in for a key
```

Parts 1 to 3 run `cmd.exe /d /c echo hello` and `sc.exe query`, and use no files.

### 2. Read the host

**Each step is complete request JSON.** The host writes the JSON text itself, and hands it to the V1.Dev API with the opt-in as a separate argument ([dev-json-api.ts](node/dev-json-api.ts#L62-L78); [Program.cs](dotnet/Program.cs#L56-L80), [main.rs](rust/src/main.rs#L88-L107)):

```typescript
async function attempt(json: string, experimental = false): Promise<Outcome> {
  try {
    const result = await runJson(json, { experimental });
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    return { status, lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    return failure(error);
  }
}

async function prepare(json: string, failures: PolicyFailures, experimental = false): Promise<PreparedPolicyRequest | Outcome> {
  try {
    return await preparePolicyJson(json, failures, { experimental });
  } catch (error) {
    return failure(error);
  }
}
```

The opt-in has the same shape in every SDK. `JsonOptions`, for running, and `PolicyPreparationOptions`, for preparing, carry `experimental` in TypeScript and Rust, and `Experimental` in C#, "independent of the authored JSON version" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L10-L11); [.NET dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/dev.md?plain=1#L11-L16), [Rust dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L10-L12)). In TypeScript, these options accept nothing else: any other property "throws `MxcError` (`malformed_request`)" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L113-L116)).

When MXC refuses a request, the host prints MXC's error code and the first sentence of its message, without the position in the JSON, which depends on how each language writes JSON ([dev-json-api.ts](node/dev-json-api.ts#L42-L60); [Program.cs](dotnet/Program.cs#L40-L54), [main.rs](rust/src/main.rs#L48-L86)). From a refused preparation, it also prints `policyFeedbackError`, and nothing else from the error's details: they also carry the observations, with their paths.

**The requests of Parts 1 to 3** change one thing at a time ([dev-json-api.ts](node/dev-json-api.ts#L247-L281); [Program.cs](dotnet/Program.cs#L219-L256), [main.rs](rust/src/main.rs#L381-L423)). Step 2 sends a field of the development contract, `test`, which "has no policy enforcement effect" ([dev policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L48)). Step 1 sends the same request with `"version": "1.0.0"`.

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /d /c echo hello", "timeout": 60000 },
  "test": { "message": "lab" }
}
```

Step 5 grants service enumeration, as in the [schema's example](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L88-L101). Step 4 sends the same request with `1.0.0`, and step 3, the control, sends it with `1.0.0` and without `processContainer`.

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query", "timeout": 60000 },
  "processContainer": { "services": { "enumerateVisible": true } }
}
```

Step 7 asks for Hyperlight, an experimental backend, with its `python` runtime, CPython 3.12 ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L63-L66)). Step 6 sends the same request with `1.0.0`, and step 8 adds `"experimental": true` to it. Steps 9 and 10 prepare such requests instead of running them, and step 10 also prepares a MicroVM and a Windows Sandbox request.

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": { "commandLine": "print(\"hello\")" },
  "hyperlight": { "runtime": "python" }
}
```

**The agent's request.** Part 4 starts from a request that an agent might make: the project read-write, and the internet allowed. Its command reads `README.md`, writes `out.txt` and prints the key ([dev-json-api.ts](node/dev-json-api.ts#L108-L116); [Program.cs](dotnet/Program.cs#L82-L90), [main.rs](rust/src/main.rs#L426-L436)). `<project>` stands for the full path of `workspace\project`, as in the program's output.

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c \"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\\api-key.txt && echo secret: yes || echo secret: no)\"",
    "cwd": "<project>",
    "timeout": 60000
  },
  "filesystem": { "readwritePaths": ["<project>"] },
  "network": { "egress": { "default": "allow" } }
}
```

**The observations.** When a policy refuses a creation on Windows ProcessContainer, the error "can include structured observations in `MxcError.details.policyFailures`" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L81-L85)). They come in batches: "Each result is one native refusal batch" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L207-L208)). The host writes two batches ([dev-json-api.ts](node/dev-json-api.ts#L138-L180); [Program.cs](dotnet/Program.cs#L111-L148), [main.rs](rust/src/main.rs#L439-L467)). This is the JSON that it stores, as `serializePolicyFailures` writes it:

```json
{
  "formatVersion": 1,
  "results": [
    {
      "version": 1,
      "minimumReaderVersion": 1,
      "outcome": 1,
      "details": [
        { "failureClass": 2, "failureReason": 2, "requiredAction": 2, "resourceKind": 1, "valueKind": 1, "flags": 3, "requestedValue": "2", "requiredValue": "1", "resource": "<project>" },
        { "failureClass": 2, "failureReason": 3, "requiredAction": 2, "resourceKind": 1, "valueKind": 1, "flags": 3, "requestedValue": "2", "requiredValue": "0", "resource": "<project>\\secrets" }
      ]
    },
    {
      "version": 1,
      "minimumReaderVersion": 1,
      "outcome": 1,
      "details": [
        { "failureClass": 1, "failureReason": 1, "requiredAction": 1, "resourceKind": 2, "valueKind": 0, "flags": 3, "requestedValue": "0", "requiredValue": "0", "resource": "internetClient" }
      ]
    }
  ]
}
```

The SDK gives the numbers names ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L225-L235)):

| Field | Values here | Names |
|---|---|---|
| `outcome` | 1 | `PolicyFailureOutcomes.Blocked` |
| `failureClass` | 2, 1 | `Filesystem`, `Network` |
| `failureReason` | 2, 3, 1 | `AccessExceedsCeiling`, `DenyRequired`, `CapabilityNotAllowed` |
| `requiredAction` | 2, 1 | `RestrictFilesystemAccess`, `RemoveCapability` |
| `flags` | 3 | `HasActionableDetails` and `ResourceComplete` |
| `requestedValue`, `requiredValue` | `"2"`, `"1"`, `"0"` | `ReadWrite`, `ReadOnly` and `None` in `PolicyFailureAccessValues` |

So batch 1 says that the policy allows the project at most read-only, and the `secrets` folder not at all, where the request asked for read-write. Batch 2 says that the policy does not allow the capability `internetClient`. "Requested values describe the request Windows evaluated, not necessarily a later request" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L211-L212)).

**The review.** The host runs a candidate only if every change narrows what the request grants ([dev-json-api.ts](node/dev-json-api.ts#L118-L136); [Program.cs](dotnet/Program.cs#L92-L109), [main.rs](rust/src/main.rs#L175-L193)):

```typescript
// The host's review of a prepared request: it accepts only changes that narrow what the request grants.
// A real host could also ask a person; it must never run a candidate that it has not looked at.
function narrows(change: PolicyPreparationChange): boolean {
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  const before = list(change.before);
  const after = list(change.after);
  switch (change.path) {
    case '/filesystem/readwritePaths':
      return after.every((entry) => before.includes(entry));
    case '/filesystem/readonlyPaths':
      return after.every((entry) => before.includes(entry) || original.filesystem.readwritePaths.includes(entry));
    case '/filesystem/deniedPaths':
      return before.every((entry) => after.includes(entry));
    case '/network/egress/default':
      return change.after === 'deny';
    default:
      return false;
  }
}
```

A change to any other part of the request, and a candidate without changes, make the host reject the candidate ([dev-json-api.ts](node/dev-json-api.ts#L301-L313)).

### 3. Run it

Run the host in your language from PowerShell or Command Prompt, not Git Bash ([When a step fails](#when-a-step-fails)).

TypeScript:

```powershell
cd node
npm ci
node dev-json-api.ts
```

C#:

```powershell
cd dotnet
dotnet run
```

Rust:

```powershell
cd rust
cargo run --locked
```

The TypeScript host printed this on the PC used for this guide. The C# and Rust hosts print the same lines.

```text
L400-04 The Dev JSON API on windows x64
control: MXC offers processcontainer on this host
control: MXC ran a 1.0.0 request through the JSON API: exit 0, hello

Part 1. The declared contract
1. Add the development field test, and declare 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `test`: unknown field `test`
2. Declare 1.1.0-alpha instead: exit 0
   hello

Part 2. Service enumeration
3. List the services without a grant (control): exit 5
   [SC] OpenSCManager FAILED 5:
   Access is denied.
4. Grant enumeration in 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `processContainer.services`: unknown field `services`
5. Grant it in 1.1.0-alpha: MXC error backend_unavailable
   Windows ProcessContainer requires PSEC 1.3 service enumeration support for processContainer.services

Part 3. Experimental backends
6. Ask for hyperlight in 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `containment`: unknown variant `hyperlight`
7. Ask for it in 1.1.0-alpha, without the opt-in: MXC error backend_unavailable
   the 'hyperlight' backend is experimental; enable experimental features to use it
8. Put "experimental": true in the JSON: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `experimental`: unknown field `experimental`
9. Prepare the request without the opt-in: MXC error backend_unavailable
   the 'hyperlight' backend is experimental; enable experimental features to use it
10. Prepare hyperlight, microvm and windows_sandbox requests with the opt-in: 3 of 3 accepted
   hyperlight: unchanged, 0 changes
   microvm: unchanged, 0 changes
   windows_sandbox: unchanged, 0 changes

Part 4. Preparing a stricter request
11. Run the agent's request (control): exit 0
   # Lab project
   read: yes
   write: yes
   lab-key-4417
   secret: yes
12. Load the stored observations, and merge a second copy of batch 2: 2 batches, 3 details
   batch 1, blocked: filesystem: <project> must be at most read-only (the request asked for read-write)
   batch 1, blocked: filesystem: <project>\secrets must be denied (the request asked for read-write)
   batch 2, blocked: network: remove the capability internetClient
13. Prepare a stricter request from them: 4 changes
   add /filesystem/deniedPaths: (absent) -> [<project>\secrets]
   add /filesystem/readonlyPaths: (absent) -> [<project>]
   replace /filesystem/readwritePaths: [<project>] -> []
   replace /network/egress/default: "allow" -> "deny"
14. Review the changes, and run the candidate: exit 0
   review: all 4 changes narrow the request; accepted
   # Lab project
   read: yes
   write: no
   secret: no
   Access is denied.
   Access is denied.
15. Prepare from observations that would widen access: MXC error policy_validation
   policy preparation cannot safely enforce the requested policy
   policyFeedbackError: unsafeReplay: the observations contain an unsupported or non-actionable policy result
   host: stop, and do not retry with these observations
16. Prepare from observations about a folder that the request does not grant: 0 changes
   the candidate is the request unchanged
   host: nothing to narrow, so stop: running it again would be refused again

ok 1 - the declared contract decides which fields exist (step 1: unknown field `test`; step 2: exit 0; control: the 1.0.0 request without the field ran)
ok 2 - service enumeration needs the development contract and the host's support (step 4: unknown field `services`; step 5: this Windows lacks PSEC 1.3; control step 3: exit 5, "[SC] OpenSCManager FAILED 5:")
ok 3 - experimental backends need an opt-in that the JSON cannot give (steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged)
ok 4 - preparation only narrows the request, and the host decides (step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret)
4 checks: 4 passed, 0 failed, 0 not run
```

### 4. Read the output

**Part 1. The declared contract.**

- **Step 1.** The `1.0.0` contract has no field `test`, so MXC refuses the request before it creates anything. A request "is a closed JSON object: unknown fields and unsupported fields for the selected phase are rejected" ([1.0.0 policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L13)).
- **Step 2.** The same request declares `1.1.0-alpha`, which has `test`, and MXC runs it.
- **The control.** The `1.0.0` request without `test` runs, so step 1 failed because of the field alone.

The version is not a label. "The version is an exact string, not a range or product version" ([containment-policy README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L13)), and MXC parses each version into the closed types of its own contract ([02 Contracts and schemas](../../docs/en/architecture/02-contracts-and-schemas.md#from-json-to-executionrequest)).

**Part 2. Service enumeration.**

- **Step 3, the control.** Without a grant, the workload cannot even open the service manager: `sc.exe` exits with 5, "Access is denied."
- **Step 4.** `processContainer.services` does not exist in `1.0.0`. "Published contracts and typed V1 inputs neither expose the setting nor gain an implicit grant; V1.Dev JSON APIs accept it in development-contract requests" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L110-L112)).
- **Step 5.** In `1.1.0-alpha`, the request is valid, but this Windows cannot enforce it. "Any present `services` section requires native Windows ProcessContainer and PSEC 1.3; unsupported hosts and other backends reject it before creation" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L108-L109)). PSEC is the description of the sandbox that MXC hands to Windows ([04 ProcessContainer](../../docs/en/architecture/04-processcontainer.md#the-psec-contract)), and MXC "sends it to Windows as the PSEC 1.3 `services` field" ([design 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L10-L12)).

The PC used for this guide, Windows 11 26H2 build 26300.10191, does not have PSEC 1.3, and the design still asks "Which Windows build and CI host will provide PSEC 1.3 for functional tests?" ([design 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L320-L323)). On a Windows that has it, step 5 lists the services that the sandbox may see, and the hosts and the verify script accept that outcome too ([When a step fails](#when-a-step-fails)).

Only `"enumerateVisible": true` grants anything, and it "grants enumeration of visible services, not creation, configuration, or control" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L106)). The PSEC 1.3 requirement applies to any section that is present: in a test on this PC, `"enumerateVisible": false` was refused with the same `backend_unavailable`, as the design says: "explicit `services`, including an empty object, is then rejected" ([design 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L105-L108)). Leave the section out unless you need the grant.

**Part 3. Experimental backends.**

- **Step 6.** `1.0.0` has no `hyperlight`: "VM, MicroVM, Hyperlight, and Windows Sandbox are **not** selections in this contract" ([1.0.0 policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L129-L131)).
- **Step 7.** `1.1.0-alpha` has it, but the call has no opt-in. Without it, "native refuses the request with `backend_unavailable` on every one-shot and state-aware entry point" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L577)).
- **Step 8.** The opt-in is not a field of any contract, so `"experimental": true` is an unknown field, and MXC refuses the request before it looks at the backend. The native entry points "take non-configuration controls, including experimental authorization, as typed FFI arguments rather than JSON fields" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L545-L549)).
- **Step 9.** Preparation applies the same rule as creation: "As with creation, experimental backends require `experimental: true`; without it, preparation throws `MxcError` (`backend_unavailable`)" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L106-L107)).
- **Step 10.** With the opt-in, MXC accepts all three requests and returns each one unchanged: "With empty observations it returns the request unchanged with no changes" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L104-L105)). Native preparation parses the request, checks the opt-in, and returns the JSON as it came when there are no observations ([policy_preparation.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/policy_preparation.rs#L36-L50)).

Step 10 shows that the opt-in gets past MXC's check, not that the backends run here: preparation "creates no container" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L87-L90)), and no VM started. Running an experimental backend starts a VM; L400-07 and L400-08 do that, and [09 Experimental backends](../../docs/en/architecture/09-experimental-backends.md) describes them.

One page of MXC's documentation says otherwise. "the published v1 SDKs do not authorize experimental backends. Their create-and-run and container lifecycle operations always pass the native entry points' `experimental` argument as off" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)). That holds for the typed V1 API. The V1.Dev API passes the caller's opt-in: `runJson` hands `options.experimental === true` to the native call ([index.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/dev/index.ts#L190-L194)), as its reference says. This lab passed the opt-in to preparation only.

**Part 4. Preparing a stricter request.**

- **Step 11, the control.** The agent's request reads `README.md`, writes `out.txt` and prints the key.
- **Step 12.** The host stores the two batches, loads them back, and merges a second copy of batch 2, as when the same refusal comes again ([dev-json-api.ts](node/dev-json-api.ts#L287-L294)). `mergePolicyFailures` "deduplicates identical complete native batches, and returns an owned report in first-seen order" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L303-L305)), so two batches remain. The host keeps the observations itself: "The SDK keeps no observations between calls" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L115-L116)).
- **Step 13.** Preparation turns the observations into four changes. Each `path` is "an RFC 6901 JSON Pointer, not a filesystem path", and for `add`, "`before: null` is an absent-value placeholder" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L143-L147)), which the host prints as `(absent)`. The project becomes read-only, `secrets` is denied, and the capability `internetClient` becomes `"egress": { "default": "deny" }`.
- **Step 14.** Every change narrows the request, so the review accepts the candidate. The host removes `out.txt`, which step 11 wrote, and runs the candidate. The workload still reads `README.md`, but it cannot write `out.txt` or read the key. Windows prints "Access is denied." for each, on stderr, which the host prints after stdout. This is the candidate:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c \"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\\api-key.txt && echo secret: yes || echo secret: no)\"",
    "cwd": "<project>",
    "timeout": 60000
  },
  "filesystem": {
    "deniedPaths": ["<project>\\secrets"],
    "readonlyPaths": ["<project>"],
    "readwritePaths": []
  },
  "network": { "egress": { "default": "deny" } }
}
```

It keeps the version, the command and the working directory of the original. "The application inspects and accepts the candidate before passing `prepared.requestJson` to `runJson` or `spawnJson`", and "Windows reevaluates the current creator's policy during strict creation" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L93-L102)).

- **Step 15.** These observations say that the project must be read-write where the request asked for read-only: following them would widen access. MXC refuses with `policy_validation` and a `policyFeedbackError` of `unsafeReplay`. Native code acts on a filesystem observation only when it is blocked, actionable and complete, and its required value is lower than its requested value ([secenv_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv_policy.rs#L80-L134)). Otherwise "the observations contain an unsupported or non-actionable policy result" ([policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L43-L60)), and preparation reports it as `unsafeReplay` ([policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L95-L115)). The host stops, as the reference asks: "Stop automatic retries on its presence, including unknown codes; do not match diagnostic text" ([Rust dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L213-L216)).
- **Step 16.** These observations are about `workspace\elsewhere`, a folder that the request does not grant. MXC takes the requested access from the request itself, not from the observations ([policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L117-L132)), finds nothing to narrow, and returns the request unchanged ([policy_projection.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_projection.rs#L25-L59)). Running it again would be refused again, so the host stops: "Repeated observations or an unchanged candidate are not progress" ([Rust dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L218-L220)).

### 5. How the host checks

**Controls first.** Before any step, each host checks that the checks can show something ([dev-json-api.ts](node/dev-json-api.ts#L212-L233); [Program.cs](dotnet/Program.cs#L178-L203), [main.rs](rust/src/main.rs#L347-L372)):

- The host runs on Windows.
- MXC offers `processcontainer`, as in [step 7 of L300-05](../L300-05-policy-tests/README.md#7-when-the-checks-cannot-run).
- MXC runs a plain `1.0.0` request through the JSON API, `cmd.exe /d /c echo hello`. If MXC refuses it, the host prints `control: MXC did not run the workload:` with MXC's error.

If one of them fails, the host reports every check as `not run`, with the reason, and exits with 2.

**The checks** ([dev-json-api.ts](node/dev-json-api.ts#L329-L390); [Program.cs](dotnet/Program.cs#L299-L362), [main.rs](rust/src/main.rs#L532-L613)). Each check rests on the codes and messages that MXC returned and on what the workload printed:

| Check | What the host looks at | Its control |
|---|---|---|
| 1. The declared contract decides which fields exist | Step 1 got `malformed_request` for the field `test`, and step 2 ran and printed `hello` | The `1.0.0` request without the field ran |
| 2. Service enumeration needs the development contract and the host's support | Step 4 got `malformed_request` for the field `services`; step 5 got `backend_unavailable` for PSEC 1.3, or ran and printed a `SERVICE_NAME:` line | Step 3 did not list the services without a grant |
| 3. Experimental backends need an opt-in that the JSON cannot give | Steps 7 and 9 got `backend_unavailable`; step 6 got `malformed_request` for the variant `hyperlight`, and step 8 for the field `experimental`; step 10 returned all three requests unchanged | — |
| 4. Preparation only narrows the request, and the host decides | Step 13 made exactly the four expected changes; step 14 ran, read `README.md`, wrote nothing and did not print the key; step 15 got `policy_validation` with `unsafeReplay`; step 16 returned the request unchanged | Step 11 read, wrote and printed the key |

**Why the controls.** If the sandbox could list services without a grant, step 5's refusal would not show what the grant controls. If the agent's request could not read the key in the first place, step 14 would show nothing about the candidate. So when step 3 lists something, check 2 is `not run`, and when step 11 does not read, write and print the key, check 4 is `not run`. In tests with broken controls, the checks were reported as not run, not as passed.

**Exit codes.** 0 when all four checks pass, 1 when one failed, and 2 when none failed but one did not run. It is 2 too on a wrong argument.

### 6. What preparation is, and what it is not

- **It proposes; it does not approve.** Preparation "creates no container and leaves the original request string and observations unchanged" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L87-L90)). The host reviews the candidate, and Windows checks its policy again when the candidate runs.
- **It only narrows.** Observations that would widen access are refused with `unsafeReplay` (step 15), and observations that match nothing in the request change nothing (step 16).
- **Observations are untrusted.** "Observations are untrusted data, not policy approval. Unknown native codes remain inspectable and do not authorize guessed changes" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L99-L100)). The names of the codes "do not establish that preparation is safe" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L218)).
- **It works on Windows ProcessContainer only.** "native Windows ProcessContainer is currently the only backend that reports and applies them. Non-empty observations for any other backend throw `MxcError` (`unsupported_containment`)" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L108-L111)).
- **Stopping is the host's job.** Keep the observations and a budget of attempts in your own storage: "Persist application stopping decisions separately; observation storage is not a retry budget or policy approval" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L323-L324)). MXC's Rust example "uses an application-owned eight-creation-call budget" ([Rust dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L222-L224)). Stop on any `policyFeedbackError`, and on a candidate without changes.
- **Do not log the observations.** They carry paths from the host. The SDK keeps them out of its messages: it "does not render them into `message`, `toString()`, `stack`, or warning strings" ([Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L256-L258)). The hosts of this lab print only `policyFeedbackError` from the error's details.

## Expected output

| Run | Each host | The verify script |
|---|---|---|
| No option | 4 passed, exit 0. `workspace/project` holds `README.md` and `secrets/api-key.txt`, and no `out.txt` | Checks the output line by line, and the project |
| A wrong argument | The usage on stderr, exit 2 | Checks both |

## Checkpoints

- Allowed: a field of the development contract in a `1.1.0-alpha` request; an experimental backend in a `1.1.0-alpha` request with the opt-in passed as an argument, here to preparation only; a stricter candidate, after the host's review.
- Denied: a development field or an experimental backend in `1.0.0`; service enumeration on a Windows without PSEC 1.3; an experimental backend without the opt-in, or with the opt-in written into the JSON; observations that would widen access.
- Each restriction has a control: the `1.0.0` request without the field runs, the workload cannot list services without a grant, and the agent's request reads, writes and prints the key before the candidate runs.
- Preparation creates nothing and changes nothing by itself: the host decides, and Windows checks again.

### Check them automatically

[`verify.mjs`](verify.mjs) builds the host in each language and runs it. Every line must be as in [step 3](#3-run-it), with two exceptions for Windows in another display language: the text of "Access is denied." is compared only when it is ASCII, and the `[SC]` line of step 3 only on a Windows in English. On a Windows with PSEC 1.3, step 5 lists services: the script then checks only that the listing has a `SERVICE_NAME:` line, and says so in a note. The run must exit with 0 and leave stderr empty. After the run, the script reads `workspace/project` itself: it must hold only `README.md` and `secrets/`, so the candidate wrote no `out.txt`, and the key file must hold what the host wrote.

It then runs each host with a wrong argument, which must print only the usage, on stderr, with exit 2. At the end, it checks that the languages printed the same lines.

On a host where the checks cannot run, because it is not Windows, MXC does not offer ProcessContainer, or MXC does not run the workload, the script checks instead that each host reports every check as not run and exits with 2, and fails a check named after the cause.

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust host that is already built, instead of building it with `cargo` |
| `--expect-not-run` | Checks instead that each host reports every check as not run, with exit code 2, and that no step ran, as on a host where MXC cannot run the workload. The CI canaries use it |
| `--save <folder>` | Also writes what each host printed and left in its workspace, and the host it ran on, to `<folder>/<language>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the hosts |

The output on the PC used for this guide, with the Rust host built on GitHub's `windows-latest` runner and run with `--rust-exe`:

```text
L400-04 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, SDKs: node (MXC 1.3.0), dotnet (MXC 1.3.0), rust (MXC 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the 16 steps run, and all 4 checks pass — exit 0 after 4 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the 16 steps run, and all 4 checks pass — exit 0 after 3 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — l400-04-dev-json-api.exe
PASS  Rust: the 16 steps run, and all 4 checks pass — exit 0 after 1 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output — TypeScript, C#, Rust

10 passed, 0 failed, 0 skipped
```

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| `control: this lab runs on Windows`, and every check `not run`; exit 2 | Service enumeration and preparation from observations exist only on Windows ProcessContainer ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L108-L109), [Node dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L108-L111)) | Run the lab on Windows 11 |
| `control: MXC does not offer processcontainer on this host:`, followed by what the SDK offers or its reason, and every check `not run`; exit 2 | MXC cannot run ProcessContainer on this Windows, as in [L400-03](../L400-03-credential-proxy/README.md#when-a-step-fails) | Run the lab on Windows 11 at the builds in [05 Setting up MXC](../../docs/en/05-setup.md#windows) |
| `control: MXC did not run the workload:`, followed by `MXC error` and MXC's message; every check `not run (MXC did not run the workload)`; exit 2 | MXC refused the plain `1.0.0` request, or could not start the sandbox. A test with a host that added `test` to that request printed `` control: MXC did not run the workload: MXC error malformed_request: Configuration parse error: Invalid one-shot request: Invalid configuration at `test`: unknown field `test` ``. The lab's own request has no such field | Read MXC's message: it says what to change |
| Step 5 prints `exit 0` and a list of services, check 2 ends with `step 5: the services were listed`, and the verify script adds the note "listed the services: this Windows has PSEC 1.3, which this guide has not seen. Compare the listing with the README" | This Windows has PSEC 1.3 | Nothing is wrong. The listing should show the services that the sandbox may see, in `SERVICE_NAME:` lines. The grant lets the workload list them, not create, configure or control them ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L104)) |
| Steps 3 and 14 print another message than "Access is denied.", or unreadable characters | Windows prints its messages in its display language, and `cmd.exe` and `sc.exe` write them in the console's code page | Nothing is wrong. The verify script compares that text only where it is ASCII, and the `[SC]` line only in English, and says so in a note |
| In Git Bash on Windows, the TypeScript host prints `whoami: extra operand ‘/user’` and `Try 'whoami --help' for more information.` on stderr | As in [L300-05](../L300-05-policy-tests/README.md#when-a-step-fails): the TypeScript MXC SDK runs `whoami /user /fo csv /nh` when it loads, and Git Bash finds GNU `whoami` first on `PATH` | Run the lab from PowerShell or Command Prompt |

In this guide, the messages of the first two rows were printed by all three hosts on GitHub's runners. On `ubuntu-24.04`, each host printed `control: this lab runs on Windows`. On `windows-latest`, the TypeScript host printed `it offers hyperlight, wslc`, the C# host `it offers wslc`, and the Rust host `No supported Windows containment backend is available; ProcessContainer requires PSEC`. The message for a request that MXC refuses was printed by a changed TypeScript host, as described in the [verification record](#verification-record). This guide has not seen the rows for PSEC 1.3 and other display languages on a real host: they come from the hosts' code and the verify script, which were tested with changed records. The row for Git Bash comes from the page that it links to.

## Clean up

Each host creates a `workspace` folder in its own folder. The lab starts no VM and leaves no container or other process behind. To remove those folders, the installed packages and the build output, run this in the lab's folder:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

## What you learned

- The typed V1 APIs write `1.0.0`. The V1.Dev JSON API takes complete request JSON in the contract that you declare, and MXC checks it against exactly that contract.
- A field of the development contract `1.1.0-alpha` is refused in `1.0.0`. The development contract may change before publication.
- Service enumeration needs an explicit grant, `1.1.0-alpha` and a Windows with PSEC 1.3. Any `services` section needs PSEC 1.3, even one that grants nothing.
- An experimental backend needs `1.1.0-alpha` and an opt-in outside the JSON: `experimental` in the options of the V1.Dev API, or `--experimental` for the executor. Written into the JSON, it is an unknown field.
- Preparation turns the observations from a refused creation into a stricter candidate. It creates nothing, refuses observations that would widen access, and returns the request unchanged when there is nothing to narrow. The host stores the observations, reviews the candidate and decides when to stop, and Windows checks its policy again at creation.

## Next lab

- [L400-05](../L400-05-copilot-managed-settings/README.md): for IT administrators: Copilot managed settings and a staged rollout.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, with Windows messages in English and without PSEC 1.3. Node.js 24.24.0 and .NET SDK 10.0.405. The Rust host was built on GitHub's `windows-latest` runner with Rust 1.100.1 and run on this PC with `verify.mjs --rust-exe`, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record) |
| CI | The lab's workflow, run 51662384070: `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1018-aws, x64, Node.js 24.22.3) and `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100, Node.js 24.24.0), both with Rust 1.100.1. On both, the verify script ran with `--expect-not-run`: the checks cannot run on Linux, and MXC does not offer ProcessContainer on that Windows |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0 and `mxc-sdk` 1.3.0 |
| Verify script | This PC: 10 passed, in 19 seconds, with the CPU at 0 to 33% just before the run and 12 to 18% just after it. The runs of the three hosts took 4, 3 and 1 seconds. An earlier run, while other programs kept the CPU at 43 to 86%, took 4, 4 and 2 seconds. CI: 9 passed with `--expect-not-run` on each runner |
| Changed hosts | On this PC, the TypeScript host ran unchanged and with 19 changes, each of which breaks one rule or one control: steps 1, 2, 4, 6 and 7 declare the other version; step 5 has no grant; step 8 has no `experimental` field; step 9 has the opt-in, and step 10 has none; the observations lack the network batch; the review rejects the change to `egress`; the host runs the original request instead of the candidate; the widening observations of step 15 narrow instead; the observations of step 16 are about the project; control step 3 lists something without a grant; control step 11 cannot see the key; the host is not Windows; MXC does not offer ProcessContainer; and MXC refuses the plain request. Each change was checked to have the intended shape. The unchanged host passed, and each changed host failed exactly the intended checks, or reported exactly them as not run, with the intended exit code and messages. None of them started a VM: the changes about the opt-in only prepare requests |
| Changed records | The script was also checked against changed copies of real records, without running the hosts. Eight sets replayed as expected: the run on this PC, without `--expect-not-run` and with it, which fails because the checks ran; those of the two CI runners, with `--expect-not-run`, and without it, where each language fails the check named after the cause; and the record of the changed host whose plain request MXC refuses, with and without `--expect-not-run`. Then 24 changes: step 14 writes while check 4 still says ok; `out.txt` in the project after the run; a changed key file; step 13 keeps the internet while check 4 still says ok; step 15 without `policyFeedbackError` and the stop; a wrong exit code; a warning on stderr; a check that failed, or did not run; the usage with exit 0, or on stdout; a Windows in Japanese where the Rust host alone prints other characters for step 3; records from two hosts, with C# from a Windows on Arm; a PSEC 1.3 listing without a `SERVICE_NAME:` line; two that must pass: a Windows in Japanese, whose messages the script does not compare and notes, and a PSEC 1.3 listing, which the script notes; six for `--expect-not-run`: a step that ran, exit 0, a missing check line, a check that passed, again in the CRLF output of the C# host on `windows-latest`, and a wrong last line; and two for hosts where the checks cannot run: a check that claims to pass, and a reason other than the cause. Each change was checked to have the intended shape. Each failed exactly the intended checks, with the intended message, and the two that must pass did |
| Not verified | A Windows with PSEC 1.3; a creation that a policy refuses, and the observations that Windows reports with it (the hosts write observations in the documented format); running an experimental backend through the V1.Dev API with the opt-in, or with `wxc-exec --experimental` (no VM was started); Windows in a display language other than English; Windows on Arm; the `spawnJson` and PTY calls of the V1.Dev API; MXC's Rust example `policy_feedback` |
