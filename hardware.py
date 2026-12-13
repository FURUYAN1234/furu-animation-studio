"""Advisory capacity estimates for local generation, not a benchmark."""
import csv
import os
import shutil
import subprocess
from pathlib import Path

GIB = 1024**3

def graphics():
    tool = shutil.which('nvidia-smi') or '/usr/lib/wsl/lib/nvidia-smi'
    try:
        proc = subprocess.run([tool, '--query-gpu=index,name,memory.total,memory.free',
                              '--format=csv,noheader,nounits'], timeout=4, check=True,
                              capture_output=True, text=True)
        devices = list(csv.reader(proc.stdout.splitlines(), skipinitialspace=True))
        if not devices:
            return None, None, None
        selected = os.environ.get('CUDA_VISIBLE_DEVICES','0').split(',')[0]
        if selected in ('-1',''):
            return False,None,None
        _, name, total, free = next(d for d in devices if d[0]==selected)
        return name, int(total)/1024, float(free)/1024 if free.isdigit() else None
    except (OSError, subprocess.SubprocessError, ValueError, StopIteration, csv.Error):
        return None,None,None

def measure():
    try: threads=len(os.sched_getaffinity(0))
    except (OSError,AttributeError): threads=os.cpu_count()
    try:
        kb=next(line.split()[1] for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith('MemTotal:'))
        ram=int(kb)/1024**2
    except (OSError,StopIteration,ValueError,IndexError): ram=None
    return threads,ram,*graphics()

def assess(threads, ram, gpu, vram, available, free, need=0):
    rows=[]
    def add(name,measured,rank,guide,help):
        rows.append(dict(name=name,value=measured,rank=rank,guide=guide,
                         advice=help if rank in ('不足','未確認') else ''))
    def grade(name, value, unit, low, high, help, note='', margin=0):
        rank='未確認' if value is None else '快適' if value+margin>=high else '普通' if value+margin>=low else '不足'
        add(name,'取得できません' if value is None else f'{value:g} {unit}'+note,rank,
            f'普通 {low} / 快適 {high} {unit}',help)
    grade('CPU',threads,'スレッド',4,8,'WSLに割り当てた論理CPU数を確認してください。')
    grade('メモリ',round(ram,1) if ram is not None else None,'GiB',32,64,'WSLのメモリ上限とPCの搭載量を確認してください。',margin=.6)
    add('ビデオカード',gpu or ('無効' if gpu is False else '検出できません'),
        '認識済み' if gpu else '不足' if gpu is False else '未確認',
        'NVIDIA GPU・WSL対応ドライバー','WindowsとWSLの両方で nvidia-smi を確認してください。')
    grade('VRAM',round(vram,1) if vram is not None else None,'GiB',12,16,
          'GPUの搭載量を確認し、精細モードをオフにして短いカットから試してください。',
          f'（空き {available:.1f} GiB）' if available is not None else '',.2)
    grade('保存先の空き',round((free-need)/GIB,1) if free is not None else None,'GiB',20,60,
          'モデルと出力動画の保存場所に空きを確保してください。',
          f'（導入分 {need/GIB:.1f} GiB を差し引いた目安）' if need else '')
    return rows

def report(items,free,runtime,flash=None):
    remaining=sum(max(0,m['size']-m['partial']) for m in items if m['group'] in ('H3','AnimeSharpV2') and m['status']=='未導入')
    if flash is not None and not flash.get('ready'):remaining+=10*GIB
    return assess(*measure(),free,remaining+(25*GIB if not runtime.get('core') else 0))
