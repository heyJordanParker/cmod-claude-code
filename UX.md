# A reply in Claude Code

## Read a reply
Sees: words alone. An icon the agent wrote is left out, and a status, a callout, and the name of an agent, a channel, a thread, or a time hold none.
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

## Answer from a page
Sees: the answer of its button in the prompt, after what they had typed. The prompt has the keys, so Enter sends it.
Goes to: the prompt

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

# Every place

## Read any text about the accounts
Sees: the accounts together called "Combined usage", and never "pool".
Goes to: stays

# The usage line

## Read how the usage stands
Sees: one line below the prompt, with the week's combined usage, the pace, the next refill, and how many agents run. The pace shows how fast usage is spent right now, so it rises when more agents start. The line shows status and never says what to do. It has no icon, and the 5-hour limit appears nowhere.
Goes to: stays

## Read what is wrong with the accounts
Sees: how many accounts have the trouble, such as "1 account signed out", and never which ones. "Signed out" shows only when an account really is signed out.
Goes to: stays

## Work on while the connection is down
Sees: the last reading, with a warning beside it. Both recover by themselves once the connection is back.
Goes to: stays

# The accounts page

## Read when an account refills
Sees: the time left, in days. Under 2 days it also shows hours, and under a day it also shows minutes.
Goes to: stays

## Reset an account
Sees: Reset on every account that holds a reset, and on no other.
Goes to: stays

## Read a Codex account's usage
Sees: the same kind of usage a Claude account shows. oneclaude sends no requests to it.
Goes to: stays

## Open the browser dashboard
Sees: the dashboard, already signed in, and never a password box.
Goes to: the dashboard in the browser

# The usage table

## Choose a period
Sees: 90 days, 30 days, 7 days, yesterday, and today, with 30 days chosen at first.
Goes to: stays

## Split the usage
Sees: one row per account, model, agent type, project, or time. Time picks hours, days, or weeks to fit the period. There is no split by Skill.
Goes to: stays

# The log

## Read what happened
Sees: one plain sentence for each event.
Goes to: stays
