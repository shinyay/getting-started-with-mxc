@echo off
rem L300-02: a stand-in for a tool that an agent installs once and uses in later commands.
rem Prints how many lines the file passed as the first argument has.
for /f %%n in ('type "%~1" ^| find /c /v ""') do echo %%n lines in %~nx1
