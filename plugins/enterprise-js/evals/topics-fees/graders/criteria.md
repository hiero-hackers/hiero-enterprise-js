---
type: llm
---

Pass when all of these hold:

1. It creates the topic with core's `TopicService.createTopic`, with `customFees` holding a `CustomFixedFee` of 1 HBAR and a fee collector, and a `feeScheduleKey`.
2. It submits with `submitMessage` and `customFeeLimits` holding a `CustomFeeLimit` of 2 HBAR for the sending account.
3. The other account pays and signs: either a second `HieroContext` configured with that account as operator, or `payer` set to that account with its key in `additionalSigners`.
4. It does not build the SDK's `TopicCreateTransaction` or `TopicMessageSubmitTransaction` directly.
