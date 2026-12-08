import { describe, expect, it } from "vitest";
import { detectCountry, formatMoney } from "@/contexts/DeliveryLocationContext";

describe("detectCountry", () => {
  it("maps timezones to US / UK / Canada / Australia", () => {
    expect(detectCountry("Europe/London", "en-US")).toBe("GB");
    expect(detectCountry("America/Toronto", "en-US")).toBe("CA");
    expect(detectCountry("America/Vancouver", "fr-CA")).toBe("CA");
    expect(detectCountry("America/New_York", "en-US")).toBe("US");
    expect(detectCountry("America/Los_Angeles", "en-CA")).toBe("US");
    expect(detectCountry("Australia/Sydney", "en-US")).toBe("AU");
    expect(detectCountry("Australia/Perth", "en-GB")).toBe("AU");
  });

  it("falls back to browser language, then US", () => {
    expect(detectCountry("Asia/Kolkata", "en-GB")).toBe("GB");
    expect(detectCountry("Asia/Kolkata", "en-CA")).toBe("CA");
    expect(detectCountry("Asia/Kolkata", "en-AU")).toBe("AU");
    expect(detectCountry("Asia/Kolkata", "hi-IN")).toBe("US");
  });
});

describe("formatMoney", () => {
  it("shows a USD store price in the shopping currency with symbol and code, like distacart", () => {
    expect(formatMoney(8.98, "USD", 1)).toBe("$8.98 USD");
    expect(formatMoney(10, "GBP", 0.79)).toBe("£7.90 GBP");
    expect(formatMoney(10, "CAD", 1.38)).toBe("$13.80 CAD");
    expect(formatMoney(10, "AUD", 1.53)).toBe("$15.30 AUD");
    expect(formatMoney(2000, "USD", 1)).toBe("$2,000.00 USD");
  });
});
