# A reply in Claude Code

## Read a reply
Sees: words alone. An icon the agent wrote is left out, and a status, a callout, and the name of an agent, a channel, a thread, or a time hold none.
Goes to: stays

## Read a status, a key, or a change
Sees: a status as a pill: green for done, yellow for what waits, red for what failed, blue for any other word. A key as a keycap, added text in green, removed text in red and struck through, underlined text underlined, an aside dimmed, and code as a chip.
Goes to: stays

## Read a sentence that names something
Sees: a thread, an agent, a channel, a project, or a time as a chip with its title, and its id until the title arrives. The name of a Skill in its own color.
Goes to: stays

## Press a chip of a thread, a channel, or a project
Sees: the chip as a link. An agent's chip opens nothing.
Goes to: the web app

## Press a time
Sees: "5m ago", then its clock time in 24 hours, and back at the next press.
Goes to: stays

## Scan a long reply
Sees: each title in the size of its level, with a gray copy icon after it and no line, and closer to its own text than to the part before it. Where the terminal draws no pictures, bold titles in one size. A colored banner for a release.
Goes to: stays

## Press the copy icon beside a title
Sees: the title's words, and nothing else, are on their clipboard.
Goes to: stays

## Read a callout
Sees: a box in its color, with its title and its text. A type of its own is titled with its name.
Goes to: stays

## Read a list
Sees: subitems joined to their item by tree lines. A checked item with its box, struck through, and an open one with an empty box.
Goes to: stays

## Read a quote
Sees: its text in italics beside a colored bar, and its source dimmed under it.
Goes to: stays

## Read a table
Sees: its cells with the same pills, keys, and chips. One too wide for the window as Claude Code draws it.
Goes to: stays

## Open the details
Sees: one line with ▸, then the text under it with ▾. A second press closes it.
Goes to: stays

## Press a button of a reply
Sees: the button with a ✓, and the others dimmed. Its label is sent as their own prompt. After any next prompt the buttons take no press.
Goes to: stays

## Read a code block
Sees: a header with its file and language, and the code colored under it. In a change, added lines on green and removed lines on red. A note stands beside its line.
Goes to: stays

## Press Copy on a code block
Sees: the code is on their clipboard.
Goes to: stays

## Press Open on a code block
Sees: the button where the header names a file.
Goes to: the file in its app

## Read a file tree
Sees: added files on green, removed ones on red, and untouched ones dimmed. A press on a name opens that file.
Goes to: stays

## Read a sentence that names a file
Sees: the file's name as a chip in the sentence, and the file whole under the paragraph, once also when the paragraph names it twice: a picture, a diagram, or its text. A file still on its way shows its name with a circle, and one that can't be read shows why in one line.
Goes to: stays

## Read an artifact
Sees: its title and the full screen icon on a line, the page or the text under it. The star while it loads. One line with Retry when it can't be read.
Goes to: stays

## Use a page
Sees: a press and a drag at work in it. A press on a text field gives that field the keys, and it shows its ring and cursor, as in a browser. A press anywhere else, the page's own buttons included, or Escape gives the keys back to the prompt. The ring goes with that press, and after Escape within a second of the next letter in the prompt.
Goes to: stays

## Send an answer from a page
Sees: the answer of its button goes to the agent at once, and the prompt stays as it was.
Goes to: stays

## Read an agent's options
Sees: a tab for each question and one for Submit, with a filled box on each answered question. Under them the question, its options with the text beside each, and how many are answered. One question has no tabs.
Goes to: stays

## Press the options
Sees: the options take the keys, with a line that names each key. Escape gives the keys back to the prompt, which stays as it was.
Goes to: stays

## Open an option
Sees: its details under it, drawn as a reply draws them, with any diagram, picture, or artifact in them. The same key closes it.
Goes to: stays

## Comment on an option
Sees: their comment beside that option, after a pencil.
Goes to: stays

## Pick an option
Sees: a check on the option, and the box of its question filled.
Goes to: stays

## Review the answer before it goes
Sees: on the Submit tab, each question with its pick and comments, and "No answer yet" in red where one is missing. A press on one goes back to it.
Goes to: stays

## Submit the options
Sees: the options as they sent them, with "Sent 14:20" and "Answer again" on the title line. The prompt stays as it was. A refused answer stands in the options again, with the reason.
Goes to: stays

## Answer the options again
Sees: the options open again, from the picks they sent.
Goes to: stays

## Look back at an answer
Sees: what they picked, on the version they answered. A newer version stands there unanswered, with "Sent 14:20" for the one before.
Goes to: stays

## Open an artifact full screen
Sees: the page from its start.
Goes to: the web app

## Retry an artifact
Sees: the star, then the artifact or the line again.
Goes to: stays

# A prompt in Claude Code

## Read a prompt that names a file
Sees: the prompt as they wrote it, with the file's name as a chip and the file under that line, wherever they sent it from.
Goes to: stays

# A message from someone else

## Read a message a session got
Sees: one line with the sender's badge, in its color and with its icon, then its first words. A post of the Board also names its channel, with its pictures and artifacts under the line. ctrl+o shows it whole.
Goes to: stays

# Below the prompt

## Read how full the context is
Sees: `context`, a bar, and a percent of the way to the next compaction. Amber from 60%, red from 85%.
Goes to: stays

## Read who the session is
Sees: the agent as a badge in its color with its icon, then a badge for each role.
Goes to: stays

## Read what the session recalls
Sees: `recall` with its scope as a badge, and `branched` when it is one. Nothing without totalrecall.
Goes to: stays

# Roles

## Open the roles with /roles
Sees: each role's badge and description, the tools it denies and asks before, the problems in red, and the folders roles live in. /roles again hides them.
Goes to: stays

# Every place

## Read any text about the accounts
Sees: the accounts together called "Combined usage", and never "pool".
Goes to: stays

# The usage line

## Read how the usage stands
Sees: one line below the prompt, with the week's combined usage, how far the week is over or under an even pace, how fast usage is spent now, the next refill, and how many agents run. The first pace says "this week". The second says "now", and rises when more agents start. The line shows status and never says what to do. It has no icon, and the 5-hour limit appears nowhere.
Goes to: stays

## Read what is wrong with the accounts
Sees: how many accounts have the trouble, such as "1 account signed out", and never which ones. "Signed out" shows only when an account really is signed out.
Goes to: stays

## Work on while the connection is down
Sees: the last reading, with a warning beside it. Both recover by themselves once the connection is back.
Goes to: stays

## Read the bar
Sees: how much of the week is spent. The part past an even pace has the color of the words "over pace" beside it: yellow, and red from 25% over. The whole bar turns red when nearly empty.
Goes to: stays

## Press what is wrong
Sees: the trouble in yellow at the end of the line.
Goes to: that account on the accounts page

## Open the accounts with + or /accounts
Sees: `-` in place of `+` while the page is open, which closes it.
Goes to: the accounts page

# The accounts page

## Read an account
Sees: its name, its bar, how much is spent, its pace, when it refills, and which models its agents run. One that isn't read yet says so.
Goes to: stays

## Fix an account
Sees: what is wrong, such as `signed out` or `blocked until 14:00`, with Sign in or Retry beside it.
Goes to: the sign-in in the browser, or stays

## Read when each week resets
Sees: a calendar of 8 days with a bar for each account, a line at now, and how much each has left.
Goes to: stays

## Read when an account refills
Sees: the time left, in days. Under 2 days it also shows hours, and under a day it also shows minutes.
Goes to: stays

## Reset an account
Sees: Reset on every account that holds a reset, and on no other.
Goes to: stays

## Read a Codex account's usage
Sees: the same kind of usage a Claude account shows. oneclaude sends no requests to it.
Goes to: stays

## Confirm a reset
Sees: what it refills and how many are left, with Reset and Keep it, before anything is used.
Goes to: stays

## Add an account
Sees: Add account at the end of the page.
Goes to: the sign-in in the browser

## Open the browser dashboard
Sees: the dashboard, already signed in, and never a password box.
Goes to: the dashboard in the browser

# The usage table

## Choose a period
Sees: 90 days, 30 days, 7 days, yesterday, and today, with 30 days chosen at first.
Goes to: stays

## Split the usage
Sees: one row per account, model, agent type, project, worktree, or time. A project is its Git repository, with all its worktrees and subfolders, or a folder outside any. A worktree's row names its project first, as in dent/design, and a project's main checkout has the project's name alone. Time picks hours, days, or weeks to fit the period. There is no split by Skill.
Goes to: stays

## Show cost or tokens
Sees: the same table in dollars or in tokens, with each row's share, its cached part, and its total. A low cached part is yellow.
Goes to: stays

## Read the usage of each day
Sees: a chart of the last 30 days.
Goes to: stays

## Press Optimize usage
Sees: a question first, with Ask your agent and Cancel. Their agent then gets the last 30 days of usage as a prompt.
Goes to: the conversation

# The log

## Read what happened
Sees: one plain sentence for each event.
Goes to: stays

# A session

## Leave a session a safety flag moved to another model
Sees: its own model again after the turn, with the same effort. After each new flag it waits 2 turns, then 4, 8, and at most 16. A model they pick stays.
Goes to: stays

## Press Escape while subagents work
Sees: the turn stops, and each subagent it waits for stops with it. One in the background works on.
Goes to: stays

## Start claude from an agent's shell
Sees: a refusal that names the Agent tool, so each agent stays a session they can open.
Goes to: stays
