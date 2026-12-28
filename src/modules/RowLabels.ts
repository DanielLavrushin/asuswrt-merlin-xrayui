const CONTROLS = 'input:not([type=hidden], [type=button], [type=submit]), select, textarea';

let lastId = 0;

const columnHead = (cell: HTMLTableCellElement | null) => {
  const row = cell?.parentElement as HTMLTableRowElement | undefined;
  const heads = Array.from(cell?.closest('table')?.rows ?? []).filter(({ cells }) => cells.length === row?.cells.length);
  return heads.map(({ cells }) => cells[cell!.cellIndex]).find((head) => head.matches('th, thead td'));
};

const headOf = (control: HTMLElement) =>
  control.closest('tr, .form-row')?.querySelector('th, .row-label') ??
  columnHead(control.closest('td')) ??
  (control.matches('textarea') ? control.closest('[role=dialog]')?.querySelector('h2') : null);

export const labelRows = (root: ParentNode) => {
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(CONTROLS).forEach((control) => {
    if (control.title || control.matches('[aria-label], [aria-labelledby]') || Array.from(control.labels ?? []).some((label) => label.textContent?.trim())) return;
    const head = headOf(control);
    if (!head) return;
    head.id ||= `xrayui-row-${++lastId}`;
    control.setAttribute('aria-labelledby', head.id);
  });
};

export const followRows = () => {
  new MutationObserver(() => labelRows(document)).observe(document.body, { childList: true, subtree: true });
};
