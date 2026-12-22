import os,pty,select,time,json,uuid,sys,struct,fcntl,termios,statistics,subprocess
SRC,CWD,CHECKOUT=sys.argv[2:5]
off={k:False for k in ('cmod-claude-code@cmod','cmod-claude-code@cmod-claude-code','cmod-claude-code@Developer-linked')}
arms={'without the mod':[], 'with the mod':['--plugin-dir',CHECKOUT]}
KEYS=int(sys.argv[1]); S={}
for name,extra in reversed(arms.items()):
    sid=str(uuid.uuid4()); pid,fd=pty.fork()
    if pid==0:
        os.chdir(CWD); 
        for v in [k for k in os.environ if k.startswith(('CLAUDE','CMOD'))]: os.environ.pop(v)
        os.environ['TERM']='xterm-256color'
        os.execvp('claude',['claude','--resume',SRC,'--fork-session','--session-id',sid,'--settings',json.dumps({'enabledPlugins':off}),*extra])
    fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack('HHHH',50,160,0,0)); S[name]=dict(pid=pid,fd=fd,sid=sid,ms=[],last=time.time(),n=0)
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
    while time.time()-t0<110:
        drain(1)
        if time.time()-t0>35 and all(b'context' in s.get('all',b'') for n,s in S.items() if n!='without the mod'): break
    print('ready after',round(time.time()-t0),'s, load',os.getloadavg()[0].__round__(), {n:(s['n'],b'context' in s.get('all',b''),b'zprobe' in s.get('all',b'')) for n,s in S.items()}); drain(5)
    chars='абвгдежзиклмнопрстуфхцчшщ'
    for k in range(KEYS):
        for name,s in S.items():
            c=chars[k%len(chars)].encode(); at=time.time(); os.write(s['fd'],c)
            ok=drain(8,name,c); s['ms'].append((time.time()-at)*1000 if ok else 8000); drain(0.12)
    for name,s in S.items():
        m=sorted(s['ms']); print(f"{name}: {len(m)} keys, median {statistics.median(m):.0f} ms, p95 {m[int(len(m)*.95)]:.0f}, longest {m[-1]:.0f}, over 100 ms {sum(x>100 for x in m)}")
    print('mod seen drawing:',{n:b'context' in s['all'] for n,s in S.items()})
    print('load',round(os.getloadavg()[0]))
finally:
    for s in S.values():
        try: os.kill(s['pid'],15)
        except OSError: pass
    print(' '.join(s['sid'] for s in S.values()))
