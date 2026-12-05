# ♔ Master Chess — Phân Tích Ván Đấu Chuẩn Chess.com (Miễn Phí 100%)

Ứng dụng web phân tích ván cờ cá nhân lấy cảm hứng trực tiếp từ **Chess.com Game Review (Diamond)** — không giới hạn lượt phân tích, chạy **Stockfish 17.1 NNUE WASM** trực tiếp ngay trên trình duyệt.

## Tính năng chính

- **Tra cứu kỳ thủ & Kiện tướng Chess.com**: Nhập bất kỳ tên tài khoản Chess.com nào (`Hikaru`, `MagnusCarlsen`, `LiemLe`, `Firouzja2003`, `GothamChess`...) để xem hồ sơ, chỉ số Rating (Bullet / Blitz / Rapid / Daily) và toàn bộ lịch sử ván đấu theo từng tháng.
- **Lọc ván đấu thông minh**: Lọc theo thể loại (Bullet, Blitz, Rapid, Daily), kết quả (Thắng / Thua / Hòa) hoặc tìm nhanh theo tên đối thủ / khai cuộc.
- **Phân tích Game Review chuẩn Chess.com**:
  - **10 cấp độ đánh giá nước đi** kèm huy hiệu gắn trực tiếp lên bàn cờ: `Thiên tài (!!)` · `Tuyệt vời (!)` · `Tốt nhất (★)` · `Xuất sắc (✓)` · `Tốt (●)` · `Khai cuộc (📖)` · `Không chính xác (?!)` · `Sai lầm (?)` · `Bỏ lỡ (✕)` · `Thảm họa (??)`.
  - **Độ chính xác (%)**, **Rating ước tính ván đấu (Game Rating)** và chấm điểm theo từng giai đoạn **Khai cuộc / Trung cuộc / Tàn cuộc**.
  - **Huấn luyện viên (Coach)** giải thích chi tiết từng nước đi bằng Tiếng Việt / Tiếng Anh, hỗ trợ nút **Xem nước tốt nhất**, **Xem diễn biến** và **Thử lại nước này (Retry Move)** ngay trên bàn cờ.
  - **Biểu đồ ưu thế (Advantage Graph)** tương tác, **Thanh Eval Bar** mượt mà và **Engine MultiPV trực tiếp** (3 biến mạnh nhất) khi bạn thử biến mới trên bàn cờ.
  - **Lưu cache cục bộ**: Các ván đã phân tích được lưu trên `localStorage` để mở lại tức thì.
- **Hỗ trợ dán mã PGN trực tiếp**: Phân tích bất kỳ ván cờ nào từ Chess.com, Lichess hoặc giải đấu quốc tế.

## Cài đặt & Chạy cục bộ

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

> Script `postinstall` / `predev` / `prebuild` tự động sao chép engine **Stockfish 17.1 lite-single WASM** từ `node_modules/stockfish` vào `public/engine/`.

## Build production

```bash
npm run build
npm run preview
```

Để build cho GitHub Pages (`/MasterChess/`):

```bash
GITHUB_PAGES=true npm run build
```
