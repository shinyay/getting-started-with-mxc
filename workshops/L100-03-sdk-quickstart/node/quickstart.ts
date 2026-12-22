import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getPlatformSupport, MxcError, run, type ContainerRequest } from '@microsoft/mxc-sdk/v1';

const workspace = resolve('workspace');
const inputDirectory = join(workspace, 'input');
const outputDirectory = join(workspace, 'output');

// The same three commands for Windows (cmd.exe) and Linux (sh), run in the input folder.
const commands = process.platform === 'win32'
  ? {
      readAndWrite: String.raw`cmd.exe /d /c type input.txt > ..\output\result.txt`,
      writeInput: 'cmd.exe /d /c echo blocked> blocked.txt',
      readOutside: String.raw`cmd.exe /d /c type ..\secret.txt`,
    }
  : {
      readAndWrite: 'sh -c "cat input.txt > ../output/result.txt"',
      writeInput: 'sh -c "echo blocked > blocked.txt"',
      readOutside: 'sh -c "cat ../secret.txt"',
    };

// One policy for every command: read the input folder, write the output folder.
function request(command: string): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: {
      readonlyPaths: [inputDirectory],
      readwritePaths: [outputDirectory],
    },
    // The request grants these two folders and nothing else. L200-02 and L200-03 cover network and UI policies.
    workingDirectory: inputDirectory,
    timeoutMs: 30_000,
  };
}

async function step(title: string, command: string): Promise<void> {
  const result = await run(request(command));
  console.log(`${title}: exit ${result.timedOut ? 'timed out' : result.exitCode}`);
  for (const line of `${result.stdout}${result.stderr}`.split(/\r?\n/)) {
    if (line.trim()) console.log(`   ${line.trim()}`);
  }
}

try {
  const support = getPlatformSupport();
  if (!support.isSupported) {
    throw new Error(support.reason ?? 'MXC does not support this host.');
  }
  console.log('MXC is supported on this host.');

  // The host app prepares the files. Only the commands run inside MXC.
  mkdirSync(inputDirectory, { recursive: true });
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(join(inputDirectory, 'input.txt'), 'Hello from MXC!\n');
  writeFileSync(join(workspace, 'secret.txt'), 'top secret\n');
  rmSync(join(outputDirectory, 'result.txt'), { force: true });
  rmSync(join(inputDirectory, 'blocked.txt'), { force: true });

  await step('1. Read input.txt and write result.txt in the output folder', commands.readAndWrite);
  const resultFile = join(outputDirectory, 'result.txt');
  console.log(`   result.txt: ${existsSync(resultFile) ? readFileSync(resultFile, 'utf8').trim() : '(missing)'}`);

  await step('2. Write blocked.txt in the input folder', commands.writeInput);
  console.log(`   blocked.txt exists: ${existsSync(join(inputDirectory, 'blocked.txt')) ? 'yes' : 'no'}`);

  await step('3. Read secret.txt, which is outside the granted folders', commands.readOutside);
} catch (error) {
  if (error instanceof MxcError) {
    console.error(`MXC error [${error.code}]: ${error.message}`);
    if (error.remediation) console.error(error.remediation);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
}
