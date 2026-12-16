"""Console setup for the same verified model installer used by Studio."""
import sys
from pathlib import Path
import installer as inst

def fmt(n):
    return f'{n/1e9:.2f} GB' if n>=1e9 else f'{n/1e6:.1f} MB'

def progress(**p):
    size=p.get('size',0)
    if not size:
        print(p.get('stage',''),flush=True)
        return
    current=p['bytes']
    percent=100*(p['done']+current)/p['total']
    remaining=max(0,p['total']-p['done']-current)
    speed=f"  {fmt(p['speed'])}/s  このファイル 残り約{p['eta']}秒" if p.get('speed') else ''
    print(f"[{p['index']}/{p['count']}] {percent:5.1f}% {p['stage']} {Path(p['name']).name} {fmt(current)} / {fmt(size)}  処理残り {fmt(remaining)}{speed}",flush=True)

def setup(check_only=False,update=False):
    view=inst.inventory()
    print('ローカル動画生成の目安（WSL側・速度保証なし）')
    for row in view.get('hardware',[]):
        print(f"[{row['rank']}] {row['name']}  {row['value']}  {row['guide']}")
        if row['advice']:print('  '+row['advice'])
    print('モデル保存先',view['folder'],' 空き',fmt(view['free']))
    runtime=view.get('runtime',{})
    if runtime.get('blocked'):
        print('指定先が空でなく、ComfyUIを識別できません。内容を保持しました。')
        return 2 if check_only or update else 0
    if view['online'] and view['missing']:print('不足ノード:',', '.join(view['missing']))
    if runtime.get('absent'):print('追加対象:',', '.join(runtime['absent']))
    fresh=bool(runtime) and not runtime['core']
    if fresh:print('ComfyUI未導入。固定版と専用Python環境を新規導入できます。')
    if not view['online']:print('ComfyUI 未接続。準備済みの環境は Start.cmd またはアプリから起動できます。')
    flash=view.get('flash')
    print('ACE Music https://acemusic.ai  |  ACE Music v1 Flash', (flash or {}).get('version',''))
    print('利用規約',inst.flash.TERMS)
    if update and not check_only:
        if runtime.get('managed') and not view['online'] and sys.stdin.isatty():
            if input('Studio管理のComfyUI依存ライブラリと追加ノードを点検・更新しますか？ [y/N] ').strip().lower() in ('y','yes'):
                inst.STOP.unlink(missing_ok=True)
                inst.rt.maintain(inst.HOME,progress,inst.check)
                view=inst.inventory()
                runtime=view['runtime']
        else:print('外部管理または起動中の本体・ノードは上書きしません。')
    needs_music=flash is not None and (update or not flash['ready'])
    if needs_music:
        print('Flash の更新確認・モデル検証' if update else 'Flash 未導入。専用環境とモデルを取得できます。')
    if needs_music and not check_only and sys.stdin.isatty():
        if input('ACE Music v1 Flash Community License Agreement と用途制限を確認して同意し、公式CLI・モデルを取得しますか？ [y/N] ').strip().lower() in ('y','yes'):
            inst.STOP.unlink(missing_ok=True)
            inst.emit=progress
            inst.run('FlashUpdate' if update else 'Flash',accepted=True)
        else:print('Flashは保留。旧方式またはBGMなしも選べます。')
    files=inst.missing_defaults(view['items'],legacy=flash is None)
    provision=fresh or runtime.get('absent') or (runtime.get('managed') and not runtime['ready'])
    if not files and not provision:
        print('既定モデルは配置済み。アプリでハッシュを検証できます。')
        return 2 if check_only and (view.get('missing') or needs_music) else 0
    for m in files:
        print(m['group'],Path(m['path']).name,fmt(m['size']-m['partial']))
    need=sum(m['size']-m['partial'] for m in files)
    print('既定の動画用モデルの残り',fmt(need),'。Blenderは任意で追加できます。')
    if check_only or not sys.stdin.isatty():
        print('確認のみ。取得する場合はアプリの「環境・API設定」を使ってください。')
        return 2 if check_only or update else 0
    group='Studio' if provision else 'Required'
    if provision:print('本体はGitHub、依存ライブラリはPyPI、追加ノードは同梱ソース。新規環境の空き容量目安はモデルに加えて25GBです。')
    action='不足分を取得・検証・配置し、本体をローカルで起動' if group=='Studio' else '不足モデルを取得・検証・配置'
    if input(action+'しますか？ [y/N] ').strip().lower() not in ('y','yes'):
        print('保留しました。アプリからも追加できます。')
        return 2 if update else 0
    print('Ctrl+C で中断。大容量モデルは次回、途中から再開できます。')
    inst.STOP.unlink(missing_ok=True)
    inst.emit=progress
    inst.run({'Studio':'StudioVisual','Required':'Visual'}.get(group,group) if flash else group)
    return 0

if __name__=='__main__':
    try:
        sys.exit(setup('--check' in sys.argv,'--update' in sys.argv))
    except (InterruptedError,KeyboardInterrupt):
        print('\n一時停止しました。次回またはアプリから再開できます。')
    except Exception as exc:
        print('導入を保留しました。',str(exc)[:210])
        if '--check' in sys.argv or '--update' in sys.argv:
            sys.exit(1)
        print('起動後に「環境・API設定」で確認してください。')
