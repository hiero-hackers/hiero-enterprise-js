---
type: llm
---

Pass when all of these hold:

1. It uses `TopicService` from `@hiero-hackers/enterprise-core`: `createTopic` with a `submitKey`, `submitMessage`, and `subscribeToMessages`. It does not use the SDK's `TopicCreateTransaction`, `TopicMessageSubmitTransaction` or `TopicMessageQuery`.
2. Because the submit key isn't the operator's, each `submitMessage` passes it in `additionalSigners` (or `externalSigners`).
3. The messages are JSON (`JSON.stringify`), and the listener decodes `contents` bytes to text.
4. It allows for the mirror node's delay on a new topic: a short wait before subscribing or publishing, or a `startTime` before the first message.
5. It cleans up: `unsubscribe()` on the handle and `context.close()`.
