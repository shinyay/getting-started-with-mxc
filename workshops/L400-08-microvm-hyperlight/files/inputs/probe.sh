#!/bin/sh
# Lab L400-08: what a workload sees in a MicroVM. Each line is "label: value".
# configs/run.json maps C:\mxc-lab-nvx\inputs read-only, C:\mxc-lab-nvx\out read-write, and denies
# C:\mxc-lab-nvx\out\private. It does not map C:\mxc-lab-nvx\secret.
lab=/mnt/c/mxc-lab-nvx

echo "kernel: $(uname -s)"
echo "user: $(id -u)"
echo "pid: $$"
echo "cwd: $(pwd)"
echo "environment: $(env | cut -d= -f1 | sort | tr '\n' ' ')"
echo "cpus: $(nproc)"
echo "memory: $(sed -n 's/^MemTotal: *\([0-9]*\) kB$/\1 kB/p' /proc/meminfo)"
echo "network interfaces: $(ls /sys/class/net | tr '\n' ' ')"
echo "mapped from C:\\mxc-lab-nvx: $(ls "$lab" | tr '\n' ' ')"
echo "read inputs/hello.txt: $(cat "$lab/inputs/hello.txt" 2>&1)"
echo "write inputs/new.txt: $( { echo 'written by the guest' > "$lab/inputs/new.txt"; } 2>&1 && echo written)"
echo "write out/result.txt: $( { echo 'written by the guest' > "$lab/out/result.txt"; } 2>&1 && echo written)"
echo "list out: $(ls -A "$lab/out" | tr '\n' ' ')"
echo "read out/private/p.txt: $(cat "$lab/out/private/p.txt" 2>&1)"
echo "read secret/token.txt: $(cat "$lab/secret/token.txt" 2>&1)"
