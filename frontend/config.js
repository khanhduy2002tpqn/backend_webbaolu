/**
 * CẤU HÌNH 1 ĐẦU MỐI DUY NHẤT: DOMAIN CHÍNH https://hethongcanhbaongap.cam
 * - Toàn bộ REST API (/api/*) đi trực tiếp qua https://hethongcanhbaongap.cam (Vercel rewrite -> Render Backend).
 * - WebSocket (/ws/alerts) giữ kết nối trực tiếp tới WS_BASE_URL để nhận cảnh báo realtime ổn định.
 */
window.CAMIP_CLOUD_CONFIG = {
  API_BASE_URL: "https://hethongcanhbaongap.cam",
  WS_BASE_URL: "https://backend-webbaolu.onrender.com",
  RASPI_TUNNEL_URL: ""
};
