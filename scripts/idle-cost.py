# Prints what an idle session costs with this checkout's mod and without it, in
# percent of a core, and the difference, which is what the mod costs.
# Each session counts with the quietest of its windows, because other work on
# the computer only adds to it. cmod ends a session idle for long, which ends
# its windows.
# usage: idle-cost.py <checkout> [<sessions of each> [<windows of a minute>]]
import json, os, re, statistics, subprocess, sys, tempfile, time

CHECKOUT = os.path.abspath(sys.argv[1])
EACH = int(sys.argv[2]) if len(sys.argv) > 2 else 2
WINDOWS = int(sys.argv[3]) if len(sys.argv) > 3 else 5
SETTLES = 45
MODS = ('cmod-claude-code', 'oneclaude')

def run(*command, **given):
    return subprocess.run(command, capture_output=True, text=True, **given).stdout

def folder(off):
    path = os.path.realpath(tempfile.mkdtemp(prefix='idle-cost-'))
    os.mkdir(f'{path}/.claude')
    with open(f'{path}/.claude/settings.local.json', 'w') as file:
        json.dump({'enabledPlugins': {plugin: False for plugin in off}}, file)
    return path

def seconds(clock):
    total = 0.0
    for part in clock.replace('-', ':').split(':'):
        total = total * 60 + float(part)
    return total

def used(sessions):
    found = {}
    for line in run('ps', '-axo', 'time=,command=').splitlines():
        clock, _, command = line.strip().partition(' ')
        if not command.strip():
            continue
        for session in sessions:
            if os.path.basename(command.split(maxsplit=1)[0]) == 'claude' and session in command:
                found[session] = seconds(clock)
    return found

installed = [plugin['id'] for plugin in json.loads(run('claude', 'plugin', 'list', '--json')) if plugin.get('enabled')]
# oneclaude's own mod draws the pool line while this one is off, so it is off in both.
stand_ins = [plugin for plugin in installed if plugin.split('@')[0] in MODS]
arms = {
    'without the mod': (folder(stand_ins), []),
    'with the mod': (folder([plugin for plugin in stand_ins if plugin.startswith('oneclaude@')]), ['--plugin-dir', CHECKOUT]),
}
sessions = {}
try:
    for _ in range(EACH):
        for arm, (cwd, flags) in arms.items():
            printed = run('cmod', 'sessions', 'start', 'Say ok.', '--model', 'haiku', '--title', f'idle {arm}', '--cwd', cwd, *flags, '--json')
            sessions[re.search(r'"id":"([^"]+)"', printed)[1]] = arm
    time.sleep(SETTLES)
    quietest = {}
    before, at = used(sessions), time.time()
    for _ in range(WINDOWS):
        time.sleep(60)
        after, now = used(sessions), time.time()
        for each in before.keys() & after.keys():
            quietest[each] = min(quietest.get(each, 100.0), (after[each] - before[each]) / (now - at) * 100)
        before, at = after, now
    cost = {arm: [quietest[each] for each in quietest if sessions[each] == arm] for arm in arms}
    if not all(cost.values()):
        sys.exit('No window was measured: no idle session was in the process list at both its ends.')
    for arm, each in cost.items():
        print(f'{arm}: {", ".join(f"{one:.2f}%" for one in each)} of a core')
    print(f'the mod costs {statistics.mean(cost["with the mod"]) - statistics.mean(cost["without the mod"]):.2f}% of a core, load {os.getloadavg()[0]:.0f}')
finally:
    for session in sessions:
        run('cmod', 'sessions', 'end', session)
        run('cmod', 'sessions', 'delete', session)
