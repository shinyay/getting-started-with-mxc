@echo off
rem The probe that lab L400-07 runs inside the Windows Sandbox guest. Each line that it prints
rem starts with a label that verify.mjs reads. It reads the mapped folders, writes one file to the
rem read-write folder, tries to write to the read-only folder, and tries two downloads.
setlocal
set "LAB=C:\mxc-lab-wsb"
echo user: %USERNAME%
for /f "delims=" %%h in ('hostname') do echo computer: %%h
for /f "delims=" %%v in ('ver') do echo windows: %%v
echo cwd: %CD%
echo env MXC_LAB: [%MXC_LAB%]
for /f "delims=" %%f in ('dir /b "%LAB%" 2^>nul') do echo lab folder: %%f
for /f "usebackq delims=" %%l in ("%LAB%\inputs\hello.txt") do echo read inputs\hello.txt: %%l
((echo written in the sandbox)> "%LAB%\out\result.txt") 2>nul && (echo write out\result.txt: ok) || (echo write out\result.txt: failed)
((echo changed in the sandbox)> "%LAB%\inputs\hello.txt") 2>nul && (echo write inputs\hello.txt: ok) || (echo write inputs\hello.txt: denied)
if exist "%LAB%\secret\" (echo secret folder: present) else (echo secret folder: absent)
if exist "C:\Sandbox-Guest\wxc-windows-sandbox-guest.exe" (echo guest agent in C:\Sandbox-Guest: present) else (echo guest agent in C:\Sandbox-Guest: absent)
curl.exe -sS -m 10 -o NUL https://example.com
echo download https://example.com: exit %errorlevel%
curl.exe -sS -m 10 -o NUL http://1.1.1.1
echo download http://1.1.1.1: exit %errorlevel%
exit /b 0
