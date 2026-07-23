import * as packageModule from "../src";

describe("package entry point", () => {
  it("can be imported successfully", () => {
    expect(packageModule).toBeDefined();
  });
});
