import { reactive } from 'vue';
import { rowKey } from './RowKey';

describe('rowKey', () => {
  it('follows the object, not its contents', () => {
    const list = reactive([{ tag: 'a' }, { tag: 'a' }]);
    const key = rowKey(list[0]);
    expect(rowKey(list[1])).not.toBe(key);
    list[0].tag = 'b';
    expect(rowKey(list[0])).toBe(key);
  });
});
