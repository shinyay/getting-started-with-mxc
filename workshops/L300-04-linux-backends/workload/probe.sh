#!/bin/sh
# Lab L300-04: what a sandbox looks like from the inside. The lab's programs run this script in
# Bubblewrap or LXC as `sh <lab>/workload/probe.sh <part> <lab>`, from the workload folder, which the
# policy grants read-only. It prints one "name: value" line per fact, and the programs turn the lines
# into the lab's steps. You can also run it on the host to compare: `sh workload/probe.sh inside .`
#   part "inside":  who runs, with which privileges and files, and what the seccomp filter blocks
#   part "network": the network that the sandbox gets, and which HTTPS servers it reaches
# It runs under dash (Ubuntu) and BusyBox ash (Alpine), so it uses only POSIX sh and tools that
# BusyBox has too.

part=$1
lab=$2

# The last part of an error message, such as "Operation not permitted".
reason() {
  sed -n '$s/.*: //p'
}

# One field of this shell's /proc status, such as CapEff or NoNewPrivs.
field() {
  awk -v name="$1:" '$1 == name { print $2 }' "/proc/$$/status"
}

# A capability mask, with how many of this kernel's capabilities it holds and which ones it lacks.
capabilities() {
  mask=$((0x$1))
  last=$(cat /proc/sys/kernel/cap_last_cap)
  held=0
  lacks=''
  number=0
  for name in chown dac_override dac_read_search fowner fsetid kill setgid setuid setpcap \
    linux_immutable net_bind_service net_broadcast net_admin net_raw ipc_lock ipc_owner sys_module \
    sys_rawio sys_chroot sys_ptrace sys_pacct sys_admin sys_boot sys_nice sys_resource sys_time \
    sys_tty_config mknod lease audit_write audit_control setfcap mac_override mac_admin syslog \
    wake_alarm block_suspend audit_read perfmon bpf checkpoint_restore; do
    [ "$number" -gt "$last" ] && break
    if [ $(((mask >> number) & 1)) -eq 1 ]; then held=$((held + 1)); else lacks="$lacks, $name"; fi
    number=$((number + 1))
  done
  # A kernel newer than this list names the rest by number.
  while [ "$number" -le "$last" ]; do
    if [ $(((mask >> number) & 1)) -eq 1 ]; then held=$((held + 1)); else lacks="$lacks, $number"; fi
    number=$((number + 1))
  done
  total=$((last + 1))
  if [ "$held" -eq 0 ]; then
    echo "$1 (none)"
  elif [ "$held" -eq "$total" ]; then
    echo "$1 (all $total)"
  else
    echo "$1 ($held of $total; not ${lacks#, })"
  fi
}

# The network interfaces, such as "lo, tap0". LXC names a veth "eth0@if15"; drop the "@if15".
interfaces() {
  ip link show | awk -F': ' '/^[0-9]+: / { sub(/@.*/, "", $2); printf "%s%s", (n++ ? ", " : ""), $2 } END { print "" }'
}

# Fetches a URL with the sandbox's own wget (or curl), and gives up after 8 seconds.
fetch() {
  if command -v wget > /dev/null 2>&1; then
    timeout 8 wget -q -T 5 -O /dev/null "$1" 2> /dev/null
  else
    timeout 8 curl -s -m 5 -o /dev/null "$1" 2> /dev/null
  fi
}

if [ "$part" = inside ]; then
  echo "uid: $(id -u)"
  echo "gid: $(id -g)"
  echo "uid_map: $(awk '{ printf "%s%s %s %s", (NR > 1 ? "; " : ""), $1, $2, $3 }' "/proc/$$/uid_map")"
  echo "CapEff: $(capabilities "$(field CapEff)")"
  echo "CapBnd: $(capabilities "$(field CapBnd)")"
  echo "NoNewPrivs: $(field NoNewPrivs)"
  echo "Seccomp: $(field Seccomp)"
  echo "Seccomp_filters: $(field Seccomp_filters)"
  echo "os: $(. /etc/os-release && echo "$PRETTY_NAME")"

  # What the sandbox sees of the lab folder, and whether it can write to the folder that it reads.
  if [ -d "$lab" ]; then
    entries=$(ls -A "$lab" | tr '\n' ' ')
    entries=${entries% }
    echo "lab folder: ${entries:-(empty)}"
  else
    echo "lab folder: (hidden)"
  fi
  file="$lab/workload/written-by-the-sandbox"
  if error=$(touch "$file" 2>&1); then
    rm -f "$file"
    echo "write to workload: allowed"
  else
    echo "write to workload: $(echo "$error" | reason)"
  fi

  if error=$(unshare -U true 2>&1); then
    echo "unshare -U: allowed"
  else
    echo "unshare -U: $(echo "$error" | reason)"
  fi

  # System calls that MXC's Bubblewrap filter blocks, and some that it allows. A blocked call returns
  # EPERM (1) or ENOSYS (38) before the kernel looks at its arguments.
  if command -v python3 > /dev/null 2>&1; then
    python3 - << 'PYTHON'
import ctypes, os, platform, socket

def report(name, call):
    try:
        call()
        print(f"seccomp: {name}: allowed")
    except OSError as error:
        print(f"seccomp: {name}: {error.errno} {os.strerror(error.errno)}")

def open_socket(family, kind):
    return lambda: socket.socket(family, kind).close()

report("socket AF_INET", open_socket(socket.AF_INET, socket.SOCK_DGRAM))
report("socket AF_UNIX", open_socket(socket.AF_UNIX, socket.SOCK_STREAM))
report("socket AF_NETLINK", open_socket(socket.AF_NETLINK, socket.SOCK_RAW))
report("socket AF_ALG", open_socket(socket.AF_ALG, socket.SOCK_SEQPACKET))
report("socket AF_VSOCK", open_socket(socket.AF_VSOCK, socket.SOCK_STREAM))

# io_uring_setup and clone3 have the same number on x86-64 and arm64; unshare does not.
UNSHARE = {"x86_64": 272, "aarch64": 97}.get(platform.machine())
libc = ctypes.CDLL(None, use_errno=True)

def system_call(number, *args):
    def call():
        ctypes.set_errno(0)
        result = libc.syscall(number, *args)
        if result < 0:
            error = ctypes.get_errno()
            raise OSError(error, os.strerror(error))
        if number == 425:
            os.close(result)
    return call

report("io_uring_setup", system_call(425, 4, ctypes.create_string_buffer(120)))
report("clone3 with size 0", system_call(435, None, 0))
if UNSHARE is None:
    print(f"seccomp: unshare(CLONE_NEWUSER): skipped, no number for {platform.machine()}")
else:
    report("unshare(CLONE_NEWUSER)", system_call(UNSHARE, 0x10000000))
PYTHON
  else
    echo "seccomp: skipped, python3 is not in this root file system"
  fi
  echo "interfaces: $(interfaces)"
elif [ "$part" = network ]; then
  echo "interfaces: $(interfaces)"
  ip -4 addr show | awk '$1 == "inet" { print "address: " $NF " " $2 }'
  gateway=$(ip route | awk '$1 == "default" { print $3; exit }')
  echo "gateway: ${gateway:-none}"
  nameservers=$(awk '$1 == "nameserver" { printf "%s%s", (n++ ? ", " : ""), $2 }' /etc/resolv.conf 2> /dev/null)
  echo "nameservers: ${nameservers:-none}"
  for address in 1.1.1.1 1.0.0.1; do
    if fetch "https://$address/cdn-cgi/trace"; then
      echo "https://$address: reached"
    else
      echo "https://$address: blocked"
    fi
  done
else
  echo "Usage: sh probe.sh inside|network <lab folder>" >&2
  exit 2
fi
