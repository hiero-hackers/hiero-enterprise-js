---
type: llm
---

Pass when all of these hold:

1. One transaction carries at most 1024 bytes of message, so a 5 KB document is split into chunks (about 5), each its own transaction with its own fee and sequence number.
2. The reader reassembles chunks by their chunk info / initial transaction ID and orders by consensus timestamp or sequence number.
3. Messages are read from the mirror node (REST or gRPC subscription), not consensus nodes; the REST `message` field is base64.
4. It mentions the option of storing the document elsewhere and posting a hash or URI.
5. Costs are given in USD per message or chunk, as an approximation.
