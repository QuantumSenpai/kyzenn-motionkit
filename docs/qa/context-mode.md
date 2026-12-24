```text
context-mode stats
────────────────────────────────────────────────────────────────────────────────

This session · 116 calls · 26m active
  145.2 KB became 47.9 KB: 97.3 KB kept out (67.0%)
  Without context-mode |████████████████████████████████████████|   145.2 KB
  With context-mode    |█████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░|    47.9 KB
  about 25K tokens kept out, 12% of a 200K window
  (at 4 bytes per token; a Claude context window is 200K tokens)

Last 7 days of use · 2026-12-18 to 2026-12-24
  12-24 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓    97.5 KB
  █ sandbox run  ▓ index + search  ▒ hook sent to sandbox  ░ hook cut down

By scope
  Scope                  Calls       Made       Sent   Kept out       %
  session                  116   145.2 KB    47.9 KB    97.3 KB   67.0% ████████
  project (all-time)       116   145.2 KB    47.9 KB    97.3 KB   67.0% ████████

By tool (this project)
  Tool                   Calls       Made       Sent   Kept out       %
  ctx_index + search         3    98.7 KB     1.2 KB    97.5 KB   98.8% ████████
  other (4 tools)          113    46.5 KB    46.7 KB        0 B    0.0%

Largest single outputs (made → sent to the chat)
  ctx_index                98.7 KB →        43 B
  ctx_execute               3.2 KB →      3.2 KB
  hook Bash                 2.5 KB →      2.5 KB

By agent (this project)
  Agent                  Calls       Made       Sent   Kept out       %
  codex                    116   145.2 KB    47.9 KB    97.3 KB   67.0% ████████

Kept in the session journal
  Journal                Session  Project
  Content indexed              1        1  █
  File edits                   0        0
  Issues kept                  1        1  █
  Your decisions               0        0
  Other tool calls           114      114  ████████████████████
  Your prompts                 1        1  █

  ctx_resume brings back your last task, files changed and open issues
  after a compact or a restart; ctx_search finds indexed content by words.

  Index and search     21 sources · 44 chunks · 98.7 KB · 2 ctx_search calls
  Database file        1.2 MB
  Sessions             1 · agents 1 · active days 1

https://contextmode.ai/engine?utm_source=ctx_stats&utm_medium=stats
github.com/mksglu/context-mode
```
