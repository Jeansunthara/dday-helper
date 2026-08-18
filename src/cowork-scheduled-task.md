# Cowork scheduled task — the analyst half of the pipeline

This is the prompt that runs on a schedule inside Claude Cowork. It is the
part that does the thinking; `FASH-DDay-AutoSender.gs` is the part that does
the delivering.

**Schedule:** hourly, 08:00–22:00, on campaign days.
**Output:** a Gmail draft with subject `[FASH D-Day Monitor] <period>`. The
draft is deliberately *not* sent by Cowork — Apps Script picks it up, mirrors
it to SeaTalk, then sends. That split means a human can kill a bad draft in
the 5-minute window before it goes out.

---

## Task prompt

> Read the live D-Day performance sheet (tab: hourly tracker). For the most
> recently completed hour, produce a Gmail draft addressed to the Fashion
> CM/DCM distribution list with subject `[FASH D-Day Monitor] <HH:MM>`.
>
> The draft must contain, in this order:
>
> 1. **Quick View** — 3–5 sentences of plain-language narrative. Lead with
>    whether the cluster is on, ahead of, or behind target-to-go, then the
>    single most important reason why. No metric recitation without a
>    "so what".
>
> 2. **In danger** — bullet list of any scope (seller type, sub-category, or
>    named key seller) where %RR < 90% or %TTG has dropped for two
>    consecutive hours. Each bullet states the number, the likely driver, and
>    the specific action owner.
>
> 3. **Outperforming** — same shape, for scopes above 110% RR. Include what is
>    replicable from them.
>
> 4. **Watch-outs** — anything that will become a problem in the next 2–3
>    hours if untouched (stock, voucher burn pace, flash sale slot gaps).
>
> 5. **MS Overall** — a pipe-syntax markdown table: Scope | D.D GMV | %TTG |
>    %RR | %MoM | %Total CIR. Rows: total cluster (bold), then each seller
>    type, then each sub-category. Prefix any cell with 🔴 where RR < 90% and
>    🟢 where RR > 110%.
>
> 6. **Key Seller Highlights** — longer per-seller table. HTML email only;
>    the Apps Script strips everything from this heading onward before
>    posting to chat.
>
> Use SeaTalk-compatible markdown throughout: `*bold*`, `* ` for bullets.
> Write the plain-text body as well as the HTML body — the plain-text body is
> what gets mirrored to chat.
>
> Rules: never invent a number. If a figure is missing from the sheet, write
> `TBU` rather than estimating. If the sheet has not refreshed since the last
> run, say so explicitly at the top and skip the danger/outperforming
> sections rather than repeating stale calls.

---

## Why a draft and not a send

Three reasons, in order of how much they mattered in practice:

1. **Reversibility.** A wrong number posted to a 60-person CM group at
   11am on D-Day costs more than a missed hour. The 5-minute draft window is
   a cheap undo.
2. **Separation of concerns.** Cowork is good at reading a messy sheet and
   writing judgement. Apps Script is good at running reliably every 5
   minutes against Gmail and a webhook. Neither does the other's job well.
3. **Auditability.** Every hourly call is a real Gmail message, so the whole
   day is reconstructable after the fact without extra logging.
