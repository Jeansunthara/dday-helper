# D-Day Helper

**Automated hourly performance monitoring for the Fashion cluster, delivered to Gmail and SeaTalk without anyone in the room.**

🔗 **Live demo / write-up:** https://jeansunthara.github.io/dday-helper/

---

## The problem

D-Day is won or lost in hours, not at the recap. A seller type falling 15 points behind
target-to-go at 10am is recoverable; discovered at 6pm it is not. But somebody has to
notice — which means somebody sits with the tracker sheet from 08:00 to 22:00, re-reading
the same tabs every hour, while the rest of the team waits on them to say something.

## What it does

Every hour on a campaign day, D-Day Helper:

1. Reads the live D-Day tracker sheet.
2. Writes the analysis — Quick View, In danger, Outperforming, Watch-outs, and the
   MS Overall table. Not a metric dump: each call states the number, the likely driver,
   and the action owner.
3. Delivers it to the CM/DCM mailing list by email **and** mirrors the action-relevant
   part into the Fashion D-Day SeaTalk group as a native markdown table.

It self-arms on any N.N date (1.1, 2.2 … 12.12) and stays silent otherwise. Retargeting
from 6.6 to 7.7 to 8.8 required zero configuration changes.

## Architecture

```
┌──────────────────────┐   hourly, 08:00–22:00
│ Claude Cowork        │   reads live sheet, writes the analysis
│ scheduled task       │
└──────────┬───────────┘
           │ leaves an UNSENT Gmail draft
           │ subject: [FASH D-Day Monitor] <period>
           ▼
┌──────────────────────┐   every 5 min, time-driven trigger
│ Google Apps Script   │   month == date ? proceed : sleep
│ FASH-DDay-AutoSender │
└──────┬────────┬──────┘
       │        │
       ▼        ▼
  SeaTalk    Gmail send
  webhook    to CM/DCM list
  (truncated  (full report,
   at "Key     incl. per-seller
   Seller      table)
   Highlights")
```

## Why it is built this way

**Draft, then send.** Cowork never sends anything itself. It leaves a draft; Apps Script
forwards it within five minutes. That five-minute window is a cheap undo — a wrong number
posted to a sixty-person CM group at 11am on D-Day costs more than a missed hour does.

**Separation of concerns.** Cowork is good at reading a messy sheet and writing judgement.
Apps Script is good at running reliably every five minutes against Gmail and a webhook.
Neither does the other's job well.

**Chat gets less than email.** `extractSeaTalkContent()` truncates at
*Key Seller Highlights*. The long per-seller table stays in the inbox where it is readable;
chat gets only what prompts action in the next hour.

**Text tables, not screenshots.** The first version rendered the overall table to a PNG via
matplotlib because SeaTalk text messages could not do tables. SeaTalk 3.67 shipped markdown
table support and that whole path was deleted — text is searchable, copyable, and readable
on a phone. `src/render_overall.py` is kept in the repo as a record of the superseded
approach.

**Never invent a number.** Missing figures render as `TBU`. A monitor that estimates once
is a monitor nobody trusts again.

**Auditability.** Every hourly call is a real Gmail message, so the whole campaign day is
reconstructable after the fact with no extra logging.

## Repo contents

```
index.html                     demo / write-up page (GitHub Pages)
src/FASH-DDay-AutoSender.gs    Apps Script: draft detection, SeaTalk webhook,
                               D-Day self-arming trigger
src/cowork-scheduled-task.md   the hourly analyst prompt and its design notes
src/render_overall.py          legacy matplotlib table renderer (superseded)
```

## Setup

1. Paste `src/FASH-DDay-AutoSender.gs` into a Google Apps Script project.
2. **Project Settings → Script Properties**, add:
   - `SEATALK_WEBHOOK_URL` — the SeaTalk System Account webhook for the target group
   - `SHEET_URL` — link to the live tracker, appended to every chat post
3. Run `testSeaTalk` from the editor to verify text + table posting.
4. Run `dryRun` to confirm subject matching without sending anything.
5. **Triggers → Add trigger**: `sendDDayDrafts`, time-driven, every 5 minutes.
6. Set `RESTRICT_TO_DDAY = false` temporarily if you want to test off a campaign date.
7. Create the hourly Cowork scheduled task using the prompt in
   `src/cowork-scheduled-task.md`.

## Stack

Google Apps Script · Gmail API · SeaTalk webhooks · Claude Cowork scheduled tasks ·
Python / matplotlib (legacy path). Everything runs on infrastructure the team already had —
no new services, no new spend, no ops.

## Note on data

This is a sanitised copy published for a work-sharing submission. All figures in
`index.html` and in the code samples are illustrative. The live sheet ID and SeaTalk
webhook URL are supplied at runtime via Script Properties and are not committed.

---

Built by **Jean Sunthara** — Fashion Cluster, Shopee TH.
