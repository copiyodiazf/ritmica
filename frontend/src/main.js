import { createApp } from 'vue'
import App from './App.vue'
import router from './router/index.js'
import './style.css'
import axios from 'axios'

// En producción, VITE_API_URL apunta al backend de Render
// En desarrollo, queda vacío y el proxy de Vite maneja /api
if (import.meta.env.VITE_API_URL) {
  axios.defaults.baseURL = import.meta.env.VITE_API_URL
}

// Sesión vencida o usuario dado de baja: volver a iniciar sesión. Antes la
// pantalla seguía abierta y cada acción fallaba sin explicar por qué.
axios.interceptors.response.use(
  r => r,
  (err) => {
    const esLogin = err.config?.url?.includes('/api/auth/login')
    if (err.response?.status === 401 && !esLogin && localStorage.getItem('ritmica_token')) {
      localStorage.removeItem('ritmica_token')
      localStorage.removeItem('ritmica_nombre')
      localStorage.removeItem('ritmica_rol')
      localStorage.removeItem('ritmica_estadisticas')
      router.push('/login')
    }
    return Promise.reject(err)
  }
)

createApp(App).use(router).mount('#app')
