import { describe, expect, it } from "vitest";
import { MAX_INQUIRY_LETTERS, readInquiry } from "./inquiry";

describe("readInquiry", () => {
  it("takes a message with its kind", () => {
    expect(readInquiry("  버튼이 안 눌려요 \n", "기타")).toEqual({ message: "버튼이 안 눌려요", kind: "기타" });
  });

  it("takes no kind but ours", () => {
    expect(readInquiry("좋아요", "")).toBeNull();
    expect(readInquiry("좋아요", null)).toBeNull();
    expect(readInquiry("좋아요", "최종 발표")).toBeNull();
  });

  it("takes nothing empty, too long or not a text", () => {
    expect(readInquiry("   ", "기타")).toBeNull();
    expect(readInquiry("가".repeat(MAX_INQUIRY_LETTERS + 1), "기타")).toBeNull();
    expect(readInquiry(null, "기타")).toBeNull();
  });
});
