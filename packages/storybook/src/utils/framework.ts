import { tsquery } from '@nx/devkit/internal';

export function getStorybookFramework(mainTsJs: string): string | undefined {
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

export function normalizeStorybookPackageName(packageName: string): string;
export function normalizeStorybookPackageName(
  packageName: string | undefined
): string | undefined;
export function normalizeStorybookPackageName(
  packageName: string | undefined
): string | undefined {
  return packageName
    ?.replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('/');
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
