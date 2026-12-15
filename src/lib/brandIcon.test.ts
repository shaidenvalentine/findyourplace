import { expect, it } from "vitest";
import sharp from "sharp";
import appleIcon from "@/app/apple-icon";
import icon from "@/app/icon";
import { GET } from "@/app/api/icon/route";

it.each([64, 180, 192, 512])("renders an opaque, centered icon at %i px", async size => {
  const response = size === 64 ? icon() : size === 180 ? appleIcon()
    : await GET(new Request("https://example.org/api/icon?size=" + size));
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([size, size]);
  let top = size, bottom = 0, invalid = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const edge = !x || !y || x === size - 1 || y === size - 1;
      if (data[i+3] !== 255 || (edge && Math.max(data[i], data[i+1], data[i+2]) > 60)) invalid++;
      if (data[i+1] > 100) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  expect(invalid).toBe(0);
  expect(bottom - top + 1).toBeGreaterThan(size * 0.63);
  expect(Math.abs(top + bottom + 1 - size)).toBeLessThanOrEqual(2);
});
