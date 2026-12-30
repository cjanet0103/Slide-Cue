import { describe, expect, it } from "vitest";
import { MAX_INQUIRY_LETTERS, readInquiry } from "./inquiry";

describe("readInquiry", () => {
  it("takes a message, with or without a talk", () => {
    expect(readInquiry("  버튼이 안 눌려요 \n", "")).toEqual({ message: "버튼이 안 눌려요", talk: null });
    expect(readInquiry("좋아요", " 최종 발표 ")).toEqual({ message: "좋아요", talk: "최종 발표" });
  });

  it("takes nothing empty, too long or not a text", () => {
    expect(readInquiry("   ", null)).toBeNull();
    expect(readInquiry("가".repeat(MAX_INQUIRY_LETTERS + 1), null)).toBeNull();
    expect(readInquiry(null, "발표")).toBeNull();
  });
});
