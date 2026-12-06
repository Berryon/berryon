import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { type Expression, type Program, parseSync, type Statement, Visitor } from "oxc-parser";

function unwrapExpression(expression: Expression): Expression {
  switch (expression.type) {
    case "ParenthesizedExpression":
    case "TSAsExpression":
    case "TSTypeAssertion":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
      return unwrapExpression(expression.expression);
    default:
      return expression;
  }
}

function getCallbackFromInitializer(initializer: Expression) {
  const expression = unwrapExpression(initializer);
  if (expression.type === "ArrowFunctionExpression" || expression.type === "FunctionExpression") {
    return expression;
  }
  if (expression.type !== "CallExpression") return undefined;
  const callee = unwrapExpression(expression.callee);
  const isUseCallback =
    (callee.type === "Identifier" && callee.name === "useCallback") ||
    (callee.type === "MemberExpression" &&
      !callee.computed &&
      callee.property.type === "Identifier" &&
      callee.property.name === "useCallback");
  const argument = expression.arguments[0];
  if (!isUseCallback || !argument || argument.type === "SpreadElement") return undefined;
  const callback = unwrapExpression(argument);
  return callback.type === "ArrowFunctionExpression" || callback.type === "FunctionExpression"
    ? callback
    : undefined;
}

function findCallbackInStatements(statements: Statement[], name: string) {
  for (const statement of statements) {
    if (statement.type === "FunctionDeclaration" && statement.id?.name === name) return statement;
    if (statement.type !== "VariableDeclaration") continue;
    for (const declaration of statement.declarations) {
      if (declaration.id.type !== "Identifier" || declaration.id.name !== name) continue;
      return declaration.init ? (getCallbackFromInitializer(declaration.init) ?? null) : null;
    }
  }
  return undefined;
}

function assertComponentOpensSettingsTab(
  sourceFile: Program,
  componentName: string,
  settingsTab: "billing" | "referral",
) {
  const scopes: Statement[][] = [];
  const callbacks: { name: string; scopes: Statement[][] }[] = [];
  const settingsCalls: number[] = [];
  new Visitor({
    Program(node) {
      scopes.push(node.body);
    },
    "Program:exit"() {
      scopes.pop();
    },
    BlockStatement(node) {
      scopes.push(node.body);
    },
    "BlockStatement:exit"() {
      scopes.pop();
    },
    CallExpression(node) {
      if (
        node.callee.type !== "Identifier" ||
        node.callee.name !== "openSettingsModal" ||
        node.arguments.length !== 1
      )
        return;
      const argument = node.arguments[0];
      let value: unknown;
      if (argument.type === "Literal") value = argument.value;
      if (argument.type === "TemplateLiteral" && argument.expressions.length === 0) {
        value = argument.quasis[0]?.value.cooked;
      }
      if (value === settingsTab) settingsCalls.push(node.start);
    },
    JSXOpeningElement(node) {
      if (node.name.type !== "JSXIdentifier" || node.name.name !== componentName) return;
      const attribute = node.attributes.find(
        (property) =>
          property.type === "JSXAttribute" &&
          property.name.type === "JSXIdentifier" &&
          property.name.name === "onOpen",
      );
      assert.ok(attribute?.type === "JSXAttribute", `${componentName} must receive onOpen`);
      assert.ok(
        attribute.value?.type === "JSXExpressionContainer",
        `${componentName} onOpen must use a JSX expression`,
      );
      assert.notEqual(attribute.value.expression.type, "JSXEmptyExpression");
      const expression = unwrapExpression(attribute.value.expression as Expression);
      assert.ok(
        expression.type === "Identifier",
        `${componentName} onOpen must reference a named callback`,
      );
      callbacks.push({ name: expression.name, scopes: [...scopes].reverse() });
    },
  }).visit(sourceFile);
  assert.ok(callbacks.length > 0, `AppSidebar must render ${componentName}`);
  for (const { name, scopes } of callbacks) {
    const callback = scopes
      .map((scope) => findCallbackInStatements(scope, name))
      .find((value) => value !== undefined);
    assert.ok(callback?.body, `Unable to resolve onOpen callback ${name}`);
    const { start, end } = callback.body;
    assert.ok(
      settingsCalls.some((position) => position >= start && position < end),
      `${componentName} onOpen callback ${name} must open ${settingsTab}`,
    );
  }
}

function parseSidebar(source: string) {
  const parsed = parseSync("app-sidebar.tsx", source);
  assert.deepEqual(parsed.errors, []);
  return parsed.program;
}

test("sidebar callback check preserves scopes and rejects incorrect wiring", () => {
  for (const callback of [
    'const open = () => openSettingsModal("billing");',
    "const open = React.useCallback(() => openSettingsModal(`billing`), []);",
    'function open() { openSettingsModal("billing"); }',
  ]) {
    const source = `${callback} function Sidebar() { return <SidebarCommerceCard onOpen={open} />; }`;
    assertComponentOpensSettingsTab(parseSidebar(source), "SidebarCommerceCard", "billing");
    assert.throws(() =>
      assertComponentOpensSettingsTab(parseSidebar(source), "SidebarCommerceCard", "referral"),
    );
  }
  assert.throws(() =>
    assertComponentOpensSettingsTab(
      parseSidebar(`
    const open = () => openSettingsModal("billing");
    function Sidebar() { const open = unrelated; return <SidebarCommerceCard onOpen={open} />; }
  `),
      "SidebarCommerceCard",
      "billing",
    ),
  );
});

test("app layout shell avoids backdrop blur classes", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    resolve(appRoot, "components/layout/app-header.tsx"),
    resolve(appRoot, "components/layout/app-sidebar.tsx"),
    resolve(appRoot, "components/ui/dropdown-menu.tsx"),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(
      /backdrop-blur(?:-[a-z0-9]+)?/.test(source),
      false,
      `backdrop blur class found in ${file}`,
    );
  }
});

test("app sidebar account menu exposes the localized community entry", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const accountMenuSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-account-menu.tsx"),
    "utf8",
  );

  assert.match(accountMenuSource, /getCommunityLink/);
  assert.match(accountMenuSource, /t\("sidebar\.community"\)/);

  const communityAnchor = accountMenuSource.match(
    /<a\b(?=[^>]*href=\{communityLink\.href\})[^>]*>/,
  );
  assert.ok(communityAnchor, "communityLink.href must be rendered by an anchor");
  assert.match(communityAnchor[0], /target="_blank"/);
  assert.match(communityAnchor[0], /rel="noopener noreferrer"/);
});

test("app sidebar links assets to the full asset library page", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.assets"\)/);
  assert.match(sidebarSource, /href: ROUTES\.ASSETS/);
  assert.doesNotMatch(sidebarSource, /isAssetLibraryOpen/);
});

test("app sidebar exposes moodboards as a standalone workspace entry", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.moodboards"\)/);
  assert.match(sidebarSource, /href: ROUTES\.MOODBOARDS/);
});

test("app sidebar links to explore inside the main workspace", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.explore"\)/);
  assert.match(sidebarSource, /href: ROUTES\.EXPLORE/);
});

test("app sidebar links product updates to the marketing apex", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /MARKETING_CHANGELOG_URL = siteUrl\("\/changelog"\)/);
  assert.match(
    sidebarSource,
    /SELF_HOST_CHANGELOG_URL = "https:\/\/github\.com\/Berryon\/berryon\/releases"/,
  );
  assert.match(
    sidebarSource,
    /href: selfHostMode \? SELF_HOST_CHANGELOG_URL : MARKETING_CHANGELOG_URL/,
  );
  assert.match(sidebarSource, /external: true/);
  assert.equal(sidebarSource.match(/target="_blank"/g)?.length, 2);
  assert.equal(sidebarSource.match(/rel="noopener noreferrer"/g)?.length, 2);
  assert.doesNotMatch(sidebarSource, /useChangelogUnread/);
  assert.doesNotMatch(sidebarSource, /showNew/);
  assert.doesNotMatch(sidebarSource, />\s*NEW\s*</);
});

test("app sidebar keeps the feature guide beside the durable workspace navigation", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");

  assert.match(sidebarSource, /title: t\("sidebar\.featureGuide"\)/);
  assert.match(sidebarSource, /href: getFeatureGuideUrl\("sidebar"\)/);
  assert.match(
    sidebarSource,
    /sidebar\.moodboards[\s\S]*sidebar\.featureGuide[\s\S]*sidebar\.changelog/,
  );
});

test("app sidebar composes the unified commerce, invite, and account contract", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");
  const commerceSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-commerce-card.tsx"),
    "utf8",
  );
  const commerceBeamsSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-commerce-beams.tsx"),
    "utf8",
  );
  const inviteSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-invite-cta.tsx"),
    "utf8",
  );
  const accountMenuSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-account-menu.tsx"),
    "utf8",
  );

  assert.match(sidebarSource, /<SidebarCommerceCard\b/);
  assert.match(sidebarSource, /<SidebarCommerceCard\b[^>]*\bonOpen=/);
  assert.match(sidebarSource, /<SidebarInviteCta\b/);
  assert.match(sidebarSource, /<SidebarInviteCta\b[^>]*\bonOpen=/);
  assert.match(sidebarSource, /<SidebarAccountMenu\b/);
  const sidebarAst = parseSidebar(sidebarSource);
  assertComponentOpensSettingsTab(sidebarAst, "SidebarCommerceCard", "billing");
  assertComponentOpensSettingsTab(sidebarAst, "SidebarInviteCta", "referral");

  const navOpeningTag = sidebarSource.match(/<nav\b[^>]*>/);
  assert.ok(navOpeningTag, "AppSidebar must render a nav container");
  assert.match(navOpeningTag[0], /\bmin-h-0\b/);
  assert.match(navOpeningTag[0], /\boverflow-y-auto\b/);

  assert.doesNotMatch(sidebarSource, /openRechargeDialog/);
  assert.doesNotMatch(sidebarSource, /openSubscriptionDialog/);
  assert.doesNotMatch(sidebarSource, /sidebar\.buyCredits/);
  assert.doesNotMatch(sidebarSource, /sidebar\.upgradeToPro/);

  const commerceButtons =
    commerceSource.match(/<button\b(?=[^>]*onClick=\{onOpen\})[^>]*>[\s\S]*?<\/button>/g) ?? [];
  assert.ok(commerceButtons.length > 0, "SidebarCommerceCard must bind onOpen to a real button");
  assert.ok(
    commerceButtons.some((buttonSource) => /<CrownSimple\b/.test(buttonSource)),
    "SidebarCommerceCard must render CrownSimple inside its button",
  );
  assert.match(commerceBeamsSource, /<canvas\b(?=[^>]*aria-hidden(?:="true"|=\{true\}))[^>]*>/);
  assert.match(commerceBeamsSource, /const BEAM_HUE_START = 190/);
  assert.match(commerceBeamsSource, /const BEAM_HUE_RANGE = 34/);

  assert.match(inviteSource, /<button\b(?=[^>]*onClick=\{onOpen\})[^>]*>[\s\S]*?<\/button>/);
  assert.match(accountMenuSource, /openSettingsModal/);
  assert.match(accountMenuSource, /onOpenFeedback/);
  assert.match(accountMenuSource, /getCommunityLink/);
  assert.match(accountMenuSource, /DropdownMenuRadioGroup/);
  assert.match(accountMenuSource, /MARKETING_PRIVACY_URL/);
  assert.match(accountMenuSource, /MARKETING_TERMS_URL/);
  assert.match(accountMenuSource, /onCollapse/);
  assert.match(accountMenuSource, /onSignOut/);
});

test("sidebar commerce beams render a static frame without an idle animation loop", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const commerceBeamsSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-commerce-beams.tsx"),
    "utf8",
  );

  assert.doesNotMatch(
    commerceBeamsSource,
    /requestAnimationFrame/,
    "decorative sidebar beams must not schedule animation frames while the app is idle",
  );
  assert.match(
    commerceBeamsSource,
    /renderBeams\(context, beams, STATIC_FRAME_SECONDS, 0, random\)/,
    "decorative sidebar beams must retain their deterministic static artwork",
  );
});
test("app frame owns the stable controlled feedback dialog", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const frameSource = readFileSync(resolve(appRoot, "layouts/app-frame.tsx"), "utf8");
  const headerSource = readFileSync(resolve(appRoot, "components/layout/app-header.tsx"), "utf8");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");
  const accountMenuSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-account-menu.tsx"),
    "utf8",
  );
  const feedbackSource = readFileSync(
    resolve(appRoot, "components/common/feedback-dialog.tsx"),
    "utf8",
  );

  assert.match(frameSource, /const \[isFeedbackOpen, setIsFeedbackOpen\] = useState\(false\)/);
  assert.match(
    frameSource,
    /<FeedbackDialog open=\{isFeedbackOpen\} onOpenChange=\{setIsFeedbackOpen\} \/>/,
  );
  assert.match(frameSource, /<AppSidebar[\s\S]*onOpenFeedback=\{handleOpenFeedback\}/);
  assert.match(frameSource, /<AppHeader onOpenFeedback=\{handleOpenFeedback\} \/>/);

  assert.doesNotMatch(headerSource, /<FeedbackDialog\b/);
  assert.doesNotMatch(sidebarSource, /<FeedbackDialog\b/);
  assert.doesNotMatch(accountMenuSource, /<FeedbackDialog\b/);
  assert.match(headerSource, /<AppSidebar[\s\S]*onOpenFeedback=\{onOpenFeedback\}/);
  assert.match(headerSource, /onClick=\{onOpenFeedback\}/);
  assert.match(sidebarSource, /<SidebarAccountMenu[\s\S]*onOpenFeedback=\{onOpenFeedback\}/);

  assert.match(feedbackSource, /open\?: boolean/);
  assert.match(feedbackSource, /onOpenChange\?: \(open: boolean\) => void/);
  assert.match(feedbackSource, /const isControlled = open !== undefined/);
  assert.match(
    feedbackSource,
    /<AlertDialog open=\{dialogOpen\} onOpenChange=\{handleDialogOpenChange\}>/,
  );
  assert.match(
    feedbackSource,
    /const successTimeoutRef = useRef<ReturnType<typeof setTimeout> \| undefined>\(undefined\)/,
  );
  assert.match(feedbackSource, /clearTimeout\(successTimeoutRef\.current\)/);
  assert.match(feedbackSource, /useEffect\(\(\) => clearSuccessTimeout, \[clearSuccessTimeout\]\)/);
  assert.match(feedbackSource, /onOpenAutoFocus=\{\(event\) => \{/);
  assert.match(feedbackSource, /messageRef\.current\?\.focus\(\)/);
});

test("mobile sidebar coordinates focus handoff and has an accessible dialog name", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const headerSource = readFileSync(resolve(appRoot, "components/layout/app-header.tsx"), "utf8");
  const sidebarSource = readFileSync(resolve(appRoot, "components/layout/app-sidebar.tsx"), "utf8");
  const accountMenuSource = readFileSync(
    resolve(appRoot, "components/layout/sidebar-account-menu.tsx"),
    "utf8",
  );

  assert.match(headerSource, /const mobileMenuTriggerRef = useRef<HTMLButtonElement>\(null\)/);
  assert.match(headerSource, /const sidebarFocusHandoffRef = useRef\(false\)/);
  assert.match(
    headerSource,
    /const handleMobileSidebarRequestClose = \(\) => \{\s*setMobileMenuOpen\(false\);\s*\};/,
  );
  assert.match(
    headerSource,
    /const handleMobileSidebarModalHandoff = \(\) => \{\s*sidebarFocusHandoffRef\.current = true;\s*\};/,
  );
  assert.match(
    headerSource,
    /const handleMobileSheetCloseAutoFocus = \(event: Event\) => \{[\s\S]*if \(sidebarFocusHandoffRef\.current\)[\s\S]*event\.preventDefault\(\);[\s\S]*sidebarFocusHandoffRef\.current = false;[\s\S]*return;[\s\S]*event\.preventDefault\(\);[\s\S]*mobileMenuTriggerRef\.current\?\.focus\(\);[\s\S]*\};/,
  );
  assert.match(headerSource, /ref=\{mobileMenuTriggerRef\}/);
  assert.match(
    headerSource,
    /navigationState\?\.restoreMobileMenuFocus[\s\S]*mobileMenuTriggerRef\.current\?\.focus\(\);[\s\S]*replace: true,[\s\S]*state: null/,
  );
  assert.match(headerSource, /onCloseAutoFocus=\{handleMobileSheetCloseAutoFocus\}/);
  assert.match(headerSource, /onRequestClose=\{handleMobileSidebarRequestClose\}/);
  assert.match(headerSource, /onBeforeModalAction=\{handleMobileSidebarModalHandoff\}/);
  assert.match(
    sidebarSource,
    /const handleOpenBilling = \(\) => \{\s*onBeforeModalAction\?\.\(\);\s*onRequestClose\?\.\(\);\s*openSettingsModal\("billing"\);\s*\};/,
  );
  assert.match(
    sidebarSource,
    /const handleOpenReferral = \(\) => \{\s*onBeforeModalAction\?\.\(\);\s*onRequestClose\?\.\(\);\s*openSettingsModal\("referral"\);\s*\};/,
  );
  assert.match(
    sidebarSource,
    /const handleInternalNavigation = \(\) => \{\s*onRequestClose\?\.\(\);\s*\};/,
  );
  assert.match(
    sidebarSource,
    /const navigationState = mobile \? MOBILE_SIDEBAR_NAVIGATION_STATE : undefined/,
  );
  assert.match(sidebarSource, /to=\{item\.href\}\s*state=\{navigationState\}/);
  assert.match(
    accountMenuSource,
    /const handleOpenSettings = \(\) => \{\s*onBeforeModalAction\?\.\(\);\s*onBeforeAction\?\.\(\);\s*openSettingsModal\("account"\);\s*\};/,
  );
  assert.match(
    accountMenuSource,
    /const handleOpenFeedback = \(\) => \{\s*onBeforeModalAction\?\.\(\);\s*onBeforeAction\?\.\(\);\s*onOpenFeedback\(\);\s*\};/,
  );
  assert.match(
    accountMenuSource,
    /const handleSignOut = \(\) => \{\s*onBeforeAction\?\.\(\);\s*void onSignOut\(\);\s*\};/,
  );
  assert.match(
    headerSource,
    /<SheetTitle className="sr-only">\{t\("app:sidebar\.mobileMenuTitle"\)\}<\/SheetTitle>/,
  );
  assert.match(
    headerSource,
    /<SheetDescription className="sr-only">[\s\S]*app:sidebar\.mobileMenuDescription[\s\S]*<\/SheetDescription>/,
  );
});

function collectTsFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      return collectTsFiles(fullPath);
    }
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

test("app-level asset library stays independent from tldraw runtime", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    resolve(appRoot, "layouts/app-frame.tsx"),
    resolve(appRoot, "layouts/app-layout.tsx"),
    ...collectTsFiles(resolve(appRoot, "components/assets")),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(source.includes('from "tldraw"'), false, `tldraw import found in ${file}`);
    assert.equal(source.includes("from 'tldraw'"), false, `tldraw import found in ${file}`);
  }
});

test("app frame does not mount the manage asset dialog", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "layouts/app-frame.tsx"), "utf8");

  assert.doesNotMatch(source, /ManageAssetDialog/);
  assert.doesNotMatch(source, /isManageAssetDialogOpen/);
  assert.doesNotMatch(source, /<AssetDialog mode="manage" \/>/);
});

test("asset dialog does not clear open state when the lazy dialog mounts", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "components/assets/asset-dialog.tsx"), "utf8");

  assert.doesNotMatch(
    source,
    /useEffect\(\(\) => \{\s*useAssetStore\.getState\(\)\.closeDialog\(\);\s*\}, \[\]\);/,
  );
});

test("asset dialog defers route-unmount close so StrictMode remount can cancel it", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const source = readFileSync(resolve(appRoot, "components/assets/asset-dialog.tsx"), "utf8");

  assert.match(
    source,
    /const unmountCloseRef = useRef<ReturnType<typeof setTimeout> \| undefined>\(undefined\);/,
  );
  assert.match(source, /clearTimeout\(unmountCloseRef\.current\);/);
  assert.match(source, /unmountCloseRef\.current = setTimeout\(\(\) => \{/);
  assert.match(source, /state\.closeDialog\(\);/);
  assert.match(source, /\}, 0\);/);
});
