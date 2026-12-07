import ignore from 'ignore';

export function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function createGitignoreMatcher(gitignoreText) {
  if (!gitignoreText) return () => false;
  const matcher = ignore().add(gitignoreText);

  return (filePath, isDirectory = false) => {
    const relativePath = filePath.replace(/\\/g, '/').split('/').slice(1).join('/');
    if (!relativePath) return false;
    return matcher.ignores(isDirectory ? `${relativePath}/` : relativePath);
  };
}

/**
 * @typedef {{ type: string, name: string, path: string, lineCount: number, size: number,
 *   isIgnored?: boolean, isSystemExclude?: boolean, children?: any[] }} FolderTreeNode
 */

/**
 * A copy of the tree without the nodes the current filters hide, with every
 * folder's line and size totals recounted from what remains. Folder totals
 * built at scan time include excluded folders such as node_modules.
 * @param {FolderTreeNode} root
 * @param {{ showSystemExclude: boolean, showGitignored: boolean }} filters
 * @returns {FolderTreeNode}
 */
export function filterVisibleTree(root, { showSystemExclude, showGitignored }) {
  /** @param {FolderTreeNode} node */
  const hidden = (node) => (!showSystemExclude && Boolean(node.isSystemExclude))
    || (!showGitignored && Boolean(node.isIgnored) && !node.isSystemExclude);

  /** @param {FolderTreeNode} node @returns {FolderTreeNode} */
  const visit = (node) => {
    if (node.type !== 'directory' || !node.children) return node;
    const children = node.children.filter((child) => !hidden(child)).map(visit);
    return {
      ...node,
      children,
      lineCount: children.reduce((sum, child) => sum + child.lineCount, 0),
      size: children.reduce((sum, child) => sum + child.size, 0),
    };
  };
  return visit(root);
}
