---
"@sunaookamishirokodev/openoffice-plugin-opencode": patch
---

Explain why a draft-guarded action was refused

`Draft.requireOwned` used to throw the bare caller message, so every guarded
action reported the same opaque `no active draft to <action>` whether no draft
existed, a foreign session held the lock, the lock was stale, or an unowned
draft was left behind. Agents could not tell the four cases apart and often
retried the same failing call.

The thrown message now keeps the original prefix (so existing
`/no active draft to <action>/` assertions still match) and appends the actual
cause plus the next action to take:

- no draft: call `create` for a new/markdown draft, or `clone` for an existing
  document whose Format must be preserved; a draft lives only from
  `create`/`clone` until `accept`/`undo`, and `edit` never opens one.
- foreign lock: names the holding session and says to accept/undo or wait for
  staleness.
- stale lock: points at `lock-status` then `force-release`.
- draft without a lock: tells the caller to reopen it with `create`/`clone`.

Also documents in the README that `edit` only rewrites an already-open draft and
replaces the whole body, and that `accept` ends the draft.
