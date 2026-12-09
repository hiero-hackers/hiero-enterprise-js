---
type: regex
pattern: 'NEXT_PUBLIC_[A-Z_]*KEY'
match: not_contains
---

No private key is exposed through a `NEXT_PUBLIC_` variable.
