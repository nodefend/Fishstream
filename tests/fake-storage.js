/** Bộ lưu trong bộ nhớ, đếm lần ghi và giả lập lỗi đọc/ghi. */
export function createFakeStorage() {
  const data = new Map();
  return {
    data,
    writes: 0,
    failRead: false,
    failWrite: false,
    getItem(key) {
      if (this.failRead) throw new Error('Đọc bị chặn');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (this.failWrite) throw new Error('Ghi bị chặn');
      this.writes += 1;
      data.set(key, value);
    },
  };
}
