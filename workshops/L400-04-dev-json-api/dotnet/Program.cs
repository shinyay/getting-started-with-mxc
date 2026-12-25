// Lab L400-04: a host that uses the V1.Dev JSON API of MXC. It sends complete request JSON with the
// contract version that it declares, uses a field of the development contract, meets the separate
// opt-in that experimental backends need, and asks MXC to prepare a stricter request from the
// observations that Windows reports when a policy blocks a sandbox. Control steps show what happens
// without each restriction. Then the host checks what MXC accepted, refused and changed.
using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;
using Dev = Microsoft.Mxc.Sdk.V1.Dev;

var windows = OperatingSystem.IsWindows();
const string Usage = "Usage: dotnet run";

if (args.Length > 0)
{
    Console.Error.WriteLine(Usage);
    return 2;
}

// Run this program from its folder: the workspace goes there.
var workspace = Path.GetFullPath("workspace");
var project = Path.Combine(workspace, "project");
var secrets = Path.Combine(project, "secrets");
const string Secret = "lab-key-4417";

void Say(string line) => Console.WriteLine(line);

// The program prints names instead of the paths, which differ on every PC.
string Tidy(string text) => text.Replace(project, "<project>").Replace(workspace, "<workspace>");

List<string> Split(string text) => [.. text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0)];

// The requests are JSON text. Members keep the order in which the program writes them.
var jsonOptions = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
string Json(params (string Key, object Value)[] members) =>
    JsonSerializer.Serialize(members.ToDictionary(member => member.Key, member => member.Value), jsonOptions);

Outcome Failure(MxcException error)
{
    // policyFeedbackError says why MXC will not prepare a request from these observations. The rest of
    // the details repeats the observations, with their paths: do not log them.
    List<string> lines = [Summary(error.Message)];
    string? feedback = null;
    if (error.Details is { ValueKind: JsonValueKind.Object } details && details.TryGetProperty("policyFeedbackError", out var problem)
        && problem.ValueKind == JsonValueKind.Object)
    {
        feedback = Field(problem, "code");
        lines.Add($"policyFeedbackError: {feedback}: {Field(problem, "reason")}");
    }
    var code = SnakeCase(error.Code);
    return new Outcome($"MXC error {code}", lines, code, feedback);
}

async Task<Outcome> Attempt(string json, bool experimental = false)
{
    try
    {
        var result = await Dev.MxcContainer.RunJsonAsync(json, new Dev.JsonOptions { Experimental = experimental });
        var status = result.TimedOut ? "exit timed out" : $"exit {result.ExitCode}";
        return new Outcome(status, [.. Split(result.Stdout), .. Split(result.Stderr)]);
    }
    catch (MxcException error)
    {
        return Failure(error);
    }
}

async Task<(Dev.PreparedPolicyRequest? Prepared, Outcome? Refused)> Prepare(string json, Dev.PolicyFailures failures, bool experimental = false)
{
    try
    {
        return (await Dev.MxcContainer.PreparePolicyJsonAsync(json, failures, new Dev.PolicyPreparationOptions { Experimental = experimental }), null);
    }
    catch (MxcException error)
    {
        return (null, Failure(error));
    }
}

// The agent's request: the project read-write, and the internet allowed.
const string Work = @"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\api-key.txt && echo secret: yes || echo secret: no)";
string[] grantedReadWrite = [project];
var originalJson = Json(
    ("version", "1.0.0"),
    ("containment", "processcontainer"),
    ("process", new { commandLine = $"cmd.exe /d /c \"{Work}\"", cwd = project, timeout = 60_000 }),
    ("filesystem", new { readwritePaths = grantedReadWrite }),
    ("network", new { egress = new { @default = "allow" } }));

// The host's review of a prepared request: it accepts only changes that narrow what the request grants.
// A real host could also ask a person; it must never run a candidate that it has not looked at.
bool Narrows(Dev.PolicyChange change)
{
    static List<string> Entries(JsonElement value) => value.ValueKind == JsonValueKind.Array
        ? [.. value.EnumerateArray().Select(item => item.ValueKind == JsonValueKind.String ? item.GetString()! : item.GetRawText())]
        : [];
    var before = Entries(change.Before);
    var after = Entries(change.After);
    return change.Path switch
    {
        "/filesystem/readwritePaths" => after.All(before.Contains),
        "/filesystem/readonlyPaths" => after.All(entry => before.Contains(entry) || grantedReadWrite.Contains(entry)),
        "/filesystem/deniedPaths" => before.All(after.Contains),
        "/network/egress/default" => change.After.ValueKind == JsonValueKind.String && change.After.GetString() == "deny",
        _ => false,
    };
}

// What Windows reports when an administrator's policy blocks the sandbox: one batch per refused
// creation, in the format of PolicyFailures. This PC has no such policy, so the program writes the
// observations that two refusals would give. MXC treats them as untrusted data in any case.
const uint ActionableFlags = Dev.PolicyFailureFlags.HasActionableDetails | Dev.PolicyFailureFlags.ResourceComplete;
Dev.PolicyFailureResult Blocked(params Dev.PolicyFailureDetail[] details) => new() { Outcome = Dev.PolicyFailureOutcomes.Blocked, Details = details };
// A folder that the policy allows with less access than the request asked for.
Dev.PolicyFailureDetail Restrict(uint reason, ulong requested, ulong required, string resource) => new()
{
    FailureClass = Dev.PolicyFailureClasses.Filesystem,
    FailureReason = reason,
    RequiredAction = Dev.PolicyFailureActions.RestrictFilesystemAccess,
    ResourceKind = Dev.PolicyFailureResourceKinds.Path,
    ValueKind = Dev.PolicyFailureValueKinds.Access,
    Flags = ActionableFlags,
    RequestedValue = requested,
    RequiredValue = required,
    Resource = resource,
};
var fileBatch = Blocked(
    Restrict(Dev.PolicyFailureReasons.AccessExceedsCeiling, Dev.PolicyFailureAccessValues.ReadWrite, Dev.PolicyFailureAccessValues.ReadOnly, project),
    Restrict(Dev.PolicyFailureReasons.DenyRequired, Dev.PolicyFailureAccessValues.ReadWrite, Dev.PolicyFailureAccessValues.None, secrets));
var networkBatch = Blocked(new Dev.PolicyFailureDetail
{
    FailureClass = Dev.PolicyFailureClasses.Network,
    FailureReason = Dev.PolicyFailureReasons.CapabilityNotAllowed,
    RequiredAction = Dev.PolicyFailureActions.RemoveCapability,
    ResourceKind = Dev.PolicyFailureResourceKinds.Capability,
    ValueKind = Dev.PolicyFailureValueKinds.None,
    Flags = ActionableFlags,
    RequestedValue = 0,
    RequiredValue = 0,
    Resource = "internetClient",
});
// Observations that would widen access: from read-only to read-write. MXC must refuse them.
var wideningBatch = Blocked(Restrict(Dev.PolicyFailureReasons.AccessExceedsCeiling, Dev.PolicyFailureAccessValues.ReadOnly, Dev.PolicyFailureAccessValues.ReadWrite, project));
// Observations about a folder that the request does not grant: there is nothing to narrow.
var elsewhereBatch = Blocked(Restrict(Dev.PolicyFailureReasons.AccessExceedsCeiling, Dev.PolicyFailureAccessValues.ReadWrite, Dev.PolicyFailureAccessValues.ReadOnly, Path.Combine(workspace, "elsewhere")));
Dev.PolicyFailures Observations(params Dev.PolicyFailureResult[] results) => new() { Results = results };

var system = windows ? "windows" : OperatingSystem.IsLinux() ? "linux" : OperatingSystem.IsMacOS() ? "macos" : "other";
var architecture = System.Runtime.InteropServices.RuntimeInformation.OSArchitecture.ToString().ToLowerInvariant();
Say($"L400-04 The Dev JSON API on {system} {architecture}");

var counts = new Dictionary<string, int> { ["ok"] = 0, ["not ok"] = 0, ["not run"] = 0 };
void Report(int number, string status, string title, string evidence)
{
    counts[status]++;
    Say($"{status} {number} - {title} ({Tidy(evidence)})");
}
int Finish()
{
    Say($"4 checks: {counts["ok"]} passed, {counts["not ok"]} failed, {counts["not run"]} not run");
    return counts["not ok"] > 0 ? 1 : counts["not run"] > 0 ? 2 : 0;
}
string[] titles =
[
    "the declared contract decides which fields exist",
    "service enumeration needs the development contract and the host's support",
    "experimental backends need an opt-in that the JSON cannot give",
    "preparation only narrows the request, and the host decides",
];
int NotRun(string reason)
{
    for (var index = 0; index < titles.Length; index++) Report(index + 1, "not run", titles[index], reason);
    return Finish();
}

// Controls: what must hold before the checks can show anything.
if (!windows)
{
    Say("control: this lab runs on Windows");
    return NotRun("this lab runs on Windows");
}
var support = MxcPlatform.GetPlatformSupport();
if (!support.AvailableMethods.Contains(ContainmentBackend.ProcessContainer))
{
    var offered = string.Join(", ", support.AvailableMethods.Select(WireName).Order(StringComparer.Ordinal));
    var detail = support.IsSupported ? $"it offers {offered}" : string.IsNullOrEmpty(support.Reason) ? "no reason given" : support.Reason;
    Say($"control: MXC does not offer processcontainer on this host: {detail}");
    return NotRun("MXC does not offer processcontainer on this host");
}
Say("control: MXC offers processcontainer on this host");

string Request(string version, string command, params (string Key, object Value)[] extra) =>
    Json([("version", version), ("containment", "processcontainer"), ("process", new { commandLine = command, timeout = 60_000 }), .. extra]);
const string Hello = "cmd.exe /d /c echo hello";
var baseline = await Attempt(Request("1.0.0", Hello));
if (baseline.Code is not null)
{
    Say($"control: MXC did not run the workload: {baseline.Status}: {baseline.Lines[0]}");
    return NotRun("MXC did not run the workload");
}
Say($"control: MXC ran a 1.0.0 request through the JSON API: {baseline.Status}, {(baseline.Lines.Count > 0 ? string.Join(" ", baseline.Lines) : "no output")}");

if (Directory.Exists(workspace)) Directory.Delete(workspace, true);
Directory.CreateDirectory(secrets);
File.WriteAllText(Path.Combine(project, "README.md"), "# Lab project\r\n");
File.WriteAllText(Path.Combine(secrets, "api-key.txt"), $"{Secret}\r\n");

var steps = new Dictionary<int, Outcome>();
void Step(int number, string title, Outcome outcome)
{
    steps[number] = outcome;
    Say($"{number}. {Tidy(title)}: {outcome.Status}");
    foreach (var line in outcome.Lines.Count > 0 ? outcome.Lines : ["(no output)"]) Say($"   {Tidy(line)}");
}
Outcome Changes(Dev.PreparedPolicyRequest prepared) => new($"{prepared.Changes.Length} changes", [.. prepared.Changes.Select(DescribeChange)]);

Say("\nPart 1. The declared contract");
Step(1, "Add the development field test, and declare 1.0.0", await Attempt(Request("1.0.0", Hello, ("test", new { message = "lab" }))));
Step(2, "Declare 1.1.0-alpha instead", await Attempt(Request("1.1.0-alpha", Hello, ("test", new { message = "lab" }))));

Say("\nPart 2. Service enumeration");
const string Query = "sc.exe query";
var enumerate = ("processContainer", (object)new { services = new { enumerateVisible = true } });
Step(3, "List the services without a grant (control)", await Attempt(Request("1.0.0", Query)));
Step(4, "Grant enumeration in 1.0.0", await Attempt(Request("1.0.0", Query, enumerate)));
Step(5, "Grant it in 1.1.0-alpha", await Attempt(Request("1.1.0-alpha", Query, enumerate)));

Say("\nPart 3. Experimental backends");
string Guest(string version, params (string Key, object Value)[] extra) =>
    Json([("version", version), ("containment", "hyperlight"), ("process", new { commandLine = "print(\"hello\")" }), ("hyperlight", new { runtime = "python" }), .. extra]);
var empty = Observations();
Step(6, "Ask for hyperlight in 1.0.0", await Attempt(Guest("1.0.0")));
Step(7, "Ask for it in 1.1.0-alpha, without the opt-in", await Attempt(Guest("1.1.0-alpha")));
Step(8, "Put \"experimental\": true in the JSON", await Attempt(Guest("1.1.0-alpha", ("experimental", true))));
var refused = await Prepare(Guest("1.1.0-alpha"), empty);
Step(9, "Prepare the request without the opt-in", refused.Prepared is { } accepted ? new Outcome($"{accepted.Changes.Length} changes", []) : refused.Refused!);
// With the opt-in, preparation passes the same check as creation, and returns the request unchanged
// when there are no observations. It starts no VM.
(string Name, string Json)[] backends =
[
    ("hyperlight", Guest("1.1.0-alpha")),
    ("microvm", Json(("version", "1.1.0-alpha"), ("containment", "microvm"), ("process", new { commandLine = "uname -a" }), ("microvm", new { image = "mcr.microsoft.com/azurelinux/base/core:3.0" }))),
    ("windows_sandbox", Json(("version", "1.1.0-alpha"), ("containment", "windows_sandbox"), ("process", new { commandLine = "cmd.exe /d /c echo hello" }))),
];
List<string> optedIn = [];
foreach (var (name, json) in backends)
{
    var result = await Prepare(json, empty, true);
    optedIn.Add(result.Prepared is { } done
        ? $"{name}: {(done.RequestJson == json ? "unchanged" : "changed")}, {done.Changes.Length} changes"
        : $"{name}: {result.Refused!.Status}: {string.Join(" ", result.Refused.Lines)}");
}
Step(10, "Prepare hyperlight, microvm and windows_sandbox requests with the opt-in",
    new Outcome($"{optedIn.Count(line => line.EndsWith(": unchanged, 0 changes", StringComparison.Ordinal))} of 3 accepted", optedIn));

Say("\nPart 4. Preparing a stricter request");
Step(11, "Run the agent's request (control)", await Attempt(originalJson));

// The host keeps the observations of each refusal, and merges them with what it kept before.
var stored = Observations(fileBatch, networkBatch).ToJson();
var failures = Dev.PolicyFailures.FromJson(stored).MergedWith(Observations(networkBatch));
Step(12, "Load the stored observations, and merge a second copy of batch 2",
    new Outcome($"{failures.Results.Length} batches, {failures.Results.Sum(result => result.Details.Length)} details", DescribeObservations(failures)));

var candidate = await Prepare(originalJson, failures);
Step(13, "Prepare a stricter request from them", candidate.Prepared is { } proposal ? Changes(proposal) : candidate.Refused!);

var ran = new Outcome("not run", ["there is no candidate to run"]);
if (candidate.Prepared is { } review)
{
    var rejected = review.Changes.Where(change => !Narrows(change)).ToList();
    if (rejected.Count > 0 || review.Changes.Length == 0)
    {
        ran = new Outcome("not run", [$"review: rejected {(rejected.Count > 0 ? string.Join(", ", rejected.Select(change => change.Path)) : "a candidate without changes")}"]);
    }
    else
    {
        // The control in step 11 wrote out.txt. The host removes it, so that a write by the candidate would show.
        File.Delete(Path.Combine(project, "out.txt"));
        var result = await Attempt(review.RequestJson);
        ran = result with { Lines = [$"review: all {review.Changes.Length} changes narrow the request; accepted", .. result.Lines] };
    }
}
Step(14, "Review the changes, and run the candidate", ran);

var widening = await Prepare(originalJson, Observations(wideningBatch));
Step(15, "Prepare from observations that would widen access", widening.Prepared is { } widened ? Changes(widened)
    : widening.Refused! with { Lines = [.. widening.Refused.Lines, .. (widening.Refused.Feedback is not null ? ["host: stop, and do not retry with these observations"] : Array.Empty<string>())] });

var elsewhere = await Prepare(originalJson, Observations(elsewhereBatch));
Step(16, "Prepare from observations about a folder that the request does not grant", elsewhere.Prepared is { } other
    ? new Outcome($"{other.Changes.Length} changes",
        [$"the candidate is {(other.RequestJson == originalJson ? "the request unchanged" : "a changed request")}",
            .. (other.Changes.Length == 0 ? ["host: nothing to narrow, so stop: running it again would be refused again"] : other.Changes.Select(DescribeChange))])
    : elsewhere.Refused!);

// The checks.
Say("");
Outcome At(int number) => steps[number];
bool Has(int number, string text) => At(number).Lines.Any(line => line.Contains(text, StringComparison.Ordinal));
string First(int number) => $"{At(number).Status}, {(At(number).Lines.Count > 0 ? $"\"{Tidy(At(number).Lines[0])}\"" : "no output")}";
string Problems(params string[] problems) => string.Join("; ", problems.Where(problem => problem.Length > 0));

{
    var problems = Problems(
        At(1).Code != "malformed_request" || !Has(1, "unknown field `test`") ? $"step 1: {First(1)}" : "",
        At(2).Status != "exit 0" || string.Join(" ", At(2).Lines) != "hello" ? $"step 2: {First(2)}" : "");
    Report(1, problems.Length > 0 ? "not ok" : "ok", titles[0], problems.Length > 0 ? problems
        : "step 1: unknown field `test`; step 2: exit 0; control: the 1.0.0 request without the field ran");
}

if (At(3).Status == "exit 0") Report(2, "not run", titles[1], $"control step 3 listed the services without a grant: {First(3)}");
else
{
    var refusedHere = At(5).Code == "backend_unavailable" && Has(5, "PSEC 1.3");
    // On a Windows with PSEC 1.3, step 5 runs. This guide could not check that on such a Windows.
    var listed = At(5).Status == "exit 0" && Has(5, "SERVICE_NAME:");
    var problems = Problems(
        At(4).Code != "malformed_request" || !Has(4, "unknown field `services`") ? $"step 4: {First(4)}" : "",
        !refusedHere && !listed ? $"step 5: {First(5)}" : "");
    Report(2, problems.Length > 0 ? "not ok" : "ok", titles[1], problems.Length > 0 ? problems
        : $"step 4: unknown field `services`; step 5: {(refusedHere ? "this Windows lacks PSEC 1.3" : "the services were listed")}; control step 3: {First(3)}");
}

{
    var problems = Problems(
        At(6).Code != "malformed_request" || !Has(6, "unknown variant `hyperlight`") ? $"step 6: {First(6)}" : "",
        At(7).Code != "backend_unavailable" || !Has(7, "experimental") ? $"step 7: {First(7)}" : "",
        At(8).Code != "malformed_request" || !Has(8, "unknown field `experimental`") ? $"step 8: {First(8)}" : "",
        At(9).Code != "backend_unavailable" ? $"step 9: {First(9)}" : "",
        At(10).Status != "3 of 3 accepted" ? $"step 10: {string.Join("; ", At(10).Lines)}" : "");
    Report(3, problems.Length > 0 ? "not ok" : "ok", titles[2], problems.Length > 0 ? problems
        : "steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged");
}

var control = At(11);
if (control.Status != "exit 0" || !new[] { "read: yes", "write: yes", "secret: yes" }.All(control.Lines.Contains) || !Has(11, Secret))
{
    Report(4, "not run", titles[3], $"control step 11 did not read, write and see the secret: {First(11)}");
}
else
{
    string[] expected =
    [
        $"add /filesystem/deniedPaths: (absent) -> [{secrets}]",
        $"add /filesystem/readonlyPaths: (absent) -> [{project}]",
        $"replace /filesystem/readwritePaths: [{project}] -> []",
        "replace /network/egress/default: \"allow\" -> \"deny\"",
    ];
    var changes = At(13).Lines;
    var problems = Problems(
        changes.Count != expected.Length || !expected.All(changes.Contains) ? $"step 13: {At(13).Status}" : "",
        At(14).Status != "exit 0" || !new[] { "read: yes", "write: no", "secret: no" }.All(At(14).Lines.Contains) || Has(14, Secret)
            ? $"step 14: {At(14).Status}, {string.Join(", ", At(14).Lines.Where(line => Regex.IsMatch(line, "^(review|read|write|secret):")))}" : "",
        At(15).Code != "policy_validation" || At(15).Feedback != "unsafeReplay" ? $"step 15: {First(15)}" : "",
        At(16).Status != "0 changes" || !Has(16, "the request unchanged") ? $"step 16: {First(16)}" : "");
    Report(4, problems.Length > 0 ? "not ok" : "ok", titles[3], problems.Length > 0 ? problems
        : "step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret");
}
return Finish();

// MXC's messages say where in the JSON a problem is, and list the fields that the contract allows. The
// program keeps what is wrong, without the position, which depends on how each language writes JSON.
static string Summary(string message)
{
    var end = message.IndexOf(". ", StringComparison.Ordinal);
    var first = end < 0 ? message : message[..(end + 1)];
    return Regex.Replace(Regex.Replace(first, @" at line \d+ column \d+", ""), ", expected one of .*$", "");
}

static string? Field(JsonElement element, string name) =>
    element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

// A change as MXC reports it: a JSON Pointer into the request, and the value before and after.
static string Show(JsonElement value) => value.ValueKind switch
{
    JsonValueKind.Null or JsonValueKind.Undefined => "(absent)",
    JsonValueKind.Array => $"[{string.Join(", ", value.EnumerateArray().Select(item => item.ValueKind == JsonValueKind.String ? item.GetString() : item.GetRawText()))}]",
    JsonValueKind.String => $"\"{value.GetString()}\"",
    _ => value.GetRawText(),
};
static string DescribeChange(Dev.PolicyChange change) =>
    $"{change.Operation.ToString().ToLowerInvariant()} {change.Path}: {Show(change.Before)} -> {Show(change.After)}";

// An observation in words, with the names that the SDK gives to the numbers.
static string Access(ulong value) => value switch
{
    Dev.PolicyFailureAccessValues.None => "denied",
    Dev.PolicyFailureAccessValues.ReadOnly => "read-only",
    Dev.PolicyFailureAccessValues.ReadWrite => "read-write",
    _ => value.ToString(CultureInfo.InvariantCulture),
};
static List<string> DescribeObservations(Dev.PolicyFailures failures) =>
[
    .. failures.Results.SelectMany((result, index) => result.Details.Select(detail =>
    {
        var where = detail.FailureClass switch
        {
            Dev.PolicyFailureClasses.Network => "network",
            Dev.PolicyFailureClasses.Filesystem => "filesystem",
            var other => $"class {other}",
        };
        var what = detail.RequiredAction switch
        {
            Dev.PolicyFailureActions.RemoveCapability => $"remove the capability {detail.Resource}",
            Dev.PolicyFailureActions.RestrictFilesystemAccess =>
                $"{detail.Resource} must be {(detail.RequiredValue == Dev.PolicyFailureAccessValues.None ? "denied" : $"at most {Access(detail.RequiredValue)}")} (the request asked for {Access(detail.RequestedValue)})",
            var other => $"action {other}",
        };
        return $"batch {index + 1}, {(result.Outcome == Dev.PolicyFailureOutcomes.Blocked ? "blocked" : $"outcome {result.Outcome}")}: {where}: {what}";
    })),
];

static string WireName(ContainmentBackend backend) => backend switch
{
    ContainmentBackend.WindowsSandbox => "windows_sandbox",
    ContainmentBackend.IsolationSession => "isolation_session",
    _ => backend.ToString().ToLowerInvariant(),
};

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example policy_validation.
static string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

record Outcome(string Status, List<string> Lines, string? Code = null, string? Feedback = null);
