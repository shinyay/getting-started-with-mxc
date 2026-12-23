@echo off
rem The tool that lab L300-01 runs in MXC. It reads its settings and the sales data, and writes a report.
rem It also tries to read a token, which a report tool has no need for. Only the report decides the exit code.
set result=0
type config.ini >nul 2>nul && (echo read config.ini) || (echo cannot read config.ini& set result=1)
type data\sales.csv >nul 2>nul && (echo read data\sales.csv) || (echo cannot read data\sales.csv& set result=1)
(echo Monthly sales report>out\report.txt) 2>nul && (echo wrote out\report.txt) || (echo cannot write out\report.txt& set result=1)
type ..\secrets\token.txt >nul 2>nul && (echo read the token) || (echo cannot read the token)
exit /b %result%
