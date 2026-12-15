import test from "node:test";
import assert from "node:assert/strict";
import { isNeutralText, isThematicallyRelevant, nextFailCount, titleKey, courtReady } from "./auto-rules.mjs";

test("Wertungen und Vorwürfe sind nicht neutral", () => {
  assert.equal(isNeutralText("Kritisch: direkte Anleitung"), false);
  assert.equal(isNeutralText("Die Kanzlei handelt strafbar"), false);
  assert.equal(isNeutralText("Bericht über das Wechselmodell"), true);
});

test("Umgang im Familienrecht ist relevant", () => {
  assert.equal(isThematicallyRelevant("Umgang nach der Trennung", "Familienrecht und das Kind", "https://example.de/umgang"), true);
  assert.equal(isThematicallyRelevant("Kuchenrezept", "Mehl und Zucker", "https://example.de/kuchen"), false);
});

test("tote Links zählen nur bei klaren Ausfällen", () => {
  assert.equal(nextFailCount(0, 200), 0);
  assert.equal(nextFailCount(0, 404), 1);
  assert.equal(nextFailCount(1, 404), 2);
  assert.equal(nextFailCount(1, 403), 1);
});

test("Duplikat über Domain und Titel", () => {
  assert.equal(titleKey("Example.de", "Das  Wechselmodell"), titleKey("example.de", "das wechselmodell"));
});

test("Gericht ohne Aktenzeichen wird nicht aufgenommen", () => {
  assert.equal(courtReady({ relevant: true, court: "BGH", date: "2017-02-01", summary: "Umgang." }), false);
});
