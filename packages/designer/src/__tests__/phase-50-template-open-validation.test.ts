import { describe, expect, it } from 'vitest';
import { designerMessages } from '../i18n/messages';
import { describeValidationFailure, resolveOpenTemplateMessages } from '../components/template-open';

describe('Phase 50 template open validation feedback', () => {
  it('appends the first validation error and the remaining count', () => {
    expect(describeValidationFailure('Invalid template format.', [
      { path: 'pages[0].bands[2].dataBand.dataSourceId', message: 'Data band references missing data source "ghosts"' },
      { path: 'pages[0].width', message: 'Page width must be greater than 0, got 0' },
    ])).toBe(
      'Invalid template format. pages[0].bands[2].dataBand.dataSourceId: Data band references missing data source "ghosts" (+1)',
    );
  });

  it('reports a single error without a count', () => {
    expect(describeValidationFailure('Invalid template format.', [
      { path: 'pages', message: 'Template must contain at least one page' },
    ])).toBe('Invalid template format. pages: Template must contain at least one page');
  });

  it('keeps the plain message when core reports no error', () => {
    expect(describeValidationFailure('Invalid template format.', [])).toBe('Invalid template format.');
  });
});

describe('Phase 50 template open prompt localization', () => {
  it('uses the localized designer messages when a translate function is given', () => {
    const zh = designerMessages['zh-CN'];
    const prompts = resolveOpenTemplateMessages({ t: (key) => zh[key] });

    expect(prompts).toEqual({
      confirmMessage: zh['template.unsavedConfirm'],
      invalidFileMessage: zh['template.invalidFile'],
      parseErrorMessage: zh['template.parseError'],
      invalidTemplateMessage: zh['template.invalidTemplate'],
      fileTooLargeMessage: zh['template.fileTooLarge'],
    });
    expect(prompts.invalidTemplateMessage).toBe('模板格式无效。');
  });

  it('keeps explicit host overrides above the translate function', () => {
    const prompts = resolveOpenTemplateMessages({
      t: () => 'from i18n',
      parseErrorMessage: 'host override',
    });

    expect(prompts.parseErrorMessage).toBe('host override');
    expect(prompts.invalidFileMessage).toBe('from i18n');
  });

  it('falls back to the built-in English prompts without a translate function', () => {
    expect(resolveOpenTemplateMessages().fileTooLargeMessage).toBe('File is too large (max 10MB).');
  });
});
