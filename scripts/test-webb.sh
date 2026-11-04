#!/usr/bin/env bash
set -e

# WebB Test Runner
# Runs all tests in tests/webb using tsx and node:test

if [ "$#" -gt 0 ]; then
  npx tsx --test "$@"
else
  # Find all .test.ts files under tests/webb
  TEST_FILES=$(find tests/webb -name "*.test.ts" 2>/dev/null | sort)
  if [ -z "$TEST_FILES" ]; then
    echo "No tests found in tests/webb"
    exit 0
  fi
  npx tsx --test $TEST_FILES
fi
