import test from "node:test";
import assert from "node:assert/strict";
import { describeCourtDecision, parseCourtHeading } from "./court.mjs";

const frankfurt = "OLG Frankfurt am Main, Beschluss vom 29.09.2022 - 6 UF 103/22. Verzieht die umgangsberechtigte Mutter ins Ausland und weigert diese sich, ihr Umgangsrecht am gewöhnlichen Aufenthaltsort des Kindes wahrzunehmen, kann das Familiengericht von der Regelung des Umgangs absehen. Tenor Der angefochtene Beschluss wird abgeändert.";

test("liest Gericht, Datum und Aktenzeichen", () => {
  const parsed = parseCourtHeading("BGH, Beschluss vom 01.02.2017 - XII ZB 601/15");
  assert.equal(parsed.court, "BGH");
  assert.equal(parsed.date, "2017-02-01");
  assert.equal(parsed.aktenzeichen, "XII ZB 601/15");
});

test("fasst eine Umgangsentscheidung neutral", () => {
  const result = describeCourtDecision(frankfurt);
  assert.equal(result.relevant, true);
  assert.equal(result.aktenzeichen, "6 UF 103/22");
  assert.match(result.summary, /Umgang/);
  assert.equal(result.summary.includes("......"), false);
});

test("lässt themenfremde Texte weg", () => {
  const result = describeCourtDecision("AG München, Beschluss vom 02.03.2024 - 12 C 4/24. Die Miete ist zu zahlen. Tenor Die Klage wird abgewiesen.");
  assert.equal(result.relevant, false);
});
