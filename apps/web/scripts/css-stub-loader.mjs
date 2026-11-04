// node:test only: component modules import CSS for the browser build, which node cannot parse.
// Returning an empty module lets DOM tests render those components while Vite keeps real CSS.
// Only plain CSS imports are stubbed; CSS Modules (`import styles from "./x.module.css"`) would
// need a named-export stub and are intentionally not supported by this test-only loader.
export async function resolve(specifier, context, nextResolve) {
  if (/\.css(?:\?.*)?$/.test(specifier)) {
    return { url: "data:text/javascript,export default {}", shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
