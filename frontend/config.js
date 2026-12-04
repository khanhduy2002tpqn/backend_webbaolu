/**
 * CẤU HÌNH 1 ĐẦU MỐI DUY NHẤT: RENDER CLOUD BACKEND
 * - Tất cả cảnh báo (từ RasPi 4G/Wi-Fi trực tiếp hoặc dự phòng qua LoRa -> ESP32-S3) đều đẩy về Render.
 * - Web Vercel chỉ cần kết nối 1 WebSocket & API duy nhất tới API_BASE_URL.
 */
window.CAMIP_CLOUD_CONFIG = {
  API_BASE_URL: "https://backend-webbaolu.onrender.com",
  RASPI_TUNNEL_URL: ""
};
