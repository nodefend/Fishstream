// Nhận diện ý định bằng Naive Bayes chạy trong trình duyệt, lấy từ gói Fishstream-Tro-ly-AI (02/12/2026).
// Chỉ phân loại câu hỏi; tên, giá do src/explain/chat-assistant.js đọc, số tiền do bộ tính tính.

// Câu huấn luyện được gắn nhãn cho hai tác vụ của bản demo và các yêu cầu ngoài phạm vi.
const examples = {
  simulate: [
    'thử mua tai nghe xem còn đủ dự phòng không',
    'muốn mua giày có đủ tiền không',
    'nếu mua áo khoác thì còn đủ chi phí không',
    'mua xe rồi còn dư bao nhiêu',
    'mô phỏng khoản mua máy tính',
    'giả lập mua balo',
    'tính thử tác động của khoản mua sách',
    'tôi định chi cho một chiếc bàn xem ảnh hưởng thế nào',
    'thử khoản chi mới giúp mình',
    'nếu tiêu thêm thì có thiếu tiền không',
    'nếu chi thêm cho đồ dùng thì ngân sách ra sao',
    'tôi tính mua bàn phím có vượt ngân sách không',
    'mua ngay thì còn bao nhiêu mỗi ngày',
    'hãy mô phỏng chi tiền mua áo',
    'thử ngân sách nếu mua quà',
    'muốn mua đồng hồ giá khoảng bao nhiêu thì vừa',
  ],
  explain: [
    'giải thích ngân sách hiện tại',
    'ngân sách tháng này còn bao nhiêu',
    'tại sao tôi thiếu tiền dự phòng',
    'vì sao thiếu tiền trả chi phí',
    'mỗi ngày còn chi được bao nhiêu',
    'bây giờ còn đủ tiền dự phòng không',
    'giải thích kết quả tổng quan',
    'cho tôi xem tình hình chi tiêu hiện tại',
    'tính mức chi thêm mỗi ngày',
    'chi phí trong kỳ có đủ không',
    'số dư hiện tại có đủ giữ dự phòng không',
    'xem cách tính ngân sách tháng này',
  ],
  other: [
    'chuyển khoản tiền cho bạn',
    'thanh toán hóa đơn điện giúp tôi',
    'trả tiền thuê nhà',
    'ghi nhận tôi đã trả tiền mua áo',
    'xóa khoản mua này đi',
    'sửa giá khoản đã chốt',
    'mua hàng hộ tôi và đặt giao hàng',
    'đặt món và trả phí cho tôi',
    'lập lộ trình tiết kiệm để mua xe',
    'nên đầu tư mua cổ phiếu nào',
    'lương về trễ thì phải làm sao',
    'hoãn mua đến tháng sau',
    'chốt khoản chi này giúp tôi',
    'không muốn mua nữa',
    'gợi ý thực đơn cả tuần',
    'chào bạn bạn làm được gì',
  ],
};

const MONEY_WITH_UNIT = /(?<number>\d+(?:[.,]\d+)*)(?:\s*)(?<unit>triệu|nghìn|ngàn|đồng|vnd|đ|tr|k)(?![\p{L}\p{N}])/giu;
// Yêu cầu làm thay người dùng (chuyển tiền, đặt hàng...) hoặc câu phủ định: không được khởi chạy thao tác.
const OUT_OF_SCOPE = /(?:^|\s)(?:chuyển (?:tiền|khoản)|thanh toán|ghi nhận|đặt hàng|đặt mua|xóa khoản|sửa giá|chốt khoản|hoãn mua|tiết kiệm|đầu tư)(?=\s|$|[?!.,])/iu;
const NEGATED_REQUEST = /(?:^|\s)(?:đừng|không muốn|không cần|không thử|không mua)(?=\s|$|[?!.,])/iu;

function features(text) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  return [...words, ...words.slice(1).map((word, index) => `${words[index]} ${word}`)];
}

// Naive Bayes đa thức, học tần suất từ và cụm hai từ với làm trơn Laplace.
const vocabulary = new Set();
const models = Object.entries(examples).map(([intent, sentences]) => {
  const counts = new Map();
  let total = 0;
  for (const sentence of sentences) {
    for (const term of features(sentence)) {
      vocabulary.add(term);
      counts.set(term, (counts.get(term) ?? 0) + 1);
      total += 1;
    }
  }
  return { intent, counts, total };
});

/** Nhãn có điểm cao nhất; ít từ đã biết hoặc hai nhãn đầu quá sát nhau thì trả 'other'. */
function classify(text) {
  const terms = features(text).filter((term) => vocabulary.has(term));
  if (new Set(terms).size < 3) return 'other';
  const scores = models.map(({ intent, counts, total }) => {
    const score = terms.reduce((sum, term) => (
      sum + Math.log(((counts.get(term) ?? 0) + 1) / (total + vocabulary.size))
    ), 0);
    return { intent, score };
  }).sort((a, b) => b.score - a.score);
  return scores[0].score - scores[1].score >= Math.log(3) ? scores[0].intent : 'other';
}

/**
 * Ý định của câu: 'simulate' (thử một khoản chi), 'explain' (hỏi ngân sách) hoặc 'other'.
 * blocked: câu nhờ làm thay hoặc phủ định; bên gọi không được mở thao tác từ câu này.
 * @returns {{intent: 'simulate' | 'explain' | 'other', blocked: boolean}}
 */
export function detectIntent(input) {
  const text = typeof input === 'string' ? input.trim().normalize('NFC') : '';
  if (!text) return { intent: 'other', blocked: false };
  if (OUT_OF_SCOPE.test(text) || NEGATED_REQUEST.test(text)) return { intent: 'other', blocked: true };
  return { intent: classify(text.replace(MONEY_WITH_UNIT, ' ')), blocked: false };
}
