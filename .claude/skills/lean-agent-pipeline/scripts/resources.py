#!/usr/bin/env python3
"""Probe CPU, RAM and GPU and print the developer-agent count (3-5).

Standard library only. Works on Windows, Linux and macOS.
Usage: python resources.py [--json]

Rule (why): coding agents run on the API, so the local cost of a developer
is its builds and tests, which use CPU and RAM. Each extra developer needs
spare cores and roughly 6-8 GB of free RAM for its build and test runs.
A free GPU takes no CPU load off agents, so it only breaks a tie upward.
"""
import json
import os
import platform
import shutil
import subprocess
import sys


def _run(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=15).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def ram_gb():
    """Return (total_gb, free_gb) or (None, None)."""
    system = platform.system()
    if system == "Windows":
        import ctypes

        class MEMSTAT(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]

        stat = MEMSTAT()
        stat.dwLength = ctypes.sizeof(MEMSTAT)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
            return stat.ullTotalPhys / 2**30, stat.ullAvailPhys / 2**30
        return None, None
    if system == "Linux":
        info = {}
        try:
            with open("/proc/meminfo") as f:
                for line in f:
                    key, val = line.split(":", 1)
                    info[key] = int(val.split()[0]) / 2**20
        except OSError:
            return None, None
        return info.get("MemTotal"), info.get("MemAvailable")
    if system == "Darwin":
        total = _run(["sysctl", "-n", "hw.memsize"])
        vm = _run(["vm_stat"])
        free_pages = 0
        for line in vm.splitlines():
            if line.startswith(("Pages free", "Pages inactive", "Pages speculative")):
                free_pages += int(line.split(":")[1].strip().rstrip("."))
        page = int(_run(["sysctl", "-n", "hw.pagesize"]) or 4096)
        return (int(total) / 2**30 if total else None), free_pages * page / 2**30
    return None, None


def cpu_load_pct():
    """Current CPU load in percent, or None."""
    system = platform.system()
    if system == "Windows":
        out = _run(["powershell", "-NoProfile", "-Command",
                    "(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average"])
        try:
            return float(out)
        except ValueError:
            return None
    if hasattr(os, "getloadavg"):
        cores = os.cpu_count() or 1
        return min(100.0, os.getloadavg()[0] / cores * 100)
    return None


def gpus():
    if not shutil.which("nvidia-smi"):
        return []
    out = _run(["nvidia-smi", "--query-gpu=name,memory.total,memory.used,utilization.gpu",
                "--format=csv,noheader,nounits"])
    result = []
    for line in out.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) == 4:
            result.append({"name": parts[0], "vram_total_mb": int(parts[1]),
                           "vram_used_mb": int(parts[2]), "util_pct": int(parts[3])})
    return result


def developer_count(cores, load, free_ram, gpu_list):
    """3 baseline, +1 per tier of spare resources, capped at 5."""
    spare_cores = cores * (1 - (load or 0) / 100)
    count = 3
    if spare_cores >= 10 and (free_ram or 0) >= 12:
        count += 1
    if spare_cores >= 18 and (free_ram or 0) >= 24:
        count += 1
    idle_gpu = any(g["util_pct"] < 20 for g in gpu_list)
    if count < 5 and idle_gpu and spare_cores >= 14 and (free_ram or 0) >= 18:
        count += 1
    return min(5, count), spare_cores


def main():
    cores = os.cpu_count() or 1
    load = cpu_load_pct()
    total_ram, free_ram = ram_gb()
    gpu_list = gpus()
    devs, spare = developer_count(cores, load, free_ram, gpu_list)
    data = {
        "cpu_logical": cores,
        "cpu_load_pct": None if load is None else round(load, 1),
        "cpu_spare_cores": round(spare, 1),
        "ram_total_gb": None if total_ram is None else round(total_ram, 1),
        "ram_free_gb": None if free_ram is None else round(free_ram, 1),
        "gpus": gpu_list,
        "developers": devs,
        "heavy_jobs_at_once": 1,
    }
    if "--json" in sys.argv:
        print(json.dumps(data))
        return
    gpu_txt = ", ".join(f"{g['name']} {g['vram_total_mb']}MB {g['util_pct']}%" for g in gpu_list) or "none"
    print(f"cpu {cores} logical, load {data['cpu_load_pct']}%, spare {data['cpu_spare_cores']} | "
          f"ram free {data['ram_free_gb']}/{data['ram_total_gb']} GB | gpu {gpu_txt} | "
          f"developers {devs} | heavy jobs at once 1")


if __name__ == "__main__":
    main()
