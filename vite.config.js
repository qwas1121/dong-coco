import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base './' : 어떤 주소(하위 폴더 포함)에 올려도 그대로 동작
export default defineConfig({ base: './', plugins: [vue()] })
