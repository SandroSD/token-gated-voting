---
description: List and write failure-case tests for an instruction
argument-hint: <instruction_name>
disable-model-invocation: true
---

For the instruction `$ARGUMENTS`: enumerate every failure case (wrong signer, wrong mint, wrong state, time window, zero amount, overflow, duplicate action, lock still active, wrong account owner). Check which ones already have tests in `tests/`, then write the missing ones. Each test asserts the specific error. Report the matrix as a table: case, expected error, test file, status.
