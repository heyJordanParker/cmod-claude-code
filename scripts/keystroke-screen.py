# Types into two hidden forks of one session, side by side, with this checkout's
# mod and without it. From the press to the screen a key costs its session work,
# in processor time, and waits, in which the session neither ran nor queued for a
# processor. The queue is in neither. Passes when the slowest 5% of keys work at
# most 50 ms longer with the mod, and wait at most 50 ms longer.
# usage: keystroke-screen.py <keys> <session> <its folder> <checkout>
import ctypes,os,pty,select,time,json,uuid,sys,struct,fcntl,termios,statistics
LIMIT_MS=50
SRC,CWD,CHECKOUT=sys.argv[2:5]
off={k:False for k in ('cmod-claude-code@cmod','cmod-claude-code@cmod-claude-code','cmod-claude-code@Developer-linked')}
arms={'without the mod':[], 'with the mod':['--plugin-dir',CHECKOUT]}
KEYS=int(sys.argv[1]); S={}
for name,extra in reversed(arms.items()):
    sid=str(uuid.uuid4()); pid,fd=pty.fork()
    if pid==0:
        os.chdir(CWD)
        for v in [k for k in os.environ if k.startswith(('CLAUDE','CMOD'))]: os.environ.pop(v)
        os.environ['TERM']='xterm-256color'
        os.execvp('claude',['claude','--resume',SRC,'--fork-session','--session-id',sid,'--settings',json.dumps({'enabledPlugins':off}),*extra])
    fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack('HHHH',50,160,0,0)); S[name]=dict(pid=pid,fd=fd,sid=sid,work=[],waits=[],last=time.time(),n=0)
libc=ctypes.CDLL(None); base=(ctypes.c_uint32*2)(); libc.mach_timebase_info(base)
def spent(pid):
    used=(ctypes.c_uint64*40)()
    if libc.proc_pid_rusage(pid,4,used)!=0: raise RuntimeError(f'the session of process {pid} ended')
    ms=base[0]/base[1]/1e6
    return (used[2]+used[3])*ms, used[36]*ms # the last is the time it ran or queued, ri_runnable_time
def drain(t,want=None,ch=b''):
    end=time.time()+t; seen=b''
    while time.time()<end:
        r,_,_=select.select([s['fd'] for s in S.values()],[],[],0.01)
        for name,s in S.items():
            if s['fd'] in r:
                try: d=os.read(s['fd'],65536)
                except OSError: continue
                s['last']=time.time(); s['n']+=len(d); s['all']=s.get('all',b'')+d
                if name==want:
                    seen+=d
                    if ch in seen: return True
    return False
t0=time.time()
try:
    while time.time()-t0<240:
        drain(1)
        if time.time()-t0>35 and all(b'context' in s.get('all',b'') for n,s in S.items() if n!='without the mod'): break
    drain(5)
    chars='абвгдежзиклмнопрстуфхцчшщ'
    for k in range(KEYS):
        for name,s in S.items():
            c=chars[k%len(chars)].encode(); at=time.time(); work,ready=spent(s['pid']); os.write(s['fd'],c)
            if not drain(8,name,c): sys.exit(f'fail: a key never reached the screen {name}')
            ms=(time.time()-at)*1000; now=spent(s['pid']); s['work'].append(now[0]-work); s['waits'].append(max(0,ms-(now[1]-ready))); drain(0.12)
    if b'context' not in S['with the mod']['all'] or b'context' in S['without the mod']['all']: sys.exit('fail: the mod has to draw in one session and not in the other, so this run compares nothing')
    slowest=lambda name,what: sorted(S[name][what])[int(KEYS*.95)]
    code=0
    for what in ('work','waits'):
        for name,s in S.items(): print(f"{name}: {KEYS} keys, {what} median {statistics.median(s[what]):.1f} ms, slowest 5% from {slowest(name,what):.1f} ms")
        more=slowest('with the mod',what)-slowest('without the mod',what)
        if more>LIMIT_MS: code=1
        print(f"{'pass' if more<=LIMIT_MS else 'fail'}: {what} of the slowest 5% is {more:.1f} ms longer with the mod, and at most {LIMIT_MS} is allowed")
finally:
    for s in S.values():
        try: os.kill(s['pid'],15)
        except OSError: pass
    print(' '.join(s['sid'] for s in S.values()))
sys.exit(code)
