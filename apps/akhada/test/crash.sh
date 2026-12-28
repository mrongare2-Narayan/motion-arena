#!/bin/sh
# Watches the emulator beside the device test and writes the crash place (temporary).
while ! pgrep -f qemu-system >/dev/null; do sleep 2; done; sleep 45
sudo gdb -p "$(pgrep -f qemu-system | head -1)" -batch -ex 'set pagination off' -ex 'handle all nostop noprint pass' -ex 'handle SIGSEGV SIGABRT SIGILL SIGFPE SIGBUS stop print nopass' \
  -ex continue -ex 'bt 40' -ex 'x/10i $pc-12' -ex 'info registers' -ex 'info threads' 2>&1 | grep -v 'New \(LWP\|Thread\)\|exited\]\|debug' | cut -c1-240
