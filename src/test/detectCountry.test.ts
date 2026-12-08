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
  it("shows symbol, amount and currency code like distacart", () => {
    expect(formatMoney(790.24, "USD", 88)).toBe("$8.98 USD");
    expect(formatMoney(1150, "GBP", 115)).toBe("£10.00 GBP");
    expect(formatMoney(630, "CAD", 63)).toBe("$10.00 CAD");
    expect(formatMoney(570, "AUD", 57)).toBe("$10.00 AUD");
    expect(formatMoney(176000, "USD", 88)).toBe("$2,000.00 USD");
  });
});
