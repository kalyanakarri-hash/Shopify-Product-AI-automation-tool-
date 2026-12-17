# Task plan template

Fill every section from facts: the Slack thread, the attachment summary and live checks. Where something is not known, write "Not known yet: <what would settle it>". Never invent a number.

## Chat version (shown to the user first)

```
Task: <short name> (from <person>, <date and time>)
Thread: <link to the Slack message>
Priority: <asked order or deadline, in the requester's words; "not stated" if none>

What was asked
- <1 to 3 lines, in plain words>

What I found in the attachment
- <file name: sheets, rows, key columns, blanks, repeated keys, highlighted rows>
- <problems or doubts in the data, with counts>

Plan (AI time: how long the agent needs, not a person)
1. <step> (<skill or tool that does it>, about <n> min)
2. ...
Checks before and after (by the agent): <dry run, pilot of 3, read-back>

Human verification (people, not AI)
- <you>: <what to look at, e.g. dry-run result, pilot links, delist list> (<n> min)
- <QA person / requester>: <what they check on the live site> (<n> min, plus waiting)
Human effort: you <n> min, others <n> min

Need from others
- <person>: <what, for which SKUs / stores>

Risks and what I will not touch
- <e.g. live theme, prices, Active products, inventory>

Total effort: AI <low>-<high> min + human verification <low>-<high> min (you + others) = <low>-<high> min (about <h> h)
Waiting on others (not counted): <who, for what>
How sure: <firm / first guess and why>
Decision for you: <the one question>
```

## Thread version (posted only after the user says yes)

Shorter, for the requester, in plain words and no internal tool names:

```
Hi <requester>, I have picked this up. Plan:
1. <step>
2. <step>
Estimate: about <n> minutes of work once I start, after <what we wait for>. Need from you: <question or "nothing">.
I will start once this is confirmed. cc <user>
```

## Estimate rules
- Estimate **AI time**: how long the agent itself needs to run each step (reading, comparing, writing, running a skill), in minutes. Do not estimate how long a person would take by hand.
- **Total effort = AI working time + human verification effort**, in minutes (and about hours). Human verification is the user's own checks and approvals plus the QA or requester checks. Show the three parts (AI, you, others) and the total.
- Waiting on other people (images, answers, access, a reply) is elapsed time, not effort. List it, but do not count it in the total.
- Every plan must list what a person verifies: what to look at, who does it, and how long. A plan with no human verification section is incomplete.
- Give a range, and mark "first guess" when a key fact is not known yet (for example, where the code lives).
- Big writes (many SKUs) are slower because of the pilot of 3, the read-back and API limits; say so when it applies.
