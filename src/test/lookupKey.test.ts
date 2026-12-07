import { describe, expect, it } from "vitest";
import { lookupKey } from "@/components/location/PostcodeForm";

describe("lookupKey", () => {
  it("accepts each country's format", () => {
    expect(lookupKey("US", "10001")).toBe("10001");
    expect(lookupKey("US", "10001-1234")).toBe("10001");
    expect(lookupKey("AU", "2000")).toBe("2000");
    expect(lookupKey("CA", "m5v 3l9")).toBe("M5V");
    expect(lookupKey("CA", "M5V")).toBe("M5V");
    expect(lookupKey("GB", "sw1a 1aa")).toBe("SW1A");
    expect(lookupKey("GB", "M1 1AE")).toBe("M1");
  });

  it("rejects the wrong format", () => {
    expect(lookupKey("US", "1000")).toBeNull();
    expect(lookupKey("AU", "20000")).toBeNull();
    expect(lookupKey("CA", "12345")).toBeNull();
    expect(lookupKey("GB", "110001")).toBeNull();
  });
});
