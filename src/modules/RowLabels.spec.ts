import { labelRows } from './RowLabels';

describe('labelRows', () => {
  const named = (html: string) => {
    document.body.innerHTML = html;
    labelRows(document);
    return Array.from(document.querySelectorAll<HTMLElement>('input, select, textarea')).map((control) => document.getElementById(control.getAttribute('aria-labelledby') ?? '')?.textContent ?? null);
  };

  it('names every control of a row after its heading', () => {
    expect(named('<table><tr><th>Port</th><td><input /><select></select></td></tr><tr><th>Notes</th><td><textarea></textarea></td></tr></table>')).toEqual(['Port', 'Port', 'Notes']);
    expect(named('<div class="form-row"><span class="row-label">Address</span><input /></div>')).toEqual(['Address']);
  });

  it('falls back to the heading of the column, then to the title of the dialog', () => {
    const clients = '<tr><th>Id</th><th>Flow</th></tr><tr><td><input /></td><td><select></select></td></tr>';
    expect(named(`<table><thead><tr><td colspan="2">Clients</td></tr></thead><tbody>${clients}</tbody></table>`)).toEqual(['Id', 'Flow']);
    expect(named('<table><thead><tr><td>Pool</td><td>Size</td></tr></thead><tbody><tr><td><input /></td><td><input /></td></tr></tbody></table>')).toEqual(['Pool', 'Size']);
    expect(named('<div role="dialog"><h2>Excluded domains</h2><textarea></textarea><input /></div>')).toEqual(['Excluded domains', null]);
  });

  it('leaves controls that already have a name, buttons and rows without a heading alone', () => {
    expect(
      named(
        '<table><tr><th>Row</th><td><label>Own <input /></label><input aria-label="Own" /><input title="Own" /><input type="button" value="Add" /><input type="hidden" /></td></tr><tr><td><input /></td></tr></table>'
      )
    ).toEqual([null, null, null, null, null, null]);
  });

  it('names a control whose own label is empty', () => {
    expect(named('<table><tr><th>Log</th><td><input id="log" type="checkbox" /><label for="log"></label></td></tr></table>')).toEqual(['Log']);
  });
});
