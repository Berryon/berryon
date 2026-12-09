import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "@/lib/routes";
import RootRedirect from "./root-redirect";

test("the open-source root replaces itself with the app home", () => {
  const element = RootRedirect();
  assert.equal(element.props.to, ROUTES.HOME);
  assert.equal(element.props.replace, true);
});
