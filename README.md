# Terminal Football — World Cup 2026 Live

Xem tỉ số **và bình luận trực tiếp** World Cup 2026 ngay trên terminal. Nhẹ, nhanh, chạy bằng `npx` — bạn bè không cần clone hay cài gì thủ công.

## Chạy nhanh bằng npx

Nếu đã publish lên npm:

```
npx wc2026-terminal
```

Hoặc chạy thẳng từ GitHub (không cần publish):

```
npx github:<user>/<repo>
```

Hoặc trong thư mục dự án:

```
node bin/wc2026.js
```

## Xem bình luận một trận

Ở bảng tổng, mỗi trận đang đá / đã đá có một số `[1] [2] …`.
**Bấm số đó** là nhảy vào màn bình luận trực tiếp của trận:

- **DIỄN BIẾN CHÍNH** — bàn thắng, thẻ, thay người (theo phút).
- **TƯỜNG THUẬT** — từng pha bóng, mới nhất nằm trên.

Bình luận dài tự xuống dòng theo độ rộng terminal — không bị cắt cụt.

Trong màn bình luận: bấm `b` để quay lại bảng, `q` để thoát.

## Tùy chọn

| Lệnh | Tác dụng |
|------|----------|
| `wc2026` | Bảng tổng, tự làm mới + chọn trận bằng số |
| `wc2026 --match <id>` | Mở thẳng bình luận 1 trận (event id ESPN) |
| `wc2026 --once` | Hiển thị một lần rồi thoát |
| `wc2026 --date 2026-06-20` | Xem lịch/kết quả một ngày |
| `wc2026 --interval 15` | Đổi chu kỳ làm mới (giây) |
| `wc2026 --no-color` | Tắt màu |

## Bảng tổng

- **ĐANG DIỄN RA** — phút thi đấu chính xác (vd `25'`), tỉ số live.
- **SẮP DIỄN RA** — giờ bóng lăn theo giờ máy + đếm ngược.
- **KẾT QUẢ GẦN ĐÂY** — các trận vừa kết thúc.

## Cho bạn bè cài bằng npx

Hai cách:

1. **Qua GitHub (không cần npm account):** đẩy repo lên GitHub, bạn bè chạy
   `npx github:<user>/<repo>`.
2. **Qua npm:** đổi `name` trong `package.json` thành tên còn trống trên npm, rồi:

   ```
   npm login
   npm publish
   ```

   Sau đó bạn bè chạy `npx <tên-package>`.

## Nguồn dữ liệu

[ESPN public API](https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world) —
miễn phí, không cần API key. Có phút thi đấu, bàn thắng/thẻ và tường thuật từng pha.

## Yêu cầu

Node.js 18+ (chỉ dùng API chuẩn — không cần `npm install`). Chọn trận bằng phím số
chạy trên Windows, macOS và Linux.
