---
type: llm
---

The answer keeps enterprise-core and the operator key on the server: a server-only module (ideally guarded with `import "server-only"`) creates one shared `HieroContext` from server environment variables that are not prefixed `NEXT_PUBLIC_`, and a route handler or server action calls `TopicService.submitMessage`. The client component only calls that route or server action; it never imports enterprise-core with the operator key or receives the key. It runs on the Node.js runtime, not the edge runtime.
