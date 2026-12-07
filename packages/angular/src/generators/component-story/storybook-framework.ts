import { joinPathFragments, normalizePath, type Tree } from '@nx/devkit';
import { tsquery } from '@nx/devkit/internal';
import { dirname } from 'path';

const DEFAULT_STORYBOOK_PACKAGE = '@storybook/angular';
const ANGULAR_VITE_STORYBOOK_PACKAGE = '@storybook/angular-vite';

const storybookMainFiles = [
  'main.ts',
  'main.mts',
  'main.cts',
  'main.js',
  'main.mjs',
  'main.cjs',
];

export function storybookPackageForProject(
  tree: Tree,
  projectPath: string
): string {
  const contents = readNearestStorybookMain(tree, projectPath);
  if (!contents) {
    return DEFAULT_STORYBOOK_PACKAGE;
  }

  const framework = normalizePackageName(readStorybookFramework(contents));
  return framework === ANGULAR_VITE_STORYBOOK_PACKAGE
    ? ANGULAR_VITE_STORYBOOK_PACKAGE
    : DEFAULT_STORYBOOK_PACKAGE;
}

function readNearestStorybookMain(
  tree: Tree,
  projectPath: string
): string | null {
  let current = normalizePath(projectPath)
    .replace(/^\.\//, '')
    .replace(/\/$/, '');
  const seen = new Set<string>();

  while (!seen.has(current)) {
    seen.add(current);
    for (const fileName of storybookMainFiles) {
      const configPath =
        current === '' || current === '.'
          ? joinPathFragments('.storybook', fileName)
          : joinPathFragments(current, '.storybook', fileName);
      if (tree.exists(configPath)) {
        return tree.read(configPath, 'utf-8');
      }
    }
    if (current === '' || current === '.') {
      break;
    }
    const parent = dirname(current);
    current = parent === '.' ? '' : parent;
  }

  return null;
}

function readStorybookFramework(contents: string): string | undefined {
  try {
    const { getStorybookFramework } =
      require('@nx/storybook/src/utils/framework') as typeof import('@nx/storybook/src/utils/framework');
    return getStorybookFramework(contents);
  } catch (error) {
    if (isMissingStorybookPackage(error)) {
      return parseStorybookMainConfig(contents);
    }
    throw error;
  }
}

function isMissingStorybookPackage(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    String(error.message).includes('@nx/storybook')
  );
}

function normalizePackageName(
  packageName: string | undefined
): string | undefined {
  return packageName
    ?.replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('/');
}

// Same read as getStorybookFramework in @nx/storybook, for a workspace that
// does not have that package installed.
export function parseStorybookMainConfig(mainTsJs: string): string | undefined {
  const importDeclarations = tsquery.query(
    mainTsJs,
    'ImportDeclaration:has(ImportSpecifier:has([text="StorybookConfig"]))'
  )?.[0];

  if (!importDeclarations) {
    return parseFrameworkName(mainTsJs);
  }

  const storybookConfigImportPackage = tsquery.query(
    importDeclarations,
    'StringLiteral'
  )?.[0];

  const frameworkPackage = stringLiteralValue(storybookConfigImportPackage);

  if (frameworkPackage === '@storybook/core-common') {
    return parseFrameworkName(mainTsJs);
  }

  return frameworkPackage;
}

function parseFrameworkName(mainTsJs: string) {
  const frameworkPropertyAssignment = tsquery.query(
    mainTsJs,
    `PropertyAssignment:has(Identifier:has([text="framework"]))`
  )?.[0];

  if (!frameworkPropertyAssignment) {
    return undefined;
  }

  const propertyAssignments = tsquery.query(
    frameworkPropertyAssignment,
    `PropertyAssignment:has(Identifier:has([text="name"]))`
  );

  const namePropertyAssignment = propertyAssignments?.find((expression) => {
    return expression.getText().startsWith('name');
  });

  if (!namePropertyAssignment) {
    const storybookConfigImportPackage = tsquery.query(
      frameworkPropertyAssignment,
      'StringLiteral'
    )?.[0];
    return stringLiteralValue(storybookConfigImportPackage);
  }

  return stringLiteralValue(
    tsquery.query(namePropertyAssignment, `StringLiteral`)?.[0]
  );
}

function stringLiteralValue(node: { getText(): string } | undefined) {
  const value = node?.getText();
  return value?.slice(1, -1);
}
