"use client";

import { useLayoutEffect } from "react";
import { useEffect, useRef, useState } from "react";
import { adminMockKey, WEBB_ADMIN_MOCK_UPDATED } from "../webb-admin-mock-store";
import { readMockValue, writeMockValue } from "../mock-storage";
import { isAdminSolution, isAdminAttempt } from "./mock-validation";
import { isWebbLiveMode } from "../webb-runtime-mode.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function matchesSampleObject(item: unknown, sample: Record<string, unknown>): boolean {
  if (!isRecord(item)) return false;
  if ("id" in sample && typeof sample.id === "string") {
    if (typeof item.id !== "string") return false;
  }
  if ("ref" in sample && typeof sample.ref === "string") {
    if (typeof item.ref !== "string" || typeof item.status !== "string") return false;
  }
  if ("time" in sample && "action" in sample && "target" in sample) {
    if (
      typeof item.time !== "string" ||
      typeof item.actor !== "string" ||
      typeof item.action !== "string" ||
      typeof item.target !== "string"
    ) {
      return false;
    }
  }
  if ("responseType" in sample && "maxScore" in sample) {
    if (
      !["single", "multiple", "linked"].includes(String(item.responseType)) ||
      typeof item.maxScore !== "number" ||
      !Number.isFinite(item.maxScore) ||
      typeof item.partialScore !== "number" ||
      !Number.isFinite(item.partialScore)
    ) {
      return false;
    }
  }
  if ("questionNumber" in sample && "partId" in sample && "responseType" in sample) {
    if (
      typeof item.id !== "string" ||
      !Number.isInteger(item.questionNumber) ||
      typeof item.partId !== "string" ||
      !["single", "weighted", "multiple", "linked"].includes(String(item.responseType))
    ) {
      return false;
    }
  }
  return true;
}

function hasExpectedMockShape(value: unknown, seed: unknown): boolean {
  if (Array.isArray(seed)) {
    if (!Array.isArray(value)) return false;
    const sample = seed[0];
    if (typeof sample === "string") return value.every((item) => typeof item === "string");
    if (isRecord(sample)) {
      return value.every((item) => matchesSampleObject(item, sample));
    }
    return true;
  }
  if (isRecord(seed)) {
    if (!isRecord(value)) return false;
    const seedEntries = Object.entries(seed);
    if (seedEntries.length > 0 && seedEntries.every(([, v]) => isRecord(v))) {
      return Object.values(value).every((roleValue) => isRecord(roleValue));
    }
    if (seedEntries.length > 0 && seedEntries.every(([, v]) => typeof v === "boolean")) {
      return Object.values(value).every((flag) => typeof flag === "boolean");
    }
    return true;
  }
  return typeof value === typeof seed;
}

/** Browser-backed state for Webb Admin's presentation fixtures. */
export function useAdminMockData<T>(
  key: string,
  seed: T,
  normalize?: (value: T) => T,
  options?: { livePolicy?: "empty" | "ephemeral"; liveValue?: T },
) {
  const isLive = isWebbLiveMode();
  const livePolicy = options?.livePolicy;
  const businessFixtureKeys = new Set([
    "products", "exam-sets", "orders", "students", "tickets", "attempts", "admins", "logs",
    "webhooks", "exam-section-settings", "trial-exam-section-settings", "exam-documents", "role-permissions",
  ]);
  const liveWithoutMockStorage = isLive && (businessFixtureKeys.has(key) || livePolicy === "empty" || livePolicy === "ephemeral");
  const liveInitialValue = () => businessFixtureKeys.has(key)
    ? (Array.isArray(seed) ? [] : typeof seed === "boolean" ? false : {}) as T
    : options?.liveValue ?? ([] as unknown as T);
  const [value, setValue] = useState(
    liveWithoutMockStorage ? liveInitialValue() : seed,
  );
  const valueRef = useRef(value);
  const seedRef = useRef(seed);
  const normalizeRef = useRef(normalize);
  useLayoutEffect(() => { seedRef.current = seed; }, [seed]);
  useLayoutEffect(() => { normalizeRef.current = normalize; }, [normalize]);
  const [loadedKey, setLoadedKey] = useState(
    liveWithoutMockStorage ? key : "",
  );
  const prevKeyRef = useRef(key);
  useEffect(() => {
    const refresh = () => {
      if (liveWithoutMockStorage) {
        if (prevKeyRef.current !== key) {
          prevKeyRef.current = key;
          const initial = liveInitialValue();
          valueRef.current = initial;
          setValue(initial);
          setLoadedKey(key);
        }
        return;
      }
      prevKeyRef.current = key;
      try {
        const raw = readMockValue<unknown>(adminMockKey(key), null);
        if (raw !== null) {
          if (!hasExpectedMockShape(raw, seedRef.current) || (key === "mock-solutions" && (!Array.isArray(raw) || !raw.every(isAdminSolution))) || (key === "attempts" && (!Array.isArray(raw) || !raw.every(isAdminAttempt)))) {
            throw new TypeError(`Invalid Webb Admin mock data: ${key}`);
          }
          const parsed = normalizeRef.current
            ? normalizeRef.current(raw as T)
            : raw as T;
          valueRef.current = parsed;
          setValue(parsed);
        } else {
          const currentSeed = seedRef.current;
          const initial = normalizeRef.current
            ? normalizeRef.current(currentSeed)
            : currentSeed;
          valueRef.current = initial;
          setValue(initial);
        }
      } catch {
        const currentSeed = seedRef.current;
        const initial = normalizeRef.current
          ? normalizeRef.current(currentSeed)
          : currentSeed;
        valueRef.current = initial;
        setValue(initial);
      } finally {
        setLoadedKey(key);
      }
    };
    refresh();
    if (liveWithoutMockStorage || (isLive && livePolicy === "empty")) {
      return () => undefined;
    }
    window.addEventListener("storage", refresh);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);
    };
  }, [key, isLive, livePolicy, liveWithoutMockStorage]);
  const update = (next: T | ((current: T) => T)) => {
    const updated =
      typeof next === "function"
        ? (next as (current: T) => T)(valueRef.current)
        : next;
    if (isLive && livePolicy === "empty") return;
    valueRef.current = updated;
    setValue(updated);
    if (!isLive) {
      writeMockValue(adminMockKey(key), updated);
      window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
    }
  };
  return [value, update, loadedKey === key] as const;
}
