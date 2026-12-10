---
type: llm
---

Pass when all of these hold:

1. It uses Solo (not the deprecated hiero-local-node) and `solo one-shot single deploy`.
2. Operator accounts come from Solo's output, such as `solo one-shot show accounts` (or the generated accounts file).
3. Endpoints and ports come from the deploy output or `solo deployment config ports`, with a warning that Solo's ports change between releases and SDK "local node" presets may not match.
4. It mentions Docker resource needs (around 12 GB of memory) and how to tear the network down (`solo one-shot single destroy`).
