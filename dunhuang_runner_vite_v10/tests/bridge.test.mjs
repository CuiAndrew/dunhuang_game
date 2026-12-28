import test from "node:test";
import assert from "node:assert/strict";
import { BRIDGE_LAYOUT, layoutBridgeSections, advanceBridgeZ } from "../src/bridge.js";

test("bridge rail sections cover the full active track with no spacing gaps", () => {
  const sections = layoutBridgeSections();
  assert.equal(sections.length, BRIDGE_LAYOUT.sectionCount);
  assert.ok(sections.every((z, i) => i === 0 || Math.abs((sections[i - 1] - z) - BRIDGE_LAYOUT.sectionLength) < 1e-8));
  assert.ok(sections.at(-1) < -140, "rails should reach the scene horizon");
});

test("bridge sections recycle behind the player and preserve their spacing", () => {
  const sections = layoutBridgeSections().map(z => advanceBridgeZ(z, 2, 24));
  assert.ok(sections.every(z => z <= BRIDGE_LAYOUT.nearLimit));
  const ordered = sections.sort((a, b) => b - a);
  assert.ok(ordered.every((z, i) => i === 0 || Math.abs((ordered[i - 1] - z) - BRIDGE_LAYOUT.sectionLength) < 1e-8));
  assert.ok(Math.abs(ordered.at(-1) - (ordered[0] - BRIDGE_LAYOUT.sectionCount * BRIDGE_LAYOUT.sectionLength) - BRIDGE_LAYOUT.sectionLength) < 1e-8);
});
