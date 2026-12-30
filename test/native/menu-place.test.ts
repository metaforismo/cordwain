import { test, expect } from "bun:test";
import { menuPlace } from "../../packages/cordwain/src/kit-native/menu-place";
for (const rtl of [false, true]) for (const top of [38,710]) for (const left of [18,342]) {
  test("safe corner " + [rtl, top, left], () => {
    const box = menuPlace({ left, top, width: 30, height: 40 }, { width: 500, height: 2000 },
      { left: 10, top: 30, width: 370, height: 730 }, {}, rtl);
    expect(box.left).toBe(18);
    expect(box.width).toBe(354);
    expect(box.top).toBeGreaterThanOrEqual(38);
    expect(box.top + box.maxHeight).toBeLessThanOrEqual(752);
    expect(box.side).toBe(top === 38 ? "bottom" : "top");
  });
}
