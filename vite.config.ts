import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' 이면 GitHub Pages 하위 경로에서도, 포크한 저장소에서도 그대로 동작합니다.
export default defineConfig({
  base: './',
  plugins: [react()],
});
