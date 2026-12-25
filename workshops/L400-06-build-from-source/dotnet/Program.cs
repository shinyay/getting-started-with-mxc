// Runs one command in a Bubblewrap sandbox and shows which MXC native library this process loaded.
using System.Globalization;
using Microsoft.Mxc.Sdk.V1;

if (!OperatingSystem.IsLinux())
{
    Console.Error.WriteLine("This program runs on Linux: the lab patch changes the Bubblewrap backend.");
    return 2;
}

try
{
    var result = await MxcContainer.RunAsync(new ContainerRequest("sh -c 'echo marker=${MXC_BUILT_FROM_SOURCE:-unset}'")
    {
        Containment = new Containment.Process(),
        TimeoutMs = 30_000,
    });
    Console.WriteLine($"native library: {LoadedLibrary()}");
    Console.WriteLine($"sandbox output: {result.Stdout.Trim()}");
    Console.WriteLine($"exit: {(result.TimedOut ? "timed out" : result.ExitCode.ToString(CultureInfo.InvariantCulture))}");
    return result.ExitCode == 0 ? 0 : 1;
}
catch (MxcException error)
{
    Console.Error.WriteLine($"MXC error [{error.Code}]: {error.Message}");
    return 1;
}

// /proc/self/maps lists every file that this process has mapped, including the native MXC library.
static string LoadedLibrary()
{
    var entry = File.ReadLines("/proc/self/maps").FirstOrDefault(line => line.EndsWith("/libmxc_ffi.so", StringComparison.Ordinal));
    if (entry is null) return "(none)";
    var file = entry[entry.IndexOf('/')..];
    return $"{file} ({new FileInfo(file).Length.ToString("N0", CultureInfo.InvariantCulture)} bytes)";
}
