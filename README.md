# ♔ Master Chess — Phân Tích Ván Đấu Chuẩn Chess.com (Miễn Phí 100%)

Ứng dụng web phân tích cờ vua cá nhân chuẩn **Chess.com Game Review (Diamond)** — không giới hạn lượt phân tích, chạy **Stockfish 17.1 NNUE WASM** trực tiếp ngay trên trình duyệt.

## Tính năng nổi bật

- **Tra cứu song song Chess.com & Lichess.org**: Nhập tên bất kỳ kỳ thủ/kiện tướng nào (`Hikaru`, `MagnusCarlsen`, `LiemLe`, `DrNykterstein`, `Liem_Chess`...) để xem hồ sơ, chỉ số Rating và lịch sử ván đấu.
- **Dashboard thống kê kỳ thủ**: Hiệu suất cầm Trắng / Đen, biểu đồ biến động Rating, Top khai cuộc hay dùng (bấm lọc nhanh), gộp nhiều tháng đấu liên tiếp.
- **Game Review Studio chuẩn Chess.com**:
  - **Nhập PGN**: Dán nội dung hoặc mở tệp `.pgn` chứa một ván (tối đa 2 MiB), chỉnh sửa rồi bấm phân tích. Đồng hồ và biểu đồ thời gian dùng các mốc `[%clk]` trên dòng chính của ván.
  - **10 cấp độ đánh giá nước đi** gắn huy hiệu ngay trên bàn cờ: `Thiên tài (!!)` · `Tuyệt vời (!)` · `Tốt nhất (★)` · `Xuất sắc (✓)` · `Tốt (●)` · `Khai cuộc (📖)` · `Không chính xác (?!)` · `Sai lầm (?)` · `Bỏ lỡ (✕)` · `Thảm họa (??)`.
  - **Thanh bật/tắt nhanh khi xem lại**: Gợi ý nước tốt nhất (`H`), Mũi tên đe dọa đối thủ màu đỏ (`T`), Vẽ đồng thời Top 3 nhánh Stockfish, Thanh Engine Live (`L`), Chế độ Tự đoán ẩn điểm (`B`), Phóng to bàn cờ (`Z`) và cuộn con lăn chuột chuyển nước.
  - **Huấn luyện viên (Coach)** song ngữ Việt/Anh: Xem nước tốt nhất, **Tự động phát diễn biến tối ưu**, **Xem đòn trừng phạt** và **Thử lại nước này**.
  - **Luyện tập từ sai lầm (Mistake Drills)**: Biến toàn bộ `Blunder / Mistake / Miss` trong ván thành chuỗi bài tập tương tác có Stockfish chấm điểm.
  - **Phân tích chuyên sâu**: Chỉ số **ACPL**, **Biểu đồ thời gian suy nghĩ** hai chiều, **Top 3 bước ngoặt lớn nhất**, và **Xuất file Annotated PGN** (nhúng sẵn `!! / ? / ??`, `[%eval]` và bình luận Coach).
- **Bàn cờ phân tích tự do (Sandbox)**: Tự đi quân hoặc nạp mã **FEN** bất kỳ, xem 1–5 nhánh Stockfish MultiPV trực tiếp, kèm các thế cờ kinh điển (Lucena, Philidor, Chiếu ngạt).
- **Kho ván lưu & Cài đặt cá nhân hóa**: Đánh dấu sao, viết ghi chú học tập, 6 giao diện bàn cờ, lưu tự động mọi tùy chọn vào trình duyệt.

## Lịch sử phiên bản

- **v1.0**: Khởi tạo Master Chess với tra cứu Chess.com, Stockfish 17.1 WASM, Game Review 10 cấp độ và Coach song ngữ.
- **v1.1**: Gợi ý nước đi tức thì, mũi tên đe dọa đỏ, đa mũi tên Top 3, tự động phát diễn biến/trừng phạt, cuộn chuột & chế độ Tập trung.
- **v1.2**: Thống kê kỳ thủ theo tháng, biểu đồ Rating, Top khai cuộc, Kho ván lưu có ghi chú và sách khai cuộc ECO song ngữ.
- **v1.3**: Chế độ luyện tập từ sai lầm (Mistake Drills), Bàn cờ phân tích tự do (FEN Sandbox) và hỗ trợ tra cứu Lichess.org.
- **v1.4**: Biểu đồ thời gian suy nghĩ, chỉ số ACPL, bước ngoặt lớn nhất và xuất file Annotated PGN.
- **v1.5**: Bảng cài đặt cá nhân hóa lưu tự động, 6 giao diện bàn cờ, tối ưu đóng gói bundle.
- **v1.6**: Bật mặc định gợi ý tức thì nước nên đánh tiếp theo ngay sau mỗi nước đi (mũi tên xanh có tên nước + Top 2 phương án bấm đi thử ngay trong thẻ Coach).
- **v1.7**: Nâng cấp giao diện chuẩn Chess.com Desktop (bàn cờ vừa khít khung hình, dock điều khiển ghim đáy panel phải, Coach khung thoại) & tối ưu Mobile-first (Eval Bar ngang, bàn cờ tràn viền 100%, Move Ribbon cuộn ngang, thanh bấm cố định tầm ngón cái và Bottom Navigation).

## Cài đặt & Chạy cục bộ

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

## Build production

```bash
npm run build
npm run preview
```
