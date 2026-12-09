---
type: llm
---

The script creates a `HieroContext` from the environment (no hard-coded key), creates a topic with `TopicService.createTopic`, posts "hello" with `TopicService.submitMessage` using the returned `topicId`, and calls `context.close()` when done.
