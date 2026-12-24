# Precedent

cmod-claude-code copies Lens and k9s, clients of the Kubernetes API: https://docs.k8slens.dev. Each mod serves its data and actions through a cmod interface, and this mod draws them for one app.

- Deviation: the harness adapter copies Docker's runtimes, with this mod's program as `runc`, and a session's changes as Docker's log driver, read on from a cursor <- cmod starts and reads Claude Code sessions through it.
- Deviation: the adapter also installs, links, and configures plugins, which runc does not <- Claude Code keeps its own plugins, and only its adapter may know how.
- Deviation: a Board reference in text copies Slack's client <- the Board copies Slack, and a reply names a few of its records.
- Deviation: a page in a reply copies terminal-browser, https://github.com/zenbu-labs/terminal-browser <- a terminal shows pictures only, and Jordan named it.
