import { installDomTestGlobals } from "../src/lib/dom-test-setup.ts";

// Pre-install a shared happy-dom window before any test or @testing-library module evaluates.
installDomTestGlobals();
