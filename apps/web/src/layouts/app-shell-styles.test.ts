import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import * as ts from "typescript";

type CallbackNode = ts.ArrowFunction | ts.FunctionDeclaration | ts.FunctionExpression;

function unwrapExpression(expression: ts.Expression): ts.Expression {
  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isNonNullExpression(expression)
  ) {
    return unwrapExpression(expression.expression);
  }
  return expression;
}

function getCallbackFromInitializer(initializer: ts.Expression): CallbackNode | undefined {
  const expression = unwrapExpression(initializer);
  if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) {
    return expression;
  }
  if (!ts.isCallExpression(expression)) return undefined;

  const callee = unwrapExpression(expression.expression);
  const isUseCallback =
    (ts.isIdentifier(callee) && callee.text === "useCallback") ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === "useCallback");
  if (!isUseCallback) return undefined;

  const callbackArgument = expression.arguments[0];
  if (!callbackArgument || ts.isSpreadElement(callbackArgument)) return undefined;
  const callbackExpression = unwrapExpression(callbackArgument);
  return ts.isArrowFunction(callbackExpression) || ts.isFunctionExpression(callbackExpression)
    ? callbackExpression
    : undefined;
}

function findCallbackInStatements(
  statements: ts.NodeArray<ts.Statement>,
  callbackName: string,
): CallbackNode | null | undefined {
  for (const statement of statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === callbackName) {
      return statement;
    }
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== callbackName) continue;
      if (!declaration.initializer) return null;
      return getCallbackFromInitializer(declaration.initializer) ?? null;
    }
  }
  return undefined;
}

function resolveNamedCallback(identifier: ts.Identifier): CallbackNode {
  let scope: ts.Node | undefined = identifier.parent;
  while (scope) {
    if (ts.isBlock(scope) || ts.isSourceFile(scope)) {
      const callback = findCallbackInStatements(scope.statements, identifier.text);
      if (callback === null) {
        assert.fail(`Unsupported onOpen callback declaration ${identifier.text}`);
      }
      if (callback) return callback;
    }
    scope = scope.parent;
  }
  assert.fail(`Unable to resolve onOpen callback ${identifier.text}`);
}

function callbackOpensSettingsTab(callback: CallbackNode, settingsTab: string): boolean {
  let found = false;
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "openSettingsModal" &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      node.arguments[0].text === settingsTab
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  if (callback.body) visit(callback.body);
  return found;
}

function assertComponentOpensSettingsTab(
  sourceFile: ts.SourceFile,
  componentName: string,
  settingsTab: "billing" | "referral",
) {
  const onOpenIdentifiers: ts.Identifier[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (ts.isIdentifier(node.tagName) && node.tagName.text === componentName) {
        const onOpenAttribute = node.attributes.properties.find(
          (property): property is ts.JsxAttribute =>
            ts.isJsxAttribute(property) &&
            ts.isIdentifier(property.name) &&
            property.name.text === "onOpen",
        );
        assert.ok(onOpenAttribute, `${componentName} must receive onOpen`);
        assert.ok(
          onOpenAttribute.initializer && ts.isJsxExpression(onOpenAttribute.initializer),
          `${componentName} onOpen must use a JSX expression`,
        );
        assert.ok(
          onOpenAttribute.initializer.expression,
          `${componentName} onOpen cannot be empty`,
        );
        const callbackExpression = unwrapExpression(onOpenAttribute.initializer.expression);
        assert.ok(
          ts.isIdentifier(callbackExpression),
          `${componentName} onOpen must reference a named callback`,
        );
        onOpenIdentifiers.push(callbackExpression);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  assert.ok(onOpenIdentifiers.length > 0, `AppSidebar must render ${componentName}`);
  for (const identifier of onOpenIdentifiers) {
    const callback = resolveNamedCallback(identifier);
    assert.equal(
      callbackOpensSettingsTab(callback, settingsTab),
      true,
      `${componentName} onOpen callback ${identifier.text} must open ${settingsTab}`,
    );
  }
}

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

  assert.match(sidebarSource, /MARKETING_CHANGELOG_URL = "https:\/\/berryon\.art\/changelog"/);
  assert.match(sidebarSource, /href: MARKETING_CHANGELOG_URL/);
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
  const sidebarAst = ts.createSourceFile(
    "app-sidebar.tsx",
    sidebarSource,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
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
    commerceButtons.some(
      (buttonSource) =>
        /<CrownSimple\b/.test(buttonSource) && /<SidebarCommerceBeams\b/.test(buttonSource),
    ),
    "SidebarCommerceCard must render CrownSimple and SidebarCommerceBeams inside its button",
  );
  assert.match(commerceBeamsSource, /<canvas\b(?=[^>]*aria-hidden(?:="true"|=\{true\}))[^>]*>/);
  assert.match(commerceBeamsSource, /const BEAM_HUE_START = 190/);
  assert.match(commerceBeamsSource, /const BEAM_HUE_RANGE = 34/);

  assert.match(inviteSource, /<button\b(?=[^>]*onClick=\{onOpen\})[^>]*>[\s\S]*?<\/button>/);
  assert.match(accountMenuSource, /openSettingsModal/);
  assert.match(accountMenuSource, /onOpenFeedback/);
  assert.match(accountMenuSource, /getCommunityLink/);
  assert.match(accountMenuSource, /DropdownMenuRadioGroup/);
  assert.doesNotMatch(accountMenuSource, /\bisAdmin\b|ROUTES\.ADMIN/);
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

test("mobile header account menu does not duplicate primary admin navigation", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const headerSource = readFileSync(resolve(appRoot, "components/layout/app-header.tsx"), "utf8");
  const forbiddenAdminOwnership = (
    [
      ["ROUTES.ADMIN", /ROUTES\.ADMIN/],
      ["admin check query", /queryKey:\s*\["admin", "check"\]/],
    ] as const
  ).flatMap(([label, pattern]) => (pattern.test(headerSource) ? [label] : []));

  assert.deepEqual(
    forbiddenAdminOwnership,
    [],
    "AppHeader must leave admin authorization and navigation to AppSidebar",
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
    /const successTimeoutRef = useRef<ReturnType<typeof setTimeout>>\(\)/,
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

  assert.match(source, /const unmountCloseRef = useRef<ReturnType<typeof setTimeout>>\(\);/);
  assert.match(source, /clearTimeout\(unmountCloseRef\.current\);/);
  assert.match(source, /unmountCloseRef\.current = setTimeout\(\(\) => \{/);
  assert.match(source, /state\.closeDialog\(\);/);
  assert.match(source, /\}, 0\);/);
});
