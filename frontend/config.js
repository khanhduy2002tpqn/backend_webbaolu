/**
 * CẤU HÌNH KẾT NỐI TRẠM RASPBERRY PI EDGE AI & CLOUD REGISTRY CHO WEB ONLINE (VERCEL)
 * - API_BASE_URL: Máy chủ Render dùng để tự động đồng bộ link Cloudflare Tunnel mới nhất khi RasPi khởi động lại
 * - RASPI_TUNNEL_URL: Link Cloudflare Tunnel trực tiếp hiện tại của mạch Raspberry Pi 4 (dự phòng tức thì khi Render đang thức dậy)
 */
window.CAMIP_CLOUD_CONFIG = {
  API_BASE_URL: "https://backend-webbaolu.onrender.com",
  RASPI_TUNNEL_URL: "https://spine-commonly-relocation-dice.trycloudflare.com"
};
