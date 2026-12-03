import type { ReportFont, RichTextDocument } from '@report-designer/core';
import { getReportFontOptions, sanitizeRichHtml } from '@report-designer/core';
import type { DesignerI18n } from '../../i18n';
import { h, type DesignerContext } from '../../ui/dom';
import { createButton, createColorPicker, createNumberInput, createSelect } from '../../ui/controls';
import type { DesignerIconName } from '../../ui/icons';
import { openExpressionFieldPicker } from '../expression/expressionFieldControl';

export interface RichTextInlineEditorOptions {
  ctx?: DesignerContext;
  html: string;
  document?: RichTextDocument;
  fonts?: ReportFont[];
  i18n: DesignerI18n;
  onSave: (value: { html: string; document?: RichTextDocument }) => void;
  onCancel: () => void;
}

export interface RichTextInlineEditorInstance {
  readonly element: HTMLDivElement;
  destroy: () => void;
}

export function createRichTextInlineEditor(options: RichTextInlineEditorOptions): RichTextInlineEditorInstance {
  const { html, document: richDoc, fonts, i18n, onSave, onCancel } = options;
  const t = i18n.t;
  let fontSize = 12;
  const fontOptions = getReportFontOptions(fonts);

  const root = h('div', {
    attrs: { 'data-testid': 'richtext-inline-editor' },
    style: {
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      minHeight: 96,
      background: '#ffffff',
      border: '1px solid #1677ff',
      boxShadow: '0 4px 14px rgba(22,119,255,0.18)',
    },
    on: {
      pointerdown: (e) => e.stopPropagation(),
      mousedown: (e) => e.stopPropagation(),
      contextmenu: (e) => e.stopPropagation(),
    },
  });

  const toolbar = h('div', {
    style: {
      flex: '0 0 auto',
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 4,
      padding: 4,
      borderBottom: '1px solid #e5e7eb',
      background: '#f8fafc',
    },
  });

  const editorContainer = h('div', {
    style: { flex: 1, minHeight: 0, overflow: 'auto', padding: 4 },
  });

  const content = richDoc ?? (html || '<p></p>');
  let editor: any = null;
  let destroyed = false;
  let fallbackTouched = false;

  const fallbackEditable = h('div', {
    attrs: { contenteditable: 'true', 'aria-label': t('richText.editor') },
    html: sanitizeRichHtml(html || '<p></p>'),
    style: { outline: 'none', minHeight: 40 },
    on: { input: () => { fallbackTouched = true; } },
  });
  editorContainer.appendChild(fallbackEditable);

  const updateToolbarState = () => {
    if (!editor) return;
    boldBtn.classList.toggle('rd-ui-btn-primary', editor.isActive('bold'));
    italicBtn.classList.toggle('rd-ui-btn-primary', editor.isActive('italic'));
    underlineBtn.classList.toggle('rd-ui-btn-primary', editor.isActive('underline'));
    strikeBtn.classList.toggle('rd-ui-btn-primary', editor.isActive('strike'));
  };

  // Dynamically load Tiptap rich-text extensions only when user actually edits a RichText component
  void Promise.all([
    import('@tiptap/core'),
    import('@tiptap/starter-kit'),
    import('@tiptap/extension-text-style'),
    import('@tiptap/extension-text-align'),
    import('@tiptap/extension-underline'),
    import('@tiptap/extension-link'),
    import('@tiptap/extension-placeholder'),
  ])
    .then(([
      { Editor },
      { default: StarterKit },
      { Color, FontFamily, FontSize, TextStyle },
      { default: TextAlign },
      { default: Underline },
      { default: Link },
      { default: Placeholder },
    ]) => {
      if (destroyed) return;
      const liveFallbackHtml = fallbackEditable.innerHTML;
      fallbackEditable.remove();
      editor = new Editor({
        element: editorContainer,
        extensions: [
          StarterKit.configure({
            heading: false,
            code: false,
            codeBlock: false,
            blockquote: false,
            horizontalRule: false,
          }),
          TextStyle,
          Color,
          FontFamily,
          FontSize,
          TextAlign.configure({ types: ['paragraph'] }),
          Underline,
          Link.configure({ openOnClick: false, autolink: false, linkOnPaste: false }),
          Placeholder.configure({ placeholder: '' }),
        ],
        content: fallbackTouched ? (liveFallbackHtml || '<p></p>') : (richDoc ?? (liveFallbackHtml || content)),
        editorProps: {
          attributes: {
            'aria-label': t('richText.editor'),
            class: 'rd-richtext-inline-surface',
            style: 'outline: none;',
          },
        },
        onSelectionUpdate: updateToolbarState,
        onTransaction: updateToolbarState,
      });
      updateToolbarState();
    })
    .catch(() => {
      // Keep contenteditable fallback active
    });

  const run = (command: (chain: any) => void) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    command(chain);
    updateToolbarState();
  };

  const iconBtn = (label: string, icon: DesignerIconName, onClick: () => void) => createButton({
    ariaLabel: label,
    title: label,
    icon,
    onMouseDown: (e) => e.preventDefault(),
    onClick,
  });

  const fontSelect = createSelect({
    ariaLabel: t('richText.font'),
    placeholder: t('richText.font'),
    style: { width: 120 },
    options: fontOptions.map(opt => ({ value: opt.value, label: opt.label, fontFamily: opt.fontFamily })),
    onChange: family => {
      if (family) run(chain => chain.setFontFamily(family).run());
    },
  });

  const fontSizeInput = createNumberInput({
    ariaLabel: t('richText.fontSize'),
    min: 6,
    max: 120,
    value: fontSize,
    style: { width: 58 },
    onChange: size => {
      if (!size) return;
      fontSize = size;
      run(chain => chain.setFontSize(`${size}pt`).run());
    },
  });

  const colorPicker = createColorPicker({
    ariaLabel: t('richText.editor'),
    value: '#000000',
    showHexInput: false,
    onChange: css => run(chain => chain.setColor(css).run()),
  });

  const boldBtn = iconBtn(t('richText.bold'), 'bold', () => run(c => c.toggleBold().run()));
  const italicBtn = iconBtn(t('richText.italic'), 'italic', () => run(c => c.toggleItalic().run()));
  const underlineBtn = iconBtn(t('richText.underline'), 'underline', () => run(c => c.toggleUnderline().run()));
  const strikeBtn = iconBtn(t('richText.strike'), 'strike', () => run(c => c.toggleStrike().run()));

  const save = () => {
    if (editor) {
      onSave({
        html: sanitizeRichHtml(editor.getHTML()),
        document: editor.getJSON() as RichTextDocument,
      });
      return;
    }
    const fallbackHtml = sanitizeRichHtml(fallbackEditable.innerHTML);
    onSave({
      html: fallbackHtml,
      document: fallbackTouched ? undefined : richDoc,
    });
  };

  const insertFieldBtn = options.ctx
    ? createButton({
        label: '{x}',
        title: i18n.locale === 'en-US' ? 'Insert Field / Expression' : '插入动态字段 / 表达式',
        ariaLabel: i18n.locale === 'en-US' ? 'Insert Field' : '插入字段',
        onMouseDown: (e) => e.preventDefault(),
        onClick: () => {
          openExpressionFieldPicker(insertFieldBtn!, {
            ctx: options.ctx!,
            onPick: (snippet) => {
              if (editor) {
                editor.chain().focus().insertContent(snippet).run();
              } else {
                fallbackTouched = true;
                fallbackEditable.focus();
                if (typeof document.execCommand === 'function') {
                  document.execCommand('insertText', false, snippet);
                } else {
                  fallbackEditable.textContent = `${fallbackEditable.textContent ?? ''}${snippet}`;
                }
              }
            },
          });
        },
      })
    : null;

  toolbar.appendChild(fontSelect);
  toolbar.appendChild(fontSizeInput);
  toolbar.appendChild(colorPicker);
  toolbar.appendChild(boldBtn);
  toolbar.appendChild(italicBtn);
  toolbar.appendChild(underlineBtn);
  toolbar.appendChild(strikeBtn);
  toolbar.appendChild(iconBtn(t('richText.alignLeft'), 'alignLeft', () => run(c => c.setTextAlign('left').run())));
  toolbar.appendChild(iconBtn(t('richText.alignCenter'), 'alignCenter', () => run(c => c.setTextAlign('center').run())));
  toolbar.appendChild(iconBtn(t('richText.alignRight'), 'alignRight', () => run(c => c.setTextAlign('right').run())));
  toolbar.appendChild(iconBtn(t('richText.bulletList'), 'listBullet', () => run(c => c.toggleBulletList().run())));
  toolbar.appendChild(iconBtn(t('richText.orderedList'), 'listOrdered', () => run(c => c.toggleOrderedList().run())));
  if (insertFieldBtn) toolbar.appendChild(insertFieldBtn);
  toolbar.appendChild(iconBtn(t('richText.clearFormat'), 'clear', () => run(c => c.unsetAllMarks().clearNodes().run())));
  toolbar.appendChild(createButton({ ariaLabel: t('richText.save'), label: t('richText.save'), icon: 'save', variant: 'primary', onClick: save }));
  toolbar.appendChild(createButton({ ariaLabel: t('richText.cancel'), label: t('richText.cancel'), onClick: onCancel }));

  root.appendChild(toolbar);
  root.appendChild(editorContainer);
  updateToolbarState();

  return {
    element: root,
    destroy() {
      destroyed = true;
      editor?.destroy();
      editor = null;
      root.remove();
    },
  };
}
