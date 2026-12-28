#!/bin/sh
# Runs beside the device test: when the emulator stops answering, writes down where each of its threads is waiting.
while ! pgrep -f qemu-system >/dev/null; do sleep 3; done; sleep 60
while sleep 2; do
  pid=$(pgrep -f 'qemu-system' | head -1); [ -z "$pid" ] && { echo "emulator process is gone"; exit; }
  echo "$(date +%T) $(ps -o rss=,pcpu=,nlwp= -p "$pid")" >> hang-mem.txt
  timeout 8 adb shell true >/dev/null 2>&1 && continue
  echo "== emulator does not answer $(date +%T)"; top -H -b -n1 -p "$pid" | head -25
  sudo timeout 40 gdb -p "$pid" -batch -ex 'set pagination off' -ex 'thread apply all bt 14' 2>/dev/null | grep -E '^(Thread|#)' | cut -c1-200
  exit
done
