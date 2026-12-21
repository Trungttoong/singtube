# 🎤 SingTube

Web app tìm bài hát như YouTube và hiển thị lời bài hát đồng bộ bên cạnh để tập hát.

## Tính năng chính

- **Tìm kiếm bài hát YouTube** trực tiếp theo tên bài hát, ca sĩ, bản karaoke hoặc dán link YouTube (không cần API key).
- **Lời bài hát đồng bộ (LRC)** tự động tải từ LRCLIB, bôi sáng và tự cuộn theo câu đang hát.
- **Bấm vào câu hát để tua video** tới đúng thời điểm đó.
- **Công cụ tập hát:**
  - Chỉnh tốc độ phát (`0.75x`, `0.85x`, `1x`, `1.15x`) và tua nhanh `-5s` / `+5s`.
  - **Lặp đoạn A–B** để tập đi tập lại đoạn điệp khúc.
  - Chỉnh độ lệch thời gian (`-0.5s` / `+0.5s`) cho các MV có đoạn intro dài.
  - Tăng/giảm cỡ chữ, tự sửa/dán lời bài hát và lưu bài yêu thích ngay trên trình duyệt.

## Chạy trên máy

```bash
npm install
npm start
```

Sau đó mở trình duyệt tại `http://localhost:3456`.
