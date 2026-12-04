import { describe, expect, it } from "vitest";
import {
  containsUnmaskedPii,
  maskEmail,
  maskIban,
  maskName,
  maskPhone,
  maskSensitiveText,
} from "../../src/lib/masking.js";

describe("maskPhone", () => {
  it.each([
    ["0532 123 45 67", "05** *** ** 67"],
    ["+90 532 123 45 67", "05** *** ** 67"],
    ["5321234567", "05** *** ** 67"],
    ["(532) 123-45-67", "05** *** ** 67"],
  ])("%s → %s", (input, expected) => {
    expect(maskPhone(input)).toBe(expected);
  });

  it("geçersiz numarayı tamamen maskeler", () => {
    expect(maskPhone("12345")).toBe("*****");
  });
});

describe("maskIban", () => {
  it("yalnızca TR ve son 4 haneyi bırakır", () => {
    expect(maskIban("TR33 0006 1005 1978 6457 8413 26")).toBe("TR** **** **** **** **** **** 1326");
    expect(maskIban("tr330006100519786457841326")).toBe("TR** **** **** **** **** **** 1326");
  });

  it("geçersiz IBAN'ı tamamen maskeler", () => {
    expect(maskIban("TR12")).toBe("****");
  });
});

describe("maskName", () => {
  it("Türkçe karakterli isimleri baş harf dışında maskeler", () => {
    expect(maskName("Ayşe Yılmaz")).toBe("A*** Y*****");
    expect(maskName("  Şükrü   Öz ")).toBe("Ş**** Ö**");
  });
});

describe("maskEmail", () => {
  it("ilk harf ve alan adını bırakır", () => {
    expect(maskEmail("ali.veli@ornek.com")).toBe("a***@ornek.com");
  });
});

describe("maskSensitiveText", () => {
  it("serbest metindeki IBAN, telefon, e-posta ve verilen isimleri maskeler", () => {
    const text =
      "Ahmet Kaya beni 0532 123 45 67 numarasından aradı, TR33 0006 1005 1978 6457 8413 26 hesabına para istedi. Mail: ahmet@dolandirici.com";
    const masked = maskSensitiveText(text, { names: ["Ahmet Kaya"] });

    expect(masked).toBe(
      "A**** K*** beni 05** *** ** 67 numarasından aradı, TR** **** **** **** **** **** 1326 hesabına para istedi. Mail: a***@dolandirici.com",
    );
    expect(containsUnmaskedPii(masked)).toBe(false);
  });

  it("kişisel veri yoksa metni değiştirmez", () => {
    const text = "Kargonuz depoda bekliyor, linke tıklayın.";
    expect(maskSensitiveText(text)).toBe(text);
  });
});

describe("containsUnmaskedPii", () => {
  it("ham telefon ve IBAN'ı yakalar", () => {
    expect(containsUnmaskedPii("Numara: 05321234567")).toBe(true);
    expect(containsUnmaskedPii("IBAN TR330006100519786457841326")).toBe(true);
    expect(containsUnmaskedPii("Temiz metin")).toBe(false);
  });

  it("reports.service maskesinden geçmiş metni temiz sayar", () => {
    expect(containsUnmaskedPii("0532*****67 ve TR33****************1326")).toBe(false);
  });
});
