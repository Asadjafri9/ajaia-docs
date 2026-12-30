export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function inlineHtmlToMd(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const childrenMd = Array.from(el.childNodes).map(inlineHtmlToMd).join('');

  switch (tag) {
    case 'strong':
    case 'b':
      return childrenMd ? `**${childrenMd}**` : '';
    case 'em':
    case 'i':
      return childrenMd ? `*${childrenMd}*` : '';
    case 'u':
      return childrenMd ? `<u>${childrenMd}</u>` : '';
    case 'code':
      return childrenMd ? `\`${childrenMd}\`` : '';
    case 'br':
      return '  \n';
    case 'a': {
      const href = el.getAttribute('href') || '';
      return href ? `[${childrenMd}](${href})` : childrenMd;
    }
    default:
      return childrenMd;
  }
}

function blockNodeToMd(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || '').trim();
    return text ? `${text}\n\n` : '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'h1':
      return `# ${inlineHtmlToMd(el).trim()}\n\n`;
    case 'h2':
      return `## ${inlineHtmlToMd(el).trim()}\n\n`;
    case 'h3':
      return `### ${inlineHtmlToMd(el).trim()}\n\n`;
    case 'p': {
      const text = inlineHtmlToMd(el).trim();
      return text ? `${text}\n\n` : '';
    }
    case 'blockquote': {
      const inner = Array.from(el.childNodes)
        .map(blockNodeToMd)
        .join('')
        .trim();
      if (!inner) return '';
      return (
        inner
          .split('\n')
          .map((line) => (line ? `> ${line}` : '>'))
          .join('\n') + '\n\n'
      );
    }
    case 'ul': {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li) => `- ${inlineHtmlToMd(li).trim()}`);
      return items.length ? `${items.join('\n')}\n\n` : '';
    }
    case 'ol': {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li, idx) => `${idx + 1}. ${inlineHtmlToMd(li).trim()}`);
      return items.length ? `${items.join('\n')}\n\n` : '';
    }
    case 'pre': {
      const codeText = el.textContent || '';
      return `\`\`\`\n${codeText.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    default:
      return Array.from(el.childNodes).map(blockNodeToMd).join('');
  }
}

export function htmlToMarkdown(title: string, html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  const bodyMd = Array.from(doc.body.childNodes)
    .map(blockNodeToMd)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const cleanTitle = title.trim() || 'Untitled Document';
  if (bodyMd.startsWith(`# ${cleanTitle}`)) {
    return `${bodyMd}\n`;
  }
  return `# ${cleanTitle}\n\n${bodyMd}\n`;
}

export function downloadMarkdownFile(title: string, html: string): void {
  const markdown = htmlToMarkdown(title, html);
  const safeName = (title.trim() || 'untitled-document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName || 'document'}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(title: string, html: string): void {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  const plainBody = (doc.body.textContent || '').trim();
  const cleanTitle = title.trim() || 'Untitled Document';
  const content = plainBody ? `${cleanTitle}\n\n${plainBody}\n` : `${cleanTitle}\n`;
  const safeName = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName || 'document'}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
