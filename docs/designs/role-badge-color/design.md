# Every role's badge is filled in its own color

Board thread th_ojbawmn5gu3e.

## Problem

> what the shit is this ugly ass work? Fix this.
> <cite>Jordan, 12-23, #th_hzrc7igiwd66</cite>

Jordan's picture shows the `architect` badge below the prompt as black text between two white caps, with no fill. The role's file says `color: purple`.

A role's badge hands that word to Claude Code as it is. Claude Code draws a plain `yellow`, and has no plain `purple`: it keeps an agent's colors under names of their own, such as `purple_FOR_SUBAGENTS_ONLY`. An agent's badge already uses those names, in `lookIn` of `src/replies/agents.ts`. The role's badge never did.

The run that showed this found a second fault in the same badge. In the Roles view, a badge beside a long description broke over two lines, as `architec` and `t`.

## cmod-claude-code

### Capabilities

No line changes. The work repairs two that exist: a person sees the session's roles below the prompt, and opens Roles with /roles.

### Precedent

An agent's badge in this mod, which takes its color from the same eight names. Nothing in Precedent.md changes.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

None. One function names the color of both badges.

## UX changes

| Where | Today | After |
| --- | --- | --- |
| A purple role | no fill, black text | filled in the shade an agent's badge has |
| A yellow role | filled in a brighter yellow | filled in the shade an agent's badge has |
| A badge beside a long description in Roles | breaks over two lines | stays on one line, and the description is cut |

## Architecture

- `lookIn` in `src/replies/agents.ts` becomes `badgeColor`, exported, with the same body.
- `RoleBadge` in `src/roles/roles.tsx` passes the role's color through it.
- The role's badge in Roles sits in a box that does not shrink, as the machine names in Machines do.

## Verification

- Two new cases in `tests/roles.test.ts` fail on the code before the change and pass after it.
- `cmod check` passes, with 150 tests.
- A hidden Claude Code session, whose agent holds both roles, draws both badges filled below the prompt, and on one line each in Roles.

Undo: revert the one commit, and release under a raised version.

## Done when

- The architect badge draws filled in the purple an agent's badge has, below the prompt and in Roles.
- A badge in Roles stays on one line beside a long description.
- `cmod check` passes.
