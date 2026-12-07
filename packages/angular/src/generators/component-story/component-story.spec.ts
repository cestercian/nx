import '@nx/devkit/internal-testing-utils/mock-project-graph';

import type { Tree } from '@nx/devkit';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { componentGenerator } from '../component/component';
import * as storybookUtils from '../utils/storybook-ast/storybook-inputs';
import { generateTestLibrary } from '../utils/testing';
import { componentStoryGenerator } from './component-story';
import { parseStorybookMainConfig } from './storybook-framework';

describe('componentStory generator', () => {
  let tree: Tree;
  const libName = 'ng-lib1';
  const storyFile = `${libName}/src/lib/test-button/test-button.component.stories.ts`;

  beforeEach(async () => {
    tree = createTreeWithEmptyWorkspace({ layout: 'apps-libs' });

    await generateTestLibrary(tree, { directory: libName, skipFormat: true });
    await componentGenerator(tree, {
      name: 'test-button',
      path: `${libName}/src/lib/test-button`,
      skipFormat: true,
    });

    tree.write(
      `${libName}/src/lib/test-button/test-button.component.ts`,
      `import { Component, Input } from '@angular/core';

        export type ButtonStyle = 'default' | 'primary' | 'accent';

        @Component({
          selector: 'proj-test-button',
          templateUrl: './test-button.component.html',
          styleUrls: ['./test-button.component.css']
        })
        export class TestButtonComponent {
          @Input('buttonType') type = 'button';
          @Input() style: ButtonStyle = 'default';
          @Input() age?: number;
          @Input() isOn = false;
          @Input() message: string | undefined;
          @Input() anotherProp: any;
          @Input() anotherNeverProp: never;
        }`
    );
  });

  it('should not generate the component stories file when it already exists', async () => {
    vi.spyOn(storybookUtils, 'getComponentProps');
    vi.spyOn(devkit, 'generateFiles');
    tree.write(storyFile, '');

    await componentStoryGenerator(tree, {
      componentFileName: 'test-button.component',
      componentName: 'TestButtonComponent',
      componentPath: `src/lib/test-button`,
      projectPath: `${libName}`,
      skipFormat: true,
    });

    expect(storybookUtils.getComponentProps).not.toHaveBeenCalled();
    expect(devkit.generateFiles).not.toHaveBeenCalled();
    expect(tree.read(storyFile, 'utf-8')).toBe('');
  });

  it('should generate the component stories file', async () => {
    await componentStoryGenerator(tree, {
      componentFileName: 'test-button.component',
      componentName: 'TestButtonComponent',
      componentPath: `src/lib/test-button`,
      projectPath: `${libName}`,
      skipFormat: true,
    });

    expect(tree.exists(storyFile)).toBe(true);
  });

  it('should generate the right props', async () => {
    await componentStoryGenerator(tree, {
      componentFileName: 'test-button.component',
      componentName: 'TestButtonComponent',
      componentPath: `src/lib/test-button`,
      projectPath: `${libName}`,
    });

    expect(tree.read(storyFile)?.toString()).toMatchSnapshot();
  });

  it('should import from @storybook/angular when that is the configured framework', async () => {
    tree.write(
      `${libName}/.storybook/main.ts`,
      `import type { StorybookConfig } from '@storybook/angular';

const config: StorybookConfig = {
  framework: { name: '@storybook/angular', options: {} },
};
export default config;
`
    );

    const content = await generateStory(tree, libName, storyFile);

    expect(content).toContain(
      "import type { Meta, StoryObj } from '@storybook/angular';"
    );
    expect(content).not.toContain('@storybook/angular-vite');
  });

  it('should import from @storybook/angular-vite when that is the configured framework', async () => {
    tree.write(
      `${libName}/.storybook/main.ts`,
      `const config = {
  framework: {
    name: getAbsolutePath('@storybook/angular-vite'),
    options: {},
  },
};
export default config;
`
    );

    const content = await generateStory(tree, libName, storyFile, {
      interactionTests: true,
    });

    expect(content).toContain(
      "import type { Meta, StoryObj } from '@storybook/angular-vite';"
    );
    expect(content).toContain("import { expect } from 'storybook/test';");
    expect(content).not.toContain("from '@storybook/angular';");
  });

  it('should read @storybook/angular-vite from the StorybookConfig import', async () => {
    tree.write(
      `${libName}/.storybook/main.ts`,
      `import type { StorybookConfig } from '@storybook/angular-vite';

const config: StorybookConfig = {
  addons: [],
};
export default config;
`
    );

    const content = await generateStory(tree, `${libName}/src/lib`, storyFile, {
      componentPath: 'test-button',
    });

    expect(content).toContain(
      "import type { Meta, StoryObj } from '@storybook/angular-vite';"
    );
  });

  it('should use a root Storybook config when the project has none', async () => {
    tree.write(
      '.storybook/main.js',
      `module.exports = { framework: { name: '@storybook/angular-vite', options: {} } };`
    );

    const content = await generateStory(tree, libName, storyFile);

    expect(content).toContain(
      "import type { Meta, StoryObj } from '@storybook/angular-vite';"
    );
  });

  it('should prefer the project Storybook config over a root config', async () => {
    tree.write(
      '.storybook/main.ts',
      `export default { framework: { name: '@storybook/angular-vite', options: {} } };`
    );
    tree.write(
      `${libName}/.storybook/main.ts`,
      `export default { framework: { name: '@storybook/angular', options: {} } };`
    );

    const content = await generateStory(tree, `${libName}/src/lib`, storyFile, {
      componentPath: 'test-button',
    });

    expect(content).toContain(
      "import type { Meta, StoryObj } from '@storybook/angular';"
    );
    expect(content).not.toContain('@storybook/angular-vite');
  });
});

async function generateStory(
  tree: Tree,
  projectPath: string,
  storyFile: string,
  options: { interactionTests?: boolean; componentPath?: string } = {}
): Promise<string> {
  await componentStoryGenerator(tree, {
    componentFileName: 'test-button.component',
    componentName: 'TestButtonComponent',
    componentPath: options.componentPath ?? 'src/lib/test-button',
    projectPath,
    interactionTests: options.interactionTests,
    skipFormat: true,
  });
  return tree.read(storyFile, 'utf-8') ?? '';
}

describe('parseStorybookMainConfig', () => {
  it('should read both Angular Storybook frameworks', () => {
    expect(
      parseStorybookMainConfig(
        `import type { StorybookConfig } from '@storybook/angular';`
      )
    ).toBe('@storybook/angular');
    expect(
      parseStorybookMainConfig(
        `export default { framework: '@storybook/angular-vite' };`
      )
    ).toBe('@storybook/angular-vite');
  });
});
