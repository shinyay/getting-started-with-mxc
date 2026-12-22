using Microsoft.Mxc.Sdk.V1;

var workspace = Path.GetFullPath("workspace");
var inputDirectory = Path.Combine(workspace, "input");
var outputDirectory = Path.Combine(workspace, "output");

// The same three commands for Windows (cmd.exe) and Linux (sh), run in the input folder.
var (readAndWrite, writeInput, readOutside) = OperatingSystem.IsWindows()
    ? (@"cmd.exe /d /c type input.txt > ..\output\result.txt",
       "cmd.exe /d /c echo blocked> blocked.txt",
       @"cmd.exe /d /c type ..\secret.txt")
    : ("sh -c \"cat input.txt > ../output/result.txt\"",
       "sh -c \"echo blocked > blocked.txt\"",
       "sh -c \"cat ../secret.txt\"");

// One policy for every command: read the input folder, write the output folder.
ContainerRequest Request(string command) => new(command)
{
    Containment = new Containment.Process(),
    Filesystem = new FilesystemPolicy
    {
        ReadonlyPaths = { inputDirectory },
        ReadwritePaths = { outputDirectory },
    },
    // The request grants these two folders and nothing else. L200-02 and L200-03 cover network and UI policies.
    WorkingDirectory = inputDirectory,
    TimeoutMs = 30_000,
};

async Task Step(string title, string command)
{
    var result = await MxcContainer.RunAsync(Request(command));
    Console.WriteLine($"{title}: exit {(result.TimedOut ? "timed out" : result.ExitCode.ToString())}");
    foreach (var line in (result.Stdout + result.Stderr).Split('\n'))
    {
        if (line.Trim().Length > 0) Console.WriteLine($"   {line.Trim()}");
    }
}

try
{
    var support = MxcPlatform.GetPlatformSupport();
    if (!support.IsSupported)
    {
        throw new InvalidOperationException(support.Reason ?? "MXC does not support this host.");
    }
    Console.WriteLine("MXC is supported on this host.");

    // The host app prepares the files. Only the commands run inside MXC.
    Directory.CreateDirectory(inputDirectory);
    Directory.CreateDirectory(outputDirectory);
    File.WriteAllText(Path.Combine(inputDirectory, "input.txt"), "Hello from MXC!\n");
    File.WriteAllText(Path.Combine(workspace, "secret.txt"), "top secret\n");
    File.Delete(Path.Combine(outputDirectory, "result.txt"));
    File.Delete(Path.Combine(inputDirectory, "blocked.txt"));

    await Step("1. Read input.txt and write result.txt in the output folder", readAndWrite);
    var resultFile = Path.Combine(outputDirectory, "result.txt");
    Console.WriteLine($"   result.txt: {(File.Exists(resultFile) ? File.ReadAllText(resultFile).Trim() : "(missing)")}");

    await Step("2. Write blocked.txt in the input folder", writeInput);
    Console.WriteLine($"   blocked.txt exists: {(File.Exists(Path.Combine(inputDirectory, "blocked.txt")) ? "yes" : "no")}");

    await Step("3. Read secret.txt, which is outside the granted folders", readOutside);
    return 0;
}
catch (MxcException error)
{
    Console.Error.WriteLine($"MXC error [{error.Code}]: {error.Message}");
    if (error.Remediation is not null) Console.Error.WriteLine(error.Remediation);
    return 1;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
