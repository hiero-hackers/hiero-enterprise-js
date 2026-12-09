---
type: llm
---

Pass when all of these hold:

1. It submits with core's `TopicService.submitMessage`, building a message of about 5 KB, and may set `maxChunks` or `chunkSize`.
2. It says that core splits the message into chunks itself and that `submitMessage` returns only the first chunk's receipt.
3. It verifies the chunks without per-chunk receipts from core: by reading the messages from the mirror node (`TopicRepository`, `chunkInfo`) or a subscription. If it uses the SDK's `executeAll` at all, it says plainly that core doesn't offer per-chunk receipts and why it falls back.
4. It doesn't invent options or methods core doesn't have, such as an `executeAll` on `TopicService`.
